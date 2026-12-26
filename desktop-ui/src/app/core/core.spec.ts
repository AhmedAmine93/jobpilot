import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { routes } from '../app.routes';
import { Api, Csrf, csrfInterceptor } from './api';
import { editable } from './editable';
import { legacyHash } from './legacy-hash';
import { SCREENS } from './menu';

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

describe('editable', () => {
  it('garde la saisie quand la donnée enregistrée n’a pas changé', () => {
    const saved = signal({ name: 'Camille' });
    const form = editable(() => saved());
    form().name = 'Saisie';
    saved.set({ name: 'Camille' });
    expect(form().name).toBe('Saisie');
    expect(form.changed()).toBe(true);
  });
  it('reprend la donnée enregistrée quand elle change, ou sur demande', () => {
    const saved = signal({ name: 'Camille' });
    const form = editable(() => saved());
    form().name = 'Saisie';
    saved.set({ name: 'Alex' });
    expect(form().name).toBe('Alex');
    form().name = 'Autre';
    form.reset();
    expect(form().name).toBe('Alex');
    expect(form.changed()).toBe(false);
  });
  it('ne modifie jamais la donnée d’origine', () => {
    const origin = { list: [1] };
    const form = editable(() => origin);
    form().list.push(2);
    expect(origin.list).toEqual([1]);
  });
});

describe('Api', () => {
  let http: HttpTestingController;
  let api: Api;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([csrfInterceptor])), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(Api);
    TestBed.inject(Csrf).token.set('jeton');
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
  it('explique un serveur arrêté', async () => {
    const call = api.get('/api/x');
    http.expectOne('/api/x').error(new ProgressEvent('error'));
    await expect(call).rejects.toThrow('JobPilot ne répond pas');
  });
});
