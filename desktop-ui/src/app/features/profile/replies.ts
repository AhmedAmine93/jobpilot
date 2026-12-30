import { Component, inject } from '@angular/core';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { live } from '../../core/live';
import { KIT } from '../../shared/kit';
import { REPLY_STATES } from './reply-dialog';

@Component({
  selector: 'jp-replies',
  imports: [KIT],
  template: `
    <div jpHead="Réponses aux recruteurs" desc="Brouillons générés localement, jamais envoyés par un agent seul.">
      <button class="btn" jpNav="mail">Messagerie</button>
      <button class="btn" [jpAct]="page.reload">Actualiser</button>
    </div>
    <div jpNotice>
      Depuis Messagerie, sélectionne un message de recrutement puis prépare une réponse. Révise le contenu et confirme
      l’envoi depuis le même compte Outlook, ou copie le texte dans ta messagerie d’origine.
    </div>
    <section jpPanel="Brouillons de réponse">
      @if (page.value(); as r) {
        @for (d of r['drafts']; track d.id) {
          <div
            [jpRow]="d.subject"
            [detail]="
              d.to_address +
              ' · ' +
              (d.provider === 'manual' ? 'à copier dans ta messagerie' : d.provider) +
              ' · ' +
              (d.updated_at | moment)
            "
          >
            <div class="actions">
              <span class="pill" [class]="states[d.state]?.[1] ?? 'amber'">{{ states[d.state]?.[0] ?? d.state }}</span>
              <button class="btn small-btn" [jpAct]="() => dialogs.reply(d.id, page.reload)">Ouvrir</button>
            </div>
          </div>
        } @empty {
          <div jpEmpty="Aucun brouillon" desc="Prépare une réponse depuis un message reçu."></div>
        }
      } @else {
        <jp-wait [source]="page" />
      }
    </section>
  `,
})
export class Replies {
  private readonly api = inject(Api);
  protected readonly dialogs = inject(Dialogs);
  protected readonly states = REPLY_STATES;
  protected readonly page = live(() => this.api.get('/api/replies'));
}
