import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { STATUSES } from '../../../../../public/core.mjs';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { Mail, Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const RECRUITING = ['Entretien', 'Refus', 'Offre reçue', 'Accusé de réception', 'Réponse potentielle'];

@Component({
  selector: 'jp-mail-import',
  imports: [KIT],
  template: `
    <div jpDialogHead="Importer un message" desc="Copie un message reçu d’un recruteur sans connexion Outlook."></div>
    <div class="dialog-body stack">
      <label class="field">Expéditeur<input [(ngModel)]="form.sender" /></label>
      <label class="field">Adresse mail<input type="email" [(ngModel)]="form.address" /></label>
      <label class="field">Objet<input [(ngModel)]="form.subject" /></label>
      <label class="field">Contenu du message<textarea [(ngModel)]="form.preview"></textarea></label>
      <button class="btn primary" [jpAct]="save">Importer et analyser</button>
    </div>
  `,
})
export class MailImport {
  readonly done = input.required<() => unknown>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly form = { sender: '', address: '', subject: '', preview: '' };
  protected readonly save = async (): Promise<void> => {
    await this.api.post('/api/mail/import', this.form);
    this.ui.close();
    await this.store.loadMails();
    this.done()();
    this.ui.toast('Message importé et classé.');
  };
}

@Component({
  selector: 'jp-mail-content',
  imports: [KIT],
  template: `
    <div jpDialogHead="Message reçu" desc="Contenu et liens d’offres détectés"></div>
    <div class="dialog-body stack">
      @if (content()['links']?.length) {
        <div class="subsection">
          <h3>Liens d’annonces détectés</h3>
          <div class="list-grid">
            @for (url of content()['links']; track url) {
              <div class="task-card">
                <a class="small" target="_blank" rel="noopener noreferrer" [href]="url | safe">{{ short(url) }}</a>
                <button class="btn small-btn" [jpAct]="() => dialogs.addOffer(url)">Ajouter</button>
              </div>
            }
          </div>
        </div>
      } @else {
        <div jpNotice>Aucun lien d’annonce direct reconnu. Tu peux toujours ajouter une offre manuellement.</div>
      }
      <div class="mail-text">{{ content()['text'] }}</div>
    </div>
  `,
})
export class MailContent {
  readonly content = input.required<Payload>();
  protected readonly dialogs = inject(Dialogs);
  protected short(url: string): string {
    const u = new URL(url);
    return u.hostname + u.pathname;
  }
}

@Component({
  selector: 'jp-mail-thread',
  imports: [KIT],
  template: `
    <div
      jpDialogHead="Fil de discussion"
      [desc]="
        thread()['ambiguous']
          ? 'Associations ambiguës : vérifie manuellement.'
          : 'Regroupement par identifiant fournisseur.'
      "
    ></div>
    <div class="dialog-body stack">
      @for (m of thread()['messages']; track $index) {
        <div
          [jpRow]="m.subject"
          [detail]="m.received + ' · ' + m.category + ' · ' + (m.linkedJob ? 'Associé à une offre' : 'Non associé')"
        ></div>
      }
    </div>
  `,
})
export class MailThread {
  readonly thread = input.required<Payload>();
}

@Component({
  selector: 'jp-mail',
  imports: [KIT],
  template: `
    @let o = store.data()['outlook'];
    <div jpHead="Messagerie" desc="Centralise les réponses des recruteurs et rattache-les à tes candidatures.">
      <button class="btn" type="button" (click)="importMail()">Importer un message</button>
      <button class="btn primary" [disabled]="!o.connected" [jpAct]="() => sync('outlook')">
        Synchroniser Outlook
      </button>
      <button class="btn" [disabled]="!store.data()['gmail']?.connected" [jpAct]="() => sync('gmail')">
        Synchroniser Gmail
      </button>
      <button class="btn" [disabled]="!store.data()['imap']?.configured" [jpAct]="() => sync('imap')">
        Synchroniser IMAP
      </button>
    </div>
    @if (o.connected) {
      <div [jpNotice]="o.syncError ? 'warn' : 'green'">
        Compte connecté : {{ o.account || 'Microsoft' }}. Dernière synchronisation : {{ o.lastSync | day }}
        {{ o.syncError ? ' · Erreur : ' + o.syncError : '' }}
        @if (o.syncDetails) {
          · {{ o.syncDetails.count }} messages lus{{
            o.syncDetails.truncated ? ' (fenêtre limitée aux plus récents)' : ''
          }}
        }
      </div>
    } @else {
      <div jpNotice="warn">
        Outlook non connecté. Tu peux aussi connecter Gmail ou IMAP dans Paramètres, ou importer un message.
      </div>
      <button class="btn primary" jpNav="settings">Configurer les boîtes mail</button>
    }
    <section jpPanel="Messages reçus · toutes les sources" [flush]="true">
      <select
        controls
        class="mail-filter"
        aria-label="Filtrer les messages"
        [jpSelect]="filters"
        [(value)]="filter"
      ></select>
      @if (selected(); as m) {
        <div class="mail-grid">
          <div class="mail-list">
            @for (x of shown(); track x.id) {
              <button class="mail-item" type="button" [class.active]="x.id === m.id" (click)="picked.set(x.id)">
                <div class="sender">
                  {{ x['sender'] || x['address'] }} · {{ x['manual'] ? 'Import' : x['provider'] || 'outlook' }}
                </div>
                <strong>{{ x.subject }}</strong>
                <p>{{ x['preview'] }}</p>
                <div class="mail-item-footer">
                  <span
                    class="pill"
                    [class]="x.category === 'Entretien' ? 'amber' : x.category === 'Refus' ? 'rose' : 'blue'"
                    >{{ x.category }}</span
                  >
                  <small>{{ x['received'] | day }}</small>
                </div>
              </button>
            }
          </div>
          <div class="mail-detail">
            <h2>{{ m.subject }}</h2>
            <p class="small">{{ m['sender'] }} · {{ m['address'] }} · {{ m['received'] | day }}</p>
            <div class="mail-text">{{ m['preview'] }}</div>
            <div class="chips">
              <span [jpStatus]="m.category"></span>
              @if (m.linkedJob) {
                <span class="pill green">Associé : {{ store.job(m.linkedJob)?.company ?? 'offre' }}</span>
              }
            </div>
            <div class="actions">
              @if (recruiting.includes(m.category)) {
                <button class="btn primary" [jpAct]="() => reply(m!.id)">Préparer une réponse</button>
              }
              @if (m['webLink']) {
                <a class="btn" target="_blank" rel="noopener noreferrer" [href]="m['webLink'] | safe"
                  >Lire dans la messagerie</a
                >
              }
              <button class="btn ghost" [jpAct]="() => read(m!.id)">
                {{ m['provider'] === 'imap' ? 'Aperçu & liens' : 'Message complet & liens' }}
              </button>
            </div>
            <div class="divider"></div>
            <h3>Rattacher à une candidature</h3>
            <p class="hint">
              Suggestions par rapprochement de l’entreprise et du titre. Valide avant de modifier le statut.
            </p>
            <div class="list-grid">
              @for (j of m['suggestions'] ?? []; track j.id) {
                <button class="btn" type="button" (click)="link().jobId = j.id">{{ j.company }} — {{ j.title }}</button>
              }
            </div>
            <label class="field"
              >Offre<select [jpSelect]="jobs()" blank="Choisir une offre" [(value)]="link().jobId"></select
            ></label>
            <label class="field"
              >Statut (facultatif)<select
                [jpSelect]="statuses"
                blank="Ne pas modifier"
                [(value)]="link().status"
              ></select>
            </label>
            <button class="btn primary" [jpAct]="associate">Confirmer l’association</button>
          </div>
        </div>
      } @else {
        <div
          jpEmpty="Aucun message à afficher"
          desc="Connecte Outlook, synchronise la boîte de réception ou importe un message."
        ></div>
      }
    </section>
    <section jpPanel="Corriger une association">
      @for (m of linked(); track m.id) {
        <div [jpRow]="m.subject" [detail]="store.job(m.linkedJob)?.company ?? ''">
          <div class="actions">
            <button class="btn small-btn" [jpAct]="() => thread(m.id)">Fil de discussion</button>
            <button class="btn small-btn" [jpAct]="() => unlink(m)">Dissocier</button>
          </div>
        </div>
      } @empty {
        <p class="hint">Aucun message associé.</p>
      }
    </section>
  `,
})
export class MailScreen {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly dialogs = inject(Dialogs);
  protected readonly store = inject(Store);
  protected readonly recruiting = RECRUITING;
  protected readonly statuses = STATUSES;
  protected readonly filters = [
    ['relevant', 'Recrutement'],
    ['all', 'Tous les messages'],
    ...[...RECRUITING, 'Alerte d’offres'].map((c) => [c, c] as const),
  ] as const;
  protected readonly filter = signal('relevant');
  protected readonly picked = signal('');
  protected readonly shown = computed(() => {
    const f = this.filter();
    return this.store
      .mails()
      .filter(
        (m) =>
          f === 'all' || (f === 'relevant' ? m.category !== 'Autre' || m['suggestions']?.length : m.category === f),
      );
  });
  protected readonly selected = computed(
    (): Mail | undefined => this.shown().find((m) => m.id === this.picked()) ?? this.shown()[0],
  );
  protected readonly linked = computed(() =>
    this.store
      .mails()
      .filter((m) => m.linkedJob)
      .slice(0, 20),
  );
  protected readonly jobs = computed(() => this.store.jobs().map((j) => [j.id, j.company + ' — ' + j.title] as const));
  protected readonly link = linkedSignal(() => {
    const m = this.selected();
    const status =
      { 'Accusé de réception': '', 'Réponse potentielle': 'Réponse reçue' }[m?.category ?? ''] ?? m?.category ?? '';
    return { jobId: m?.linkedJob ?? '', status: STATUSES.includes(status) ? status : '' };
  });

  constructor() {
    void this.store.loadMails().catch((error) => this.ui.fail(error));
  }
  protected importMail(): void {
    this.ui.open(MailImport, { done: () => this.filter.set('all') });
  }
  protected async sync(provider: string): Promise<void> {
    const d = await this.api.post('/api/' + provider + '/sync');
    await this.store.refresh();
    await this.store.loadMails();
    this.ui.toast(
      d['skipped']
        ? 'Synchronisation déjà en cours.'
        : d['count'] + ' messages lus' + (d['added'] === undefined ? '.' : `, ${d['added']} nouveaux.`),
    );
  }
  protected async reply(mailId: string): Promise<void> {
    await this.dialogs.reply(await this.api.post('/api/replies', { mailId }));
  }
  protected async read(mailId: string): Promise<void> {
    this.ui.open(MailContent, { content: await this.api.post('/api/mail/content', { mailId }) });
  }
  protected async thread(id: string): Promise<void> {
    this.ui.open(MailThread, { thread: await this.api.get('/api/workshop/mail-thread', { id }) });
  }
  protected readonly associate = async (): Promise<void> => {
    const { jobId, status } = this.link();
    if (!jobId) throw new Error('Choisis une candidature.');
    await this.api.post('/api/mail/link', { mailId: this.selected()!.id, jobId, status });
    await this.store.refresh();
    await this.store.loadMails();
    this.ui.toast('Association enregistrée.');
  };
  protected async unlink(m: Mail): Promise<void> {
    if (!this.ui.confirm('Dissocier ce message de la candidature sans changer son statut ?')) return;
    await this.api.post('/api/workshop/mail-link', {
      mailId: m.id,
      jobId: null,
      expectedJobId: m.linkedJob,
      confirm: true,
    });
    await this.store.loadMails();
  }
}
