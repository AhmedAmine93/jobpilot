import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { routes } from '../app.routes';
import { Api, ApiError, sessionInterceptor } from './api';
import { Drafts } from './drafts';
import { editable } from './editable';
import { live } from './live';
import { legacyHash } from './legacy-hash';
import { SCREENS } from './menu';
import { Session } from './session';

describe('menu et routes', () => {
  it('chaque entrée du menu a sa route, et chaque route son entrée', () => {
    const paths = routes.map((r) => r.path).filter((p) => p !== '**');
    expect(paths.sort()).toEqual([...SCREENS.keys()].sort());
  });
  it('traduit les anciennes adresses sans toucher aux nouvelles', () => {
    expect(legacyHash('#settings')).toBe('#/settings');
    expect(legacyHash('#/settings')).toBeNull();
    expect(legacyHash('')).toBeNull();
    expect(legacyHash('#//evil.example')).toBeNull();
  });
});

const inContext = <T>(run: () => T): T => TestBed.runInInjectionContext(run);
beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));

describe('editable', () => {
  it('garde la saisie quand la donnée enregistrée n’a pas changé', () => {
    const saved = signal({ name: 'Camille' });
    const form = inContext(() => editable(() => saved()));
    form().name = 'Saisie';
    saved.set({ name: 'Camille' });
    expect(form().name).toBe('Saisie');
    expect(form.changed()).toBe(true);
  });
  it('reprend la donnée enregistrée quand elle change, ou sur demande', () => {
    const saved = signal({ name: 'Camille' });
    const form = inContext(() => editable(() => saved()));
    expect(form().name).toBe('Camille');
    saved.set({ name: 'Alex' });
    expect(form().name).toBe('Alex');
    form().name = 'Autre';
    form.reset();
    expect(form().name).toBe('Alex');
    expect(form.changed()).toBe(false);
  });
  it('ne modifie jamais la donnée d’origine', () => {
    const origin = { list: [1] };
    const form = inContext(() => editable(() => origin));
    form().list.push(2);
    expect(origin.list).toEqual([1]);
  });
});

describe('conflits', () => {
  const setup = () => {
    const saved = signal({ name: 'Camille' });
    const reload = vi.fn(() => Promise.resolve(saved.set({ name: 'Autre onglet' })));
    return { saved, reload, form: TestBed.runInInjectionContext(() => editable(() => saved(), reload)) };
  };
  it('signale une modification faite ailleurs au lieu d’écraser la saisie', async () => {
    const { saved, form } = setup();
    form().name = 'Saisie';
    saved.set({ name: 'Autre onglet' });
    expect(form().name).toBe('Saisie');
    expect(form.conflict()).toBe(true);
    const send = vi.fn(() => Promise.resolve(null));
    await expect(form.save(send)).rejects.toThrow('Modifié ailleurs');
    expect(send).not.toHaveBeenCalled();
    form.keep();
    await form.save(send);
    expect(send).toHaveBeenCalledWith({ name: 'Saisie' }, { name: 'Autre onglet' });
    expect(form.changed()).toBe(false);
  });
  it('relit la donnée quand le serveur refuse une version obsolète', async () => {
    const { reload, form } = setup();
    form().name = 'Saisie';
    await expect(form.save(() => Promise.reject(new ApiError('Obsolète', 409)))).rejects.toThrow('Obsolète');
    expect(reload).toHaveBeenCalledOnce();
    expect([form().name, form.conflict()]).toEqual(['Saisie', true]);
    form.reset();
    expect([form().name, form.conflict()]).toEqual(['Autre onglet', false]);
  });
  it('garde ce qui est tapé pendant l’enregistrement', async () => {
    const { saved, form } = setup();
    form().name = 'Envoyé';
    await form.save(() => {
      form().name = 'Tapé ensuite';
      return Promise.resolve(null);
    });
    saved.set({ name: 'Envoyé' });
    expect([form().name, form.changed()]).toEqual(['Tapé ensuite', true]);
  });
  it('demande avant de perdre une saisie', () => {
    const { form } = setup();
    const drafts = TestBed.inject(Drafts);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(drafts.mayLeave()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    form().name = 'Saisie';
    expect(drafts.mayLeave()).toBe(false);
    confirm.mockRestore();
  });
});

describe('live', () => {
  it('ignore une réponse dépassée, même en erreur, et une valeur posée entre-temps', async () => {
    const answers: ((value: string | Error) => void)[] = [];
    const fetch = (): Promise<string> =>
      new Promise((resolve, reject) => answers.push((v) => (v instanceof Error ? reject(v) : resolve(v))));
    const page = TestBed.runInInjectionContext(() => live(fetch));
    const second = page.reload();
    const third = page.reload();
    answers[2]('récent');
    await third;
    answers[0]('ancien');
    answers[1](new Error('ancienne erreur'));
    await second;
    expect([page.value(), page.failure()]).toEqual(['récent', '']);
    const fourth = page.reload();
    page.set('posé');
    answers[3]('en retard');
    await fourth;
    expect(page.value()).toBe('posé');
  });
});

describe('Api', () => {
  let http: HttpTestingController;
  let api: Api;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([sessionInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(Api);
    TestBed.inject(Session).csrf.set('jeton');
  });
  afterEach(() => http.verify());

  it('joint le jeton CSRF aux écritures seulement', async () => {
    const read = api.get('/api/x', { a: 1, vide: '', nul: null });
    const get = http.expectOne('/api/x?a=1');
    expect(get.request.headers.has('X-Jobpilot-CSRF')).toBe(false);
    get.flush({});
    await read;
    const write = api.post('/api/x');
    const post = http.expectOne('/api/x');
    expect(post.request.headers.get('X-Jobpilot-CSRF')).toBe('jeton');
    post.flush({});
    await write;
  });
  it('n’envoie ni jeton ni profil hors de l’API locale', () => {
    TestBed.inject(Session).profileId.set('p1');
    TestBed.inject(HttpClient).post('https://ailleurs.example/api/x', {}).subscribe();
    const { headers } = http.expectOne('https://ailleurs.example/api/x').request;
    expect([headers.has('X-Jobpilot-CSRF'), headers.has('X-Jobpilot-Profile')]).toEqual([false, false]);
  });
  it('retient qu’un autre onglet a changé de profil', async () => {
    TestBed.inject(Session).profileId.set('p1');
    const call = api.get('/api/x');
    const request = http.expectOne('/api/x');
    expect(request.request.headers.get('X-Jobpilot-Profile')).toBe('p1');
    request.flush(
      { code: 'profile-changed', activeLabel: 'B', error: 'Changé' },
      { status: 409, statusText: 'Conflict' },
    );
    await expect(call).rejects.toThrow('Changé');
    expect(TestBed.inject(Session).displacedBy()).toBe('B');
  });
  it('ne rejoue jamais une écriture sans réponse', async () => {
    const call = api.post('/api/send');
    http.expectOne('/api/send').error(new ProgressEvent('error'));
    await expect(call).rejects.toThrow('JobPilot ne répond pas');
    await new Promise((resolve) => setTimeout(resolve, 500));
    http.expectNone('/api/send');
  });
  it('affiche le message français du serveur', async () => {
    const call = api.post('/api/x');
    http.expectOne('/api/x').flush({ error: 'Révision obsolète.' }, { status: 409, statusText: 'Conflict' });
    await expect(call).rejects.toThrow('Révision obsolète.');
  });
  it('lit aussi le message quand un fichier était attendu', async () => {
    const call = api.blob('/api/x', {});
    http.expectOne('/api/x').flush(new Blob(['{"error":"Texte vide."}']), { status: 400, statusText: 'Bad Request' });
    await expect(call).rejects.toThrow('Texte vide.');
  });
  it('réessaie une lecture une seule fois, puis explique', async () => {
    const call = api.get('/api/x');
    http.expectOne('/api/x').error(new ProgressEvent('error'));
    await new Promise((resolve) => setTimeout(resolve, 500));
    http.expectOne('/api/x').error(new ProgressEvent('error'));
    await expect(call).rejects.toThrow('JobPilot ne répond pas');
  });
});
