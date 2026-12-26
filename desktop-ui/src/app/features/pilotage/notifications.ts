import { Component, inject } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-notifications',
  imports: [KIT],
  template: `
    <div
      jpHead="Notifications"
      desc="Choisis les alertes qui doivent attirer ton attention, sans modifier l’historique."
    >
      <button class="btn" jpNav="activity">Journal complet</button>
      <button class="btn" [jpAct]="reload">Actualiser</button>
    </div>
    @if (store.notifications(); as n) {
      <div class="grid-cards">
        <article jpMetric="Non lues" [value]="n['unread'] || 0" icon="◉"></article>
        <article jpMetric="Différées" [value]="n['deferred'] || 0" icon="◷"></article>
      </div>
      @if (form(); as f) {
        <section jpPanel="Préférences">
          <label class="field">Mode<select [jpSelect]="modes" [(value)]="f.mode"></select></label>
          <label class="field"
            >Intervalle du résumé<select [jpSelect]="digests" [(value)]="f.digestMinutes"></select
          ></label>
          <label class="check"><input type="checkbox" [(ngModel)]="f.quiet" /> Heures silencieuses</label>
          <div class="split">
            <label class="field">Début<input type="time" [(ngModel)]="f.quietFrom" /></label>
            <label class="field">Fin<input type="time" [(ngModel)]="f.quietTo" /></label>
          </div>
          <label class="field">Fuseau horaire IANA<input placeholder="Europe/Paris" [(ngModel)]="f.timezone" /></label>
          <details>
            <summary>
              Types d’événements à notifier ({{ n['types'].length - n['preferences'].mutedTypes.length }} activés)
            </summary>
            <div class="profile-skill-links">
              @for (type of n['types']; track type.id) {
                <label class="check"><input type="checkbox" [(ngModel)]="f.enabled[type.id]" /> {{ type.label }}</label>
              }
            </div>
          </details>
          <jp-conflict [form]="form" />
          <div class="actions"><button class="btn primary" [jpAct]="save">Enregistrer les préférences</button></div>
          <p class="hint">
            Les changements s’appliquent aux événements routés ensuite. Les événements masqués restent dans Activité.
            Les alertes ne sont pas livrées sur téléphone ni avec le navigateur fermé.
          </p>
        </section>
      }
      <section jpPanel="Alertes disponibles">
        @if (n['items']?.length) {
          <button class="btn small-btn" [jpAct]="read">Marquer les alertes affichées comme lues</button>
          @for (item of n['items']; track item.event_id) {
            <div class="activity-item" [class.unread]="!item.read_at">
              <span class="activity-dot" [class]="item.severity"></span>
              <div>
                <strong>{{ item.summary }}</strong>
                <p class="small">{{ item.occurred_at | moment }}</p>
                @if (item.mode === 'digest') {
                  <span class="pill">Résumé</span>
                }
              </div>
            </div>
          }
        } @else {
          <div
            jpEmpty="Aucune alerte disponible"
            desc="Les prochaines alertes apparaîtront en fonction de tes préférences."
          ></div>
        }
      </section>
    } @else {
      <p class="hint" role="status">Chargement…</p>
    }
  `,
})
export class Notifications {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly store = inject(Store);
  protected readonly modes = [
    ['all', 'Chaque événement'],
    ['important', 'Importants seulement'],
    ['digest', 'Résumé périodique'],
  ] as const;
  protected readonly digests = ['15', '30', '60', '120'].map((m) => [m, m + ' minutes'] as const);

  protected readonly form = editable(() => {
    const p = this.store.notifications()?.['preferences'];
    if (!p) return null;
    return {
      mode: p.mode as string,
      digestMinutes: String(p.digestMinutes),
      quiet: p.quiet as boolean,
      quietFrom: p.quietFrom as string,
      quietTo: p.quietTo as string,
      timezone: p.timezone as string,
      enabled: Object.fromEntries(this.types().map((id) => [id, !p.mutedTypes.includes(id)])),
    };
  });
  private readonly types = (): string[] => (this.store.notifications()?.['types'] ?? []).map((t: Payload) => t['id']);

  constructor() {
    void this.reload().catch((error) => this.ui.fail(error));
  }
  protected readonly reload = (): Promise<void> => this.store.loadNotifications();
  protected readonly read = async (): Promise<void> => {
    const ids = this.store
      .notifications()!
      ['items'].filter((x: Payload) => !x['read_at'])
      .map((x: Payload) => x['event_id']);
    this.store.notifications.set(await this.api.post('/api/notifications/read', { ids }));
  };
  protected readonly save = async (): Promise<void> => {
    const saved = await this.form.save((form) => {
      const { enabled, digestMinutes, ...rest } = form!;
      const mutedTypes = this.types().filter((id) => !enabled[id]);
      return this.api.patch('/api/notifications/preferences', {
        ...rest,
        digestMinutes: Number(digestMinutes),
        mutedTypes,
      });
    });
    this.store.notifications.set(saved);
    this.ui.toast('Préférences enregistrées.');
  };
}
