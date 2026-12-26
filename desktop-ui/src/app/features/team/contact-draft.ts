import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Api } from '../../core/api';
import { accepted, frozenMessage } from '../../core/contracts';
import { Drafts } from '../../core/drafts';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

/** Prise de contact : brouillon relu, message figé, puis autorisation d'un envoi unique. */
@Component({
  selector: 'jp-contact-draft',
  imports: [KIT],
  template: `
    <div class="stack subsection">
      <p>{{ draft()['destination'] }}</p>
      <label class="field">Objet<input [(ngModel)]="form().subject" /></label>
      <label class="field">Message à relire<textarea rows="8" [(ngModel)]="form().body"></textarea></label>
      @if (contact()['channel'] === 'email') {
        @if (senders().length) {
          <label class="field">Compte autorisé<select [jpSelect]="senders()" [(value)]="account"></select></label>
          <label class="field"
            >CV à joindre (facultatif)<select [jpSelect]="attachments()" blank="Aucun" [(value)]="version"></select
          ></label>
          <button class="btn" [jpAct]="prepare">Préparer l’envoi</button>
          @if (prepared(); as p) {
            <p class="notice">Autorisation valable 5 minutes. Vérifie le message figé ci-dessous avant d’envoyer.</p>
            <p>{{ p.to }}{{ p.versionId ? ' · CV joint' : ' · Sans pièce jointe' }}</p>
            <pre class="wrap"
              >{{ p.subject }}

{{ p.body }}</pre>
            <button class="btn primary" [jpAct]="send">Autoriser l’envoi unique</button>
          }
        } @else {
          <p class="muted">Connecte un compte avec permission d’envoi dans Comptes mail.</p>
        }
      } @else if (contact()['channel'] === 'platform') {
        <a class="btn" target="_blank" rel="noopener noreferrer" [href]="draft()['destination'] | safe"
          >Ouvrir la plateforme</a
        >
      } @else {
        <p class="muted">Utilise ton téléphone pour ce numéro professionnel ; aucun SMS ou appel automatique.</p>
      }
      <div class="actions">
        <button class="btn" [jpAct]="() => ui.copy(form().body, 'Texte copié.')">Copier le texte</button>
        <button class="btn" [jpAct]="record">Déclarer un contact réalisé manuellement</button>
      </div>
    </div>
  `,
})
export class ContactDraft {
  readonly contact = input.required<Payload>();
  readonly draft = input.required<Payload>();
  readonly accounts = input.required<Payload[]>();
  readonly versions = input.required<Payload[]>();
  readonly done = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  protected readonly ui = inject(Ui);
  protected readonly form = linkedSignal(() => ({
    subject: this.draft()['subject'] as string,
    body: this.draft()['body'] as string,
  }));
  protected readonly senders = computed(() =>
    this.accounts()
      .filter((a) => a['connected'] && a['send'])
      .map((a) => [a['id'] as string, a['label'] + ' · ' + a['provider']] as const),
  );
  protected readonly account = linkedSignal(() => this.senders()[0]?.[0] ?? '');
  protected readonly attachments = computed(() =>
    this.versions().map((v) => [v['id'] as string, v['label'] as string] as const),
  );
  protected readonly version = signal('');
  protected readonly prepared = signal<ReturnType<typeof frozenMessage> | null>(null);

  constructor() {
    inject(Drafts).track(() => this.form().body !== this.draft()['body']);
  }
  private call(operation: string, body: Payload): Promise<Payload> {
    return this.api.post('/api/watcher/' + operation, { ...body, profileId: this.store.profile().id, confirm: true });
  }
  protected readonly prepare = async (): Promise<void> => {
    const question = 'Confirme ce destinataire professionnel, cet objet et ce contenu. Aucun envoi à cette étape.';
    if (!this.ui.confirm(question)) return;
    const prepared = await this.call('prepare/' + this.contact()['id'], {
      ...this.form(),
      accountId: this.account(),
      expectedVersion: this.store.profile().version,
      versionId: this.version() || undefined,
    });
    this.prepared.set(frozenMessage({ ...prepared['intent'], id: prepared['id'] }));
  };
  protected readonly send = async (): Promise<void> => {
    if (!this.ui.confirm('Envoyer ce message unique au destinataire préparé ?')) return;
    const p = this.prepared()!;
    const r = await this.call('execute/' + p.id, { digest: p.digest });
    await this.done()();
    const sent = accepted(r);
    this.ui.toast(
      sent ? 'Accepté par le fournisseur (livraison non garantie).' : 'Envoi incertain : vérifier avant réessai.',
      !sent,
    );
  };
  protected readonly record = async (): Promise<void> => {
    if (!this.ui.confirm('Confirme que tu as contacté le recruteur toi-même.')) return;
    await this.call('record/' + this.contact()['id'], {});
    await this.done()();
  };
}
