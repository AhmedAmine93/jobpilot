import { Component, inject } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';
import { Protection } from './protection';

@Component({
  selector: 'jp-security',
  imports: [KIT, Protection],
  template: `
    <div jpHead="Sécurité & confidentialité" desc="État réel de l’installation locale et de tes consentements."></div>
    <jp-protection />
    @if (page.value(); as d) {
      <div class="split">
        <section jpPanel="Contrôles de l’installation">
          @for (c of d.diagnostics['checks']; track c.id) {
            <div [jpRow]="c.id" [detail]="c.ok ? c.detail : c.detail + ' ' + c.action">
              <span class="pill" [class]="c.ok ? 'green' : c.required ? 'rose' : 'amber'">{{
                c.ok ? 'Conforme' : c.required ? 'À corriger' : 'Facultatif'
              }}</span>
            </div>
          }
        </section>
        <section jpPanel="Consentements">
          <p class="small">Conservation des données : {{ d.privacy['retentionDays'] }} jours.</p>
          @for (h of d.privacy['history']; track $index) {
            <div [jpRow]="d.privacy['notices'][h.kind] ?? h.kind" [detail]="h.at | moment">
              <span class="pill">{{ h.decision }}</span>
            </div>
          } @empty {
            <p class="hint">Aucune décision enregistrée.</p>
          }
          <button class="btn small-btn" jpNav="workshop">Gérer dans l’Atelier carrière</button>
        </section>
        <section jpPanel="Appareils associés">
          @for (x of d.mobile['devices'] ?? []; track x.id) {
            <div [jpRow]="x.label" [detail]="'Expire le ' + (x.expiresAt | moment)"></div>
          } @empty {
            <p class="hint">Aucun appareil associé.</p>
          }
          <button class="btn small-btn" jpNav="mobile">Compagnon mobile</button>
        </section>
        <section jpPanel="Données anciennes">
          <p class="small">Antérieures au {{ d.old['cutoff'] | moment }}.</p>
          @for (k of kinds; track k[0]) {
            <div [jpRow]="k[1]" detail="Supprimables">
              <strong class="score">{{ d.old['counts'][k[0]] }}</strong>
            </div>
          }
          <p class="hint">{{ d.old['kept'] }}</p>
          <button class="btn danger" [jpAct]="purge">Supprimer ces données</button>
        </section>
      </div>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Security {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly kinds = [
    ['notifications', 'Notifications lues'],
    ['tasks', 'Tâches terminées'],
    ['roomMessages', 'Messages de la Salle'],
    ['reporting', 'Échanges avec Reporting'],
  ] as const;
  protected readonly page = live(async () => {
    const [workshop, diagnostics, mobile, old] = await Promise.all([
      this.api.get('/api/workshop'),
      this.api.get('/api/diagnostics'),
      this.api.get('/api/mobile/status'),
      this.api.get('/api/privacy/purge'),
    ]);
    return { privacy: workshop['privacy'], diagnostics, mobile, old };
  });
  protected readonly purge = async (): Promise<void> => {
    if (!this.ui.confirm('Supprimer définitivement ces données anciennes ?')) return;
    await this.api.delete('/api/privacy/purge', { confirm: true, expected: this.page.value()!.old['counts'] });
    await this.page.reload();
    this.ui.toast('Données anciennes supprimées.');
  };
}
