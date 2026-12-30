import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { accepted, frozenMessage } from '../../core/contracts';
import { Drafts } from '../../core/drafts';
import { Files } from '../../core/files';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { CODES } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';

const newAccount = () => ({
  provider: 'gmail',
  label: '',
  clientId: '',
  clientSecret: '',
  tenant: 'consumers',
  host: 'yahoo',
  user: '',
  password: '',
  smtpPort: '465',
  send: false,
});
const newMessage = () => ({ to: '', subject: '', body: '', versionId: '' });

@Component({
  selector: 'jp-accounts',
  imports: [KIT],
  template: `
    <div
      jpHead="Comptes mail et permissions"
      desc="Gmail, Outlook et IMAP/SMTP : synchronisation par compte, aucun envoi sans confirmation."
    >
      <button class="btn" [jpAct]="page.reload">Actualiser</button>
    </div>
    @if (store.data().demo) {
      <div jpNotice="warn">Démonstration : aucun compte externe ne peut être connecté.</div>
    } @else {
      <div jpNotice>
        Les comptes sont isolés par profil, identités et permissions. Les identifiants restent sur le PC. Les anciens
        connecteurs restent disponibles dans Paramètres.
      </div>
    }
    <section jpPanel="Ajouter un compte">
      <div class="split">
        <label class="field"
          >Fournisseur<select [jpSelect]="['gmail', 'outlook', 'imap']" [(value)]="form.provider"></select
        ></label>
        <label class="field">Nom local du compte<input autocomplete="off" [(ngModel)]="form.label" /></label>
        @if (form.provider === 'imap') {
          <label class="field">Fournisseur IMAP/SMTP<select [jpSelect]="hosts" [(value)]="form.host"></select></label>
          <label class="field">Adresse IMAP<input type="email" autocomplete="off" [(ngModel)]="form.user" /></label>
          <label class="field"
            >Mot de passe application IMAP<input type="password" autocomplete="off" [(ngModel)]="form.password"
          /></label>
          <label class="field">Port SMTP<select [jpSelect]="['465', '587']" [(value)]="form.smtpPort"></select></label>
        } @else {
          <label class="field"
            >ID OAuth (Google/Microsoft)<input autocomplete="off" [(ngModel)]="form.clientId"
          /></label>
          @if (form.provider === 'gmail') {
            <label class="field"
              >Secret client Google<input type="password" autocomplete="off" [(ngModel)]="form.clientSecret"
            /></label>
          } @else {
            <label class="field"
              >Domaine Microsoft<select [jpSelect]="['consumers', 'common']" [(value)]="form.tenant"></select
            ></label>
          }
        }
      </div>
      <label class="check"
        ><input type="checkbox" [(ngModel)]="form.send" /> Autoriser aussi la configuration d’envoi (option
        séparée)</label
      >
      <div jpNotice>
        OAuth : inscrire le callback local /oauth/accounts/callback dans la console du fournisseur. Pour IMAP, installer
        imapflow, pour SMTP nodemailer, avant utilisation. Aucun téléchargement implicite.
      </div>
      <button class="btn primary" [jpAct]="create">Créer le compte</button>
    </section>
    <section jpPanel="Comptes du profil actif">
      @if (page.value(); as d) {
        @for (a of d['accounts']; track a.id) {
          <div
            [jpRow]="a.label"
            [detail]="
              a.provider +
              ' · ' +
              (a.identity || 'Non connecté') +
              (a.send ? ' · Envoi autorisé à configurer' : ' · Lecture')
            "
          >
            <p more class="hint">{{ a.refused || a.redirect || 'IMAP TLS' }}</p>
            <div class="actions">
              <button class="btn small-btn" [jpAct]="() => open(a.id)">Ouvrir</button>
              @if (a.provider !== 'imap') {
                <button class="btn small-btn" [jpAct]="() => connect(a.id)">Autoriser OAuth</button>
              }
              <button class="btn small-btn" [jpAct]="() => remove(a)">Révoquer localement</button>
            </div>
          </div>
        } @empty {
          <p>Aucun compte supplémentaire.</p>
        }
      } @else {
        <jp-wait [source]="page" />
      }
    </section>
    @if (active(); as a) {
      <section [jpPanel]="a['label']">
        <div class="actions">
          <button class="btn primary" [jpAct]="sync">Synchroniser une page</button>
          <button class="btn small-btn" [jpAct]="toggleAuto">
            {{ a['auto'] ? 'Suspendre la lecture automatique' : 'Autoriser la lecture automatique' }}
          </button>
          <button class="btn" [jpAct]="reset">Réinitialiser le curseur</button>
          <button class="btn" [jpAct]="() => open(a!['id'])">Recharger</button>
        </div>
        <p class="hint">
          Les pages sont persistées avant le curseur suivant. En cas d’expiration du curseur, réinitialise-le
          explicitement.
        </p>
        @for (m of messages(); track m['id']) {
          <details>
            <summary>{{ m['subject'] || '(sans objet)' }} · {{ m['received'] }}</summary>
            <p>{{ m['sender'] }} · {{ m['address'] }}</p>
            <p>{{ m['preview'] || 'Aperçu non chargé' }}</p>
            <button class="btn small-btn" [jpAct]="() => listFiles(m['id'])">Lister les pièces jointes</button>
            @if (attachments()?.message === m['id']) {
              @for (f of attachments()!.files; track f['id']) {
                <div [jpRow]="f['name']" [detail]="f['type'] + ' · ' + (f['size'] ?? 'inconnu') + ' octets'">
                  <button class="btn small-btn" [jpAct]="() => download(f)">Télécharger</button>
                </div>
              } @empty {
                <p class="hint">Aucune pièce jointe.</p>
              }
            }
          </details>
        }
      </section>
      <section jpPanel="Préparer un envoi individuel">
        <div jpNotice>
          L’envoi réel nécessite un compte autorisé, un destinataire unique, un aperçu exact et une deuxième
          confirmation. Aucun réessai sur résultat incertain.
        </div>
        <label class="field">Destinataire<input type="email" autocomplete="off" [(ngModel)]="message.to" /></label>
        <label class="field">Objet<input autocomplete="off" [(ngModel)]="message.subject" /></label>
        <label class="field">Message<textarea rows="5" [(ngModel)]="message.body"></textarea></label>
        <label class="field"
          >Version CV du profil (facultatif)<select
            [jpSelect]="versions()"
            blank="Aucune"
            [(value)]="message.versionId"
          ></select>
        </label>
        <button class="btn primary" [jpAct]="prepare">Préparer pour validation</button>
        @if (intent(); as i) {
          <div class="notice">
            <div>
              <strong>Vérifie l’envoi exact</strong>
              <p>{{ i.from }} → {{ i.to }}</p>
              <p>{{ i.subject }}</p>
              <pre class="wrap">{{ i.body }}</pre>
              <p>Version CV : {{ i.versionId || 'aucune' }}</p>
              <button class="btn primary" [jpAct]="execute">Confirmer l’envoi réel</button>
            </div>
          </div>
        }
        <h3>Journal des tentatives</h3>
        @for (d of attempts(); track $index) {
          <p>{{ d['created'] | moment }} — {{ codes[d['state']] ?? d['state'] }}</p>
        }
      </section>
    }
  `,
})
export class Accounts {
  protected readonly codes = CODES;
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly files = inject(Files);
  protected readonly store = inject(Store);
  protected readonly hosts = ['yahoo', 'icloud', 'orange', 'free', 'laposte', 'gmx', 'fastmail', 'zoho'];
  protected form = newAccount();
  protected message = newMessage();
  protected readonly page = live(() => this.api.get('/api/accounts'));
  private readonly activeId = signal('');
  protected readonly active = computed((): Payload | undefined =>
    this.page.value()?.['accounts'].find((a: Payload) => a['id'] === this.activeId()),
  );
  protected readonly messages = signal<Payload[]>([]);
  protected readonly attempts = signal<Payload[]>([]);
  protected readonly attachments = signal<{ message: string; files: Payload[] } | null>(null);
  protected readonly intent = signal<ReturnType<typeof frozenMessage> | null>(null);
  protected readonly versions = computed(() =>
    this.store
      .data()
      .versions.filter((v) => v.profile_id === this.store.profile().id)
      .map((v) => [v.id, v.label] as const),
  );
  constructor() {
    inject(Drafts).track(() => !!this.message.body.trim());
  }
  private path(suffix = '', id = this.activeId()): string {
    return '/api/accounts/' + id + suffix;
  }

  protected readonly create = async (): Promise<void> => {
    if (!this.ui.confirm('Ajouter ce compte au profil actif, sans synchronisation automatique ?')) return;
    await this.api.post('/api/accounts', { ...this.form, smtpPort: Number(this.form.smtpPort), confirm: true });
    this.form = newAccount();
    await this.page.reload();
  };
  protected async open(id: string): Promise<void> {
    const [messages, attempts] = await Promise.all([
      this.api.get(this.path('/messages', id)),
      this.api.get(this.path('/intents', id)),
    ]);
    this.activeId.set(id);
    this.messages.set(messages['messages']);
    this.attempts.set(attempts['intents']);
    this.attachments.set(null);
    this.intent.set(null);
    await this.page.reload();
  }
  protected async connect(id: string): Promise<void> {
    if (!this.ui.confirm('Ouvrir la page officielle d’autorisation OAuth ?')) return;
    location.assign((await this.api.post(this.path('/connect', id), { confirm: true }))['url']);
  }
  protected async remove(account: Payload): Promise<void> {
    const question =
      'Révoquer ce compte local et supprimer ses messages locaux ? Révoque également les autorisations chez le fournisseur.';
    if (!this.ui.confirm(question)) return;
    await this.api.delete(this.path('', account['id']), { confirm: true, expectedRevision: account['revision'] });
    await this.page.reload();
  }
  protected readonly sync = async (): Promise<void> => {
    if (!this.ui.confirm('Lire une page de cette boîte ?')) return;
    const r = await this.api.post(this.path('/sync'), { confirm: true });
    await this.open(this.activeId());
    this.ui.toast(r['count'] + ' messages · ' + (r['hasMore'] ? 'suite disponible' : 'fin de cette page'));
  };
  protected readonly reset = async (): Promise<void> => {
    if (!this.ui.confirm('Réinitialiser le curseur local sans supprimer les messages ?')) return;
    await this.api.post(this.path('/reset'), { confirm: true });
    await this.open(this.activeId());
  };
  protected readonly toggleAuto = async (): Promise<void> => {
    const a = this.active()!;
    const question = a['auto']
      ? 'Suspendre la synchronisation automatique ?'
      : 'Autoriser une lecture de page au maximum toutes les 5 minutes ?';
    if (!this.ui.confirm(question)) return;
    await this.api.post(this.path('/auto'), { confirm: true, auto: !a['auto'], expectedRevision: a['revision'] });
    await this.page.reload();
  };
  protected async listFiles(message: string): Promise<void> {
    const { files } = await this.api.get<{ files: Payload[] }>(this.path('/files'), { message });
    this.attachments.set({ message, files });
  }
  protected async download(file: Payload): Promise<void> {
    if (!this.ui.confirm('Télécharger cette pièce jointe sans l’ouvrir ? Vérifie son contenu avant ouverture.')) return;
    const body = { messageId: this.attachments()!.message, attachmentId: file['id'], confirm: true };
    const f = await this.api.post(this.path('/download'), body);
    const bytes = Uint8Array.from(atob(f['base64']), (c) => c.charCodeAt(0));
    this.files.save(
      String(f['name'] || 'piece-jointe').replace(/[\\/:*?"<>|]/g, '_'),
      bytes,
      'application/octet-stream',
    );
  }
  protected readonly prepare = async (): Promise<void> => {
    if (!this.ui.confirm('Préparer l’aperçu exact de cet envoi ?')) return;
    const { versionId, ...message } = this.message;
    const body = {
      ...message,
      versionId: versionId || null,
      confirm: true,
      expectedVersion: this.store.profile().version,
    };
    this.intent.set(frozenMessage(await this.api.post(this.path('/prepare'), body)));
  };
  protected readonly execute = async (): Promise<void> => {
    const i = this.intent()!;
    if (!this.ui.confirm('Envoyer réellement ce message exact au destinataire affiché ?')) return;
    const r = await this.api.post(this.path('/execute'), { confirm: true, id: i.id, digest: i.digest });
    this.message = newMessage();
    await this.open(this.activeId());
    this.ui.toast(r['notice'], !accepted(r));
  };
}
