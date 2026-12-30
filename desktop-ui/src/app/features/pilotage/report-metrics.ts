import { Component, computed, inject } from '@angular/core';
import { Api } from '../../core/api';
import { Files } from '../../core/files';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { KIT } from '../../shared/kit';

const day = (offset = 0): string =>
  new Date(Date.now() + offset * 86400000).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

/** Indicateurs calculés depuis le journal, sans modèle. */
@Component({
  selector: 'jp-report-metrics',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    <section jpPanel="Indicateurs">
      <div class="filter-row">
        <label class="field">Du<input type="date" [(ngModel)]="filters.from" /></label>
        <label class="field">Au<input type="date" [(ngModel)]="filters.to" /></label>
        <label class="field"
          >Métier<select
            [jpSelect]="store.data().categories"
            blank="Tous les métiers"
            [(value)]="filters.category"
          ></select
        ></label>
        <button class="btn small-btn primary" [jpAct]="metrics.reload">Appliquer</button>
        <button class="btn small-btn" [jpAct]="exportReport">Exporter (Markdown)</button>
      </div>
      @if (metrics.value(); as m) {
        <div class="aurora-report-grid">
          @for (kpi of kpis(); track kpi['label']) {
            <article [jpKpi]="kpi['label']" [value]="kpi['count']"></article>
          }
        </div>
        <p class="small">
          {{ m['unknownCompatibility'] }} offre(s) de compatibilité inconnue. « — » : mesure non rattachée à un métier.
        </p>
        @if (gap()) {
          <p class="notice warn">
            {{ gap() }} écart(s) entre le journal et les dossiers : à vérifier dans Candidatures.
          </p>
        }
      } @else {
        <jp-wait [source]="metrics" />
      }
    </section>
  `,
})
export class ReportMetrics {
  private readonly api = inject(Api);
  private readonly files = inject(Files);
  protected readonly store = inject(Store);
  protected readonly filters = { from: day(-6), to: day(), category: '' };
  protected readonly metrics = live(() => this.api.get('/api/reporting/metrics', this.filters));
  protected readonly kpis = computed(() => Object.values<Payload>(this.metrics.value()?.['metrics'] ?? {}));
  protected readonly gap = computed(() => {
    const r = this.metrics.value()?.['reconciliation'];
    return r ? r.missingEvents.length + r.missingDossiers.length : 0;
  });
  protected readonly exportReport = async (): Promise<void> => {
    const { content } = await this.api.get<{ content: string }>('/api/reporting/report', {
      ...this.filters,
      format: 'markdown',
    });
    this.files.save('Rapport-JobPilot.md', content, 'text/markdown');
  };
}
