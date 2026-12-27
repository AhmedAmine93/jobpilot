import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { sessionInterceptor } from './api';
import { Session } from './session';
import { BEAT, STALE, timeline } from './timeline';

const fresh = vi.fn();
@Component({ template: '' })
class Host {
  readonly feed = timeline(fresh);
}
const event = (seq: number) => ({ seq, role: 'cv', state: 'running' });
const page = (seqs: number[], cursor: string, more = false, missed = 0) => ({
  events: seqs.map(event),
  cursor,
  more,
  missed,
});

describe('chronologie des agents', () => {
  let http: HttpTestingController;
  let hidden: boolean;
  let current: ComponentFixture<Host> | null;
  const flush = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(1);
    current?.detectChanges();
    await vi.advanceTimersByTimeAsync(1);
  };
  const next = (): TestRequest => http.expectOne((r) => r.url === '/api/command/timeline');
  const none = (): void => http.expectNone((r) => r.url === '/api/command/timeline');
  const open = async () => {
    const fixture = (current = TestBed.createComponent(Host));
    await flush();
    return { fixture, feed: fixture.componentInstance.feed };
  };
  const seqs = (feed: Host['feed']) => feed.events().map((e) => e['seq']);

  beforeEach(() => {
    vi.useFakeTimers();
    fresh.mockClear();
    hidden = false;
    current = null;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([sessionInterceptor])), provideHttpClientTesting()],
    });
    TestBed.inject(Session).profileId.set('a');
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reprend au curseur reçu, sans doublon, du plus récent au plus ancien', async () => {
    const { fixture, feed } = await open();
    next().flush(page([1, 2], 'x.2'));
    await flush();
    expect(seqs(feed)).toEqual([2, 1]);
    expect(fresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(BEAT);
    const second = next();
    expect(second.request.params.get('cursor')).toBe('x.2');
    second.flush(page([2, 3, 4], 'x.4'));
    await flush();
    expect(seqs(feed)).toEqual([4, 3, 2, 1]);
    expect(fresh).toHaveBeenCalledTimes(1);
    fixture.destroy();
  });

  it('un seul appel à la fois ; deux battements sans réponse rendent la vue périmée', async () => {
    const { fixture, feed } = await open();
    next().flush(page([1], 'x.1'));
    await flush();
    await vi.advanceTimersByTimeAsync(BEAT);
    const slow = next();
    await vi.advanceTimersByTimeAsync(BEAT);
    none();
    expect(feed.staleFor()).toBeNull();
    await vi.advanceTimersByTimeAsync(STALE - BEAT);
    expect(feed.staleFor()).toBeGreaterThanOrEqual(3);
    slow.flush(page([2], 'x.2'));
    await flush();
    expect(feed.staleFor()).toBeNull();
    expect(seqs(feed)).toEqual([2, 1]);
    fixture.destroy();
  });

  it('serveur coupé : rythme ralenti, puis reprise au même endroit', async () => {
    const { fixture, feed } = await open();
    next().flush(page([1], 'x.1'));
    await flush();
    for (const delay of [BEAT, BEAT, 2 * BEAT, 4 * BEAT]) {
      await vi.advanceTimersByTimeAsync(delay);
      next().flush({ error: 'panne' }, { status: 503, statusText: 'Indisponible' });
      await flush();
    }
    expect(feed.staleFor()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(8 * BEAT);
    const back = next();
    expect(back.request.params.get('cursor')).toBe('x.1');
    back.flush(page([2], 'x.2'));
    await flush();
    expect(seqs(feed)).toEqual([2, 1]);
    fixture.destroy();
  });

  it('onglet masqué : aucun appel ; au retour, lecture immédiate et événements perdus annoncés', async () => {
    const { fixture, feed } = await open();
    next().flush(page([1], 'x.1'));
    await flush();
    hidden = true;
    await vi.advanceTimersByTimeAsync(60 * BEAT);
    none();
    expect(feed.staleFor()).not.toBeNull();
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    next().flush(page([9], 'x.9', false, 7));
    await flush();
    expect(seqs(feed)).toEqual([9, 1]);
    expect(feed.missed()).toBe(7);
    expect(feed.staleFor()).toBeNull();
    fixture.destroy();
  });

  it('autre profil : la vue repart de zéro et la réponse de l’ancien est ignorée', async () => {
    const { fixture, feed } = await open();
    next().flush(page([5], 'a.5'));
    await flush();
    await vi.advanceTimersByTimeAsync(BEAT);
    const old = next();
    TestBed.inject(Session).profileId.set('b');
    await flush();
    expect(feed.events()).toEqual([]);
    const own = next();
    expect(own.request.params.get('cursor')).toBeNull();
    old.flush(page([6], 'a.6'));
    own.flush(page([1], 'b.1'));
    await flush();
    expect(seqs(feed)).toEqual([1]);
    fixture.destroy();
  });

  it('écran quitté : plus aucun appel', async () => {
    const { fixture } = await open();
    next().flush(page([1], 'x.1'));
    await flush();
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(30 * BEAT);
    none();
  });
});
