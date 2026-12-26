import { Component, inject } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-contacts',
  imports: [KIT],
  template: `
    <div jpHead="Carnet recruteurs" desc="Canaux professionnels enregistrés par le Guetteur pour ce profil."></div>
    @if (page.value(); as d) {
      <section [jpPanel]="d.contacts.length + ' contact(s)'">
        @for (c of d.contacts; track c['id']) {
          <div
            [jpRow]="join([c['company'], c['name']])"
            [detail]="join([c['role'], c['channel'], c['destination'], 'vérifié le ' + (c['verified'] | moment)])"
          >
            <span class="pill" [class]="c['blocked'] ? 'rose' : 'green'">{{
              c['blocked'] ? 'Opposé' : 'Autorisé'
            }}</span>
          </div>
        } @empty {
          <p class="hint">Aucun contact enregistré.</p>
        }
        <button class="btn small-btn" jpNav="watcher">Ajouter ou contacter depuis le Guetteur</button>
      </section>
      <section jpPanel="Réponses à mes prises de contact">
        @for (r of d.replies; track r['id']) {
          <div [jpRow]="r['company'] + ' · contacté le ' + (r['sentAt'] | moment)" [detail]="r['reason']">
            <div class="actions">
              @if (r['outcome']) {
                <span class="pill" [class.green]="r['outcome'] === 'replied'">{{ outcomes[r['outcome']] }}</span>
              }
              @if (r['suggestion'] && r['suggestion'] !== r['outcome']) {
                <button class="btn small-btn" [jpAct]="() => confirm(r)">
                  Confirmer : {{ outcomes[r['suggestion']] }}
                </button>
              }
            </div>
          </div>
        } @empty {
          <p class="hint">Aucune prise de contact enregistrée.</p>
        }
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Contacts {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly outcomes: Record<string, string> = {
    replied: 'Réponse',
    declined: 'Refus',
    no_response: 'Pas de réponse',
  };
  protected readonly page = live(async () => {
    const [watcher, { replies }] = await Promise.all([
      this.api.get('/api/watcher'),
      this.api.get('/api/watcher/replies'),
    ]);
    return { contacts: watcher['contacts'] as Payload[], replies: replies as Payload[] };
  });
  protected join(parts: (string | null)[]): string {
    return parts.filter(Boolean).join(' · ');
  }
  protected async confirm(reply: Payload): Promise<void> {
    if (!this.ui.confirm('Enregistrer ce retour ? Tu pourras le corriger dans le Guetteur.')) return;
    const body = { profileId: this.store.profile().id, outcome: reply['suggestion'], confirm: true };
    await this.api.post('/api/watcher/outcome/' + encodeURIComponent(reply['id']), body);
    await this.page.reload();
  }
}
