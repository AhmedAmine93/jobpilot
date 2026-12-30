import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { CODES, POSTS } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';
import { refreshEvery } from '../../shared/refresh';
import { Companies } from './companies';
import { ContactDraft } from './contact-draft';
import { Firms } from './firms';
import { Promote } from './promote';
import { PublicSources } from './public-sources';

const OUTCOMES = [
  ['replied', 'Réponse'],
  ['declined', 'Refus'],
  ['no_response', 'Pas de réponse'],
] as const;
const newFeed = () => ({ url: '', company: '', auto: 'false' });
const newPost = () => ({ url: '', company: '', author: '', published: '', text: '' });
const newContact = () => ({ company: '', name: '', role: '', sourceUrl: '', channel: 'email', destination: '' });

@Component({
  selector: 'jp-watcher',
  imports: [KIT, Companies, ContactDraft, Firms, Promote, PublicSources],
  template: `
    <div
      jpHead="Guetteur · publications et recruteurs"
      desc="Cherche des publications, apporte les sources autorisées, puis prépare une prise de contact vérifiée."
    ></div>
    @if (page.value(); as d) {
      <section class="aurora-report-grid" aria-label="Indicateurs du Guetteur">
        <article jpKpi="Publications" [value]="d['publications'].length"></article>
        <article jpKpi="À qualifier" [value]="toQualify()"></article>
        <article jpKpi="Contacts professionnels" [value]="d['contacts'].length"></article>
        <article jpKpi="Oppositions" [value]="blocked()"></article>
        <article jpKpi="Prises de contact" [value]="d['outreach'].length"></article>
      </section>
      <section jpPanel="Recherche de publications">
        <div class="split">
          <label class="field">Mots-clés<input [(ngModel)]="search().keywords" /></label>
          <label class="field">Localisation<input [(ngModel)]="search().location" /></label>
        </div>
        <jp-conflict [form]="search" />
        <button class="btn" [jpAct]="saveSearch">Préparer les recherches</button>
      </section>
      <section jpPanel="Recherches à ouvrir">
        <p class="muted">
          La navigation sur les plateformes sociales est effectuée par le candidat. Aucun accès automatisé à un compte
          social ni contournement de blocage.
        </p>
        <div class="actions">
          @for (l of d['links']; track l.platform) {
            <a class="btn" target="_blank" rel="noopener noreferrer" [href]="l.url | safe">{{ l.platform }}</a>
          }
        </div>
      </section>
      <section jpPanel="Flux publics RSS / Atom autorisés">
        <div class="split">
          <label class="field">URL HTTPS du flux<input type="url" [(ngModel)]="feed.url" /></label>
          <label class="field">Entreprise ou éditeur<input [(ngModel)]="feed.company" /></label>
          <label class="field"
            >Collecte automatique<select
              [jpSelect]="[
                ['false', 'Manuelle'],
                ['true', 'Toutes les 6 heures au plus'],
              ]"
              [(value)]="feed.auto"
            ></select>
          </label>
        </div>
        <button class="btn" [jpAct]="addFeed">Ajouter un flux</button>
        @for (f of d['feeds'] ?? []; track f.id) {
          <div
            [jpRow]="f.company"
            [detail]="
              (f.auto ? 'Automatique' : 'Manuel') +
              ' · ' +
              (f.refused
                ? 'Accès refusé : plus aucune lecture tant que tu n’as pas vérifié'
                : f.lastState || 'Jamais collecté')
            "
          >
            <div class="actions">
              @if (f.refused) {
                <button
                  class="btn small-btn"
                  [jpAct]="() => confirmed('Tu as vérifié que ce flux t’est ouvert ?', 'reopen-feed/' + f.id)"
                >
                  Réactiver
                </button>
              }
              <a class="btn small-btn" target="_blank" rel="noopener noreferrer" [href]="f.url | safe">Ouvrir</a>
              <button class="btn small-btn" [jpAct]="() => confirmed('Retirer ce flux ?', 'delete-feed/' + f.id)">
                Retirer
              </button>
            </div>
          </div>
        }
      </section>
      <jp-public-sources [data]="d" [done]="page.reload" />
      <section jpPanel="Capturer une publication">
        <div class="split">
          <label class="field">Lien public HTTPS<input type="url" [(ngModel)]="post.url" /></label>
          <label class="field">Entreprise (si indiquée)<input [(ngModel)]="post.company" /></label>
          <label class="field">Auteur professionnel (si indiqué)<input [(ngModel)]="post.author" /></label>
          <label class="field">Date publiée<input type="date" [(ngModel)]="post.published" /></label>
        </div>
        <label class="field">Texte public à analyser<textarea rows="5" [(ngModel)]="post.text"></textarea></label>
        <button class="btn" [jpAct]="capture">Ajouter à la file</button>
      </section>
      <section jpPanel="Publications">
        <div class="actions">
          <button class="btn" [jpAct]="run">Lancer le guetteur</button>
          <button class="btn" [jpAct]="page.reload">Actualiser</button>
        </div>
        <label class="field"
          >État des publications<select [jpSelect]="postStates()" blank="Toutes" [(value)]="postState"></select
        ></label>
        @for (p of posts(); track p['id']) {
          <div class="task-card stack">
            <strong>{{ p['company'] || 'Entreprise à confirmer' }}</strong>
            <span class="pill">{{ posted[p['state']] ?? p['state'] }}</span>
            <p class="muted">{{ p['author'] || 'Auteur non renseigné' }}</p>
            <p>{{ p['text'] || 'Contenu isolé ou absent.' }}</p>
            <div class="actions">
              <a class="btn small-btn" target="_blank" rel="noopener noreferrer" [href]="p['url'] | safe"
                >Source publique</a
              >
              <button
                class="btn small-btn"
                [jpAct]="() => confirmed('Supprimer cette publication ?', 'delete-publication/' + p['id'])"
              >
                Supprimer
              </button>
            </div>
            @if (p['state'] === 'lead' || p['state'] === 'review') {
              <jp-promote [post]="p" [done]="page.reload" />
            }
          </div>
        } @empty {
          <p class="hint">Aucune publication.</p>
        }
      </section>
      <jp-companies [data]="d" [use]="useCompany" />
      <jp-firms [data]="d" [done]="page.reload" />
      <section jpPanel="Enregistrer un canal professionnel" id="watcher-contact">
        <div class="split">
          <label class="field">Entreprise<input [(ngModel)]="contact.company" /></label>
          <label class="field">Nom professionnel (facultatif)<input [(ngModel)]="contact.name" /></label>
          <label class="field">Fonction professionnelle<input list="watcher-roles" [(ngModel)]="contact.role" /></label>
          <datalist id="watcher-roles">
            @for (r of d['roles']; track r) {
              <option [value]="r"></option>
            }
          </datalist>
          <label class="field">Page où le canal est publié<input type="url" [(ngModel)]="contact.sourceUrl" /></label>
          <label class="field">Canal<select [jpSelect]="channels" [(value)]="contact.channel"></select></label>
          <label class="field"
            >Adresse unique, numéro international ou URL HTTPS<input [(ngModel)]="contact.destination"
          /></label>
        </div>
        <button class="btn" [jpAct]="addContact">Enregistrer le contact</button>
      </section>
      <section jpPanel="Carnet des recruteurs">
        <p class="muted">
          Limites : trois contacts spontanés sur 24 h, aucun nouvel envoi au même canal pendant sept jours. Opposition
          et révocation respectées.
        </p>
        <div class="filter-row">
          <label class="field"
            >Canal professionnel<select [jpSelect]="contactFilters" blank="Tous" [(value)]="channel"></select
          ></label>
          <label class="field">Rechercher entreprise, nom ou fonction<input type="search" [(ngModel)]="text" /></label>
        </div>
        @for (c of contacts(); track c['id']) {
          <div class="task-card stack">
            <strong>{{ c['name'] ? c['name'] + ' · ' + c['company'] : c['company'] }}</strong>
            <p>{{ c['role'] }} · {{ codes[c['channel']] ?? c['channel'] }}</p>
            <span class="pill" [class.rose]="c['blocked']">{{
              c['blocked'] ? 'Opposition' : 'Vérifié par candidat'
            }}</span>
            <div class="actions">
              <a class="btn small-btn" target="_blank" rel="noopener noreferrer" [href]="c['sourceUrl'] | safe"
                >Vérifier la source</a
              >
              @if (!c['blocked']) {
                <button class="btn small-btn" [jpAct]="() => prepare(c)">Préparer un contact</button>
                <button class="btn small-btn" [jpAct]="() => reverify(c)">Vérifier à nouveau</button>
                <button
                  class="btn small-btn"
                  [jpAct]="() => confirmed('Interdire les contacts futurs sur ce canal ?', 'block/' + c['id'])"
                >
                  Bloquer / opposition
                </button>
              }
            </div>
            @if (draft(); as x) {
              @if (x.contact['id'] === c['id']) {
                <jp-contact-draft
                  [contact]="c"
                  [draft]="x.draft"
                  [accounts]="d['accounts']"
                  [versions]="d['versions'] ?? []"
                  [done]="finish"
                />
              }
            }
          </div>
        } @empty {
          <p class="hint">Aucun contact.</p>
        }
      </section>
      <section jpPanel="Suivi des prises de contact">
        <label class="field"
          >Retour observé<select [jpSelect]="outcomeFilters" blank="Tous" [(value)]="outcome"></select
        ></label>
        @for (h of outreach(); track h['id']) {
          <div [jpRow]="companyOf(h)" [detail]="h['state'] + ' · ' + outcomeLabel(h['outcome'])">
            @if (h['state'] === 'accepted' || h['state'] === 'declared') {
              <select
                aria-label="Déclarer le retour observé"
                [jpSelect]="outcomes"
                blank="Déclarer un retour"
                [value]="h['outcome'] || ''"
                (valueChange)="declare(h['id'], $event)"
              ></select>
            }
          </div>
        } @empty {
          <p class="hint">Aucune prise de contact.</p>
        }
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Watcher {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly codes = CODES;
  protected readonly posted = POSTS;
  protected readonly outcomes = OUTCOMES;
  protected readonly outcomeFilters = [...OUTCOMES, ['unknown', 'Non renseigné']] as const;
  protected readonly channels = [
    ['email', 'Email professionnel'],
    ['phone', 'Téléphone professionnel'],
    ['platform', 'Profil / page de messagerie'],
  ] as const;
  protected readonly contactFilters = [
    ['email', 'Email'],
    ['phone', 'Téléphone'],
    ['platform', 'Plateforme'],
    ['blocked', 'Opposition'],
  ] as const;
  protected feed = newFeed();
  protected post = newPost();
  protected contact = newContact();
  protected readonly postState = signal('');
  protected readonly channel = signal('');
  protected readonly text = signal('');
  protected readonly outcome = signal('');
  protected readonly draft = signal<{ contact: Payload; draft: Payload } | null>(null);
  protected readonly page = live(() => this.api.get('/api/watcher'));
  constructor() {
    // Le Guetteur travaille en file : son résultat arrive après le clic.
    refreshEvery(this.page, 5000);
  }
  private readonly rows = (key: string): Payload[] => this.page.value()?.[key] ?? [];

  protected readonly search = editable(() => {
    const s = this.page.value()?.['settings'] ?? {};
    return { keywords: (s.keywords ?? '') as string, location: (s.location ?? '') as string };
  });
  protected readonly toQualify = computed(
    () => this.rows('publications').filter((p) => ['lead', 'review'].includes(p['state'])).length,
  );
  protected readonly blocked = computed(() => this.rows('contacts').filter((c) => c['blocked']).length);
  protected readonly postStates = computed(() =>
    [...new Set(this.rows('publications').map((p) => p['state'] as string))].map(
      (state) => [state, POSTS[state] ?? state] as const,
    ),
  );
  protected readonly posts = computed(() =>
    this.rows('publications').filter((p) => !this.postState() || p['state'] === this.postState()),
  );
  protected readonly contacts = computed(() => {
    const words = this.text().trim().toLocaleLowerCase('fr');
    const channel = this.channel();
    return this.rows('contacts').filter(
      (c) =>
        (!channel || (channel === 'blocked' ? c['blocked'] : c['channel'] === channel)) &&
        [c['company'], c['name'], c['role']].join(' ').toLocaleLowerCase('fr').includes(words),
    );
  });
  protected readonly outreach = computed(() =>
    this.rows('outreach').filter(
      (h) => !this.outcome() || (this.outcome() === 'unknown' ? !h['outcome'] : h['outcome'] === this.outcome()),
    ),
  );
  protected companyOf(h: Payload): string {
    return this.rows('contacts').find((c) => c['id'] === h['contact_id'])?.['company'] ?? 'Contact';
  }
  protected outcomeLabel(outcome: string | null): string {
    return OUTCOMES.find((o) => o[0] === outcome)?.[1] ?? 'Résultat non renseigné';
  }

  private call(operation: string, body: Payload = {}): Promise<Payload> {
    return this.api.post('/api/watcher/' + operation, { ...body, profileId: this.store.profile().id });
  }
  protected async confirmed(question: string, operation: string, body: Payload = { confirm: true }): Promise<boolean> {
    if (!this.ui.confirm(question)) return false;
    await this.call(operation, body);
    await this.page.reload();
    return true;
  }
  /** Reprend le nom et la source : le canal, lui, reste à trouver et à vérifier par le candidat. */
  protected readonly useCompany = (c: Payload): void => {
    this.contact = { ...newContact(), company: c['company'], sourceUrl: c['suggestion']?.url ?? '' };
    document.getElementById('watcher-contact')?.scrollIntoView({ block: 'start' });
  };
  protected readonly saveSearch = async (): Promise<void> => {
    await this.search.save((f) => this.call('config', f));
    await this.page.reload();
  };
  protected readonly addFeed = async (): Promise<void> => {
    const body = { ...this.feed, auto: this.feed.auto === 'true', confirmAuthorized: true };
    if (await this.confirmed('Je confirme que ce flux public est destiné à une collecte autorisée.', 'feed', body))
      this.feed = newFeed();
  };
  protected readonly capture = async (): Promise<void> => {
    const question = 'La publication est publique, sa collecte est autorisée et je n’y introduis aucune donnée privée.';
    if (await this.confirmed(question, 'capture', { ...this.post, confirmPublic: true })) this.post = newPost();
  };
  protected readonly run = async (): Promise<void> => {
    await this.api.post('/api/queue/tasks', { agent: 'watcher' });
    this.ui.toast('Analyse mise en file. Actualise après exécution.');
  };
  protected readonly addContact = async (): Promise<void> => {
    const question =
      'Je confirme avoir vérifié que ce canal est publié pour un contact professionnel. Ne pas enregistrer de contact personnel.';
    if (await this.confirmed(question, 'contact', { ...this.contact, confirmProfessional: true }))
      this.contact = newContact();
  };
  protected async prepare(contact: Payload): Promise<void> {
    this.draft.set({ contact, draft: await this.call('draft/' + contact['id']) });
  }
  protected readonly finish = async (): Promise<void> => {
    this.draft.set(null);
    await this.page.reload();
  };
  protected async reverify(contact: Payload): Promise<void> {
    const body = { sourceUrl: contact['sourceUrl'], confirmProfessional: true };
    await this.confirmed('J’ai revérifié la source et le canal professionnel.', 'reverify/' + contact['id'], body);
  }
  protected async declare(id: string, outcome: string): Promise<void> {
    try {
      if (outcome) await this.confirmed('Confirme ce résultat observé.', 'outcome/' + id, { outcome, confirm: true });
    } catch (error) {
      this.ui.fail(error);
    }
    await this.page.reload();
  }
}
