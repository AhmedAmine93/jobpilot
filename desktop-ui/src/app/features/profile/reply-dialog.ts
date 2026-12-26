import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Api } from '../../core/api';
import { accepted, replyApproval } from '../../core/contracts';
import { editable } from '../../core/editable';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

export const REPLY_STATES: Record<string, [string, string]> = {
  draft: ['À relire', 'amber'],
  sending: ['Envoi en cours', 'amber'],
  accepted: ['Accepté par Outlook', 'green'],
  uncertain: ['Envoi incertain', 'rose'],
  discarded: ['Écarté', 'amber'],
};

@Component({
  selector: 'jp-reply-dialog',
  imports: [KIT],
  template: `
    @let d = draft();
    <div
      jpDialogHead="Réponse au recruteur"
      [desc]="'Brouillon local · ' + (states[d['state']]?.[0] ?? d['state'])"
    ></div>
    <div class="dialog-body stack">
      <label class="field"
        >Destinataire (expéditeur du message source)<input readonly [value]="d['to_address']"
      /></label>
      <label class="field">Objet<input maxlength="300" [readonly]="!open()" [(ngModel)]="form().subject" /></label>
      <label class="field"
        >Texte à relire<textarea
          class="profile-editor"
          maxlength="15000"
          [readonly]="!open()"
          [(ngModel)]="form().body"
        ></textarea>
      </label>
      <div [jpNotice]="d['state'] === 'uncertain' ? 'warn' : ''">
        @if (d['state'] === 'uncertain') {
          L’envoi n’a pas pu être confirmé. Vérifie les éléments envoyés du compte ; aucune nouvelle tentative n’est
          autorisée dans JobPilot.
        } @else if (d['state'] === 'accepted') {
          Outlook a accepté l’envoi. Cela ne garantit pas la livraison.
        } @else if (d['sendable']) {
          Enregistre toute modification avant d’autoriser l’envoi. Aucun envoi sans confirmation du texte enregistré.
        } @else {
          Tu peux copier le texte. Seul un message du même compte Outlook connecté avec autorisation d’envoi est
          éligible à l’envoi depuis JobPilot.
        }
      </div>
      <div class="actions">
        @if (open()) {
          <button class="btn primary" [jpAct]="save">Enregistrer</button>
          @if (d['sendable']) {
            <button class="btn primary" [jpAct]="send">Autoriser l’envoi</button>
          }
          <button class="btn danger" [jpAct]="discard">Écarter</button>
        }
        <button class="btn" [jpAct]="copy">Copier le texte</button>
        <button class="btn" type="button" (click)="ui.dismiss()">Fermer</button>
      </div>
    </div>
  `,
})
export class ReplyDialog {
  readonly initial = input.required<Payload>();
  readonly done = input<() => unknown>(() => null);
  private readonly api = inject(Api);
  protected readonly ui = inject(Ui);
  protected readonly states = REPLY_STATES;
  protected readonly draft = linkedSignal(() => this.initial());
  protected readonly open = computed(() => this.draft()['state'] === 'draft');
  protected readonly form = editable(() => ({
    subject: this.draft()['subject'] as string,
    body: this.draft()['body'] as string,
  }));
  private readonly path = computed(() => '/api/replies/' + encodeURIComponent(this.draft()['id']));

  protected readonly save = async (): Promise<void> => {
    const expectedRevision = this.draft()['revision'];
    this.draft.set(await this.form.save((f) => this.api.patch(this.path(), { expectedRevision, ...f })));
    this.done()();
    this.ui.toast('Brouillon enregistré.');
  };
  protected readonly copy = (): Promise<void> =>
    this.ui.copy(this.form().subject + '\n\n' + this.form().body, 'Texte copié. Aucun envoi effectué.');
  protected readonly discard = async (): Promise<void> => {
    if (!this.ui.confirm('Écarter ce brouillon ?')) return;
    await this.api.post(this.path() + '/discard', { confirm: true });
    this.ui.close();
    this.done()();
    this.ui.toast('Brouillon écarté.');
  };
  protected readonly send = async (): Promise<void> => {
    if (this.form.changed()) throw new Error('Enregistre d’abord le texte modifié.');
    const d = this.draft();
    const request = this.api.post(this.path() + '/approval', { expectedRevision: d['revision'], digest: d['digest'] });
    const a = replyApproval(await request);
    const question = `Envoyer le texte enregistré affiché à ${a.to_address} avec l’objet « ${a.subject} » depuis Outlook ?`;
    if (!this.ui.confirm(question)) return;
    const next = await this.api.post(this.path() + '/send', {
      approvalId: a.approvalId,
      digest: a.digest,
      confirm: true,
    });
    this.draft.set(next);
    this.done()();
    const sent = accepted(next);
    this.ui.toast(sent ? 'Envoi accepté par Outlook.' : 'Envoi incertain : vérifie les éléments envoyés.', !sent);
  };
}
