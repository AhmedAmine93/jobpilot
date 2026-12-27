import { computed, DestroyRef, effect, inject, Signal, signal, untracked } from '@angular/core';
import { Api, ApiError } from './api';
import { Payload } from './models';
import { Session } from './session';

/** Un battement par seconde : sous le seuil de deux secondes entre l'événement et l'écran, sans connexion ouverte. */
export const BEAT = 1000;
/** Deux battements manqués : l'écran ne prétend plus montrer l'état actuel. */
export const STALE = 2 * BEAT + 500;
const SLOWEST = 15_000;
const SHOWN = 200;

export interface Timeline {
  /** Du plus récent au plus ancien, chacun une seule fois. */
  readonly events: Signal<Payload[]>;
  /** Événements effacés par la rétention avant d'avoir été lus. */
  readonly missed: Signal<number>;
  /** Secondes depuis la dernière réponse du serveur, ou null tant que la vue est à jour. */
  readonly staleFor: Signal<number | null>;
  readonly loaded: Signal<boolean>;
}

/**
 * Lit la chronologie du profil tant que l'écran est ouvert et visible. Un seul appel à la fois ; après un échec, le
 * rythme ralentit puis la lecture reprend au même endroit. Un autre profil repart de zéro.
 */
export function timeline(onFresh: () => void = () => undefined): Timeline {
  const api = inject(Api);
  const session = inject(Session);
  const events = signal<Payload[]>([]);
  const missed = signal(0);
  const loaded = signal(false);
  const now = signal(Date.now());
  const seenAt = signal(Date.now());
  let cursor: string | null = null;
  let round = 0;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const reset = (): void => {
    round++;
    cursor = null;
    events.set([]);
    missed.set(0);
    loaded.set(false);
  };
  const plan = (delay: number): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void beat(), delay);
  };
  async function beat(): Promise<void> {
    if (round < 0 || document.hidden || session.displacedBy() !== null) return;
    const mine = round;
    let more = false;
    try {
      const page = await api.get('/api/command/timeline', { cursor, limit: 100 });
      if (mine !== round) return;
      const last: number = events()[0]?.['seq'] ?? 0;
      const fresh = (page['events'] as Payload[]).filter((e) => e['seq'] > last).reverse();
      cursor = page['cursor'];
      more = page['more'];
      failures = 0;
      missed.update((n) => n + page['missed']);
      if (fresh.length) events.update((shown) => [...fresh, ...shown].slice(0, SHOWN));
      const first = !loaded();
      loaded.set(true);
      seenAt.set(Date.now());
      now.set(Date.now());
      if (fresh.length && !first) onFresh();
    } catch (error) {
      if (mine !== round) return;
      failures++;
      if (error instanceof ApiError && error.status === 409 && cursor) reset();
    }
    if (round >= 0) plan(more ? 0 : failures ? Math.min(SLOWEST, BEAT * 2 ** (failures - 1)) : BEAT);
  }

  const clock = setInterval(() => now.set(Date.now()), BEAT / 2);
  const wake = (): void => {
    if (document.hidden) return;
    failures = 0;
    now.set(Date.now());
    plan(0);
  };
  document.addEventListener('visibilitychange', wake);
  effect(() => {
    session.profileId();
    if (session.displacedBy() !== null) return;
    untracked(() => {
      reset();
      plan(0);
    });
  });
  inject(DestroyRef).onDestroy(() => {
    round = -1;
    clearTimeout(timer);
    clearInterval(clock);
    document.removeEventListener('visibilitychange', wake);
  });
  return {
    events: events.asReadonly(),
    missed: missed.asReadonly(),
    loaded: loaded.asReadonly(),
    staleFor: computed(() => {
      const age = now() - seenAt();
      return age > STALE ? Math.round(age / 1000) : null;
    }),
  };
}
