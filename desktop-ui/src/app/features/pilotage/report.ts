import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Api } from '../../core/api';
import { Files } from '../../core/files';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const day = (offset = 0): string =>
  new Date(Date.now() + offset * 86400000).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

@Component({
  selector: 'jp-report',
  imports: [KIT],
  template: `
    <div jpHead="Reporting IA" desc="Pose tes questions, enchaîne les précisions et vérifie chaque chiffre."></div>
    @if (page.value(); as d) {
      <div class="split">
        <section jpPanel="Conversation">
          <div class="chat-feed" role="log" #feed>
            @for (turn of d['turns']; track turn.at) {
              <div class="bubble mine">{{ turn.message }}</div>
              <div class="bubble">
                {{ turn.answer.text }}
                @for (fact of turn.answer.facts; track $index) {
                  <p class="fact">
                    <span class="pill" [class]="tones[fact.type]">{{ fact.type }}</span> {{ fact.text }}
                  </p>
                }
                @if (turn.answer.options.length) {
                  <div class="actions">
                    @for (option of turn.answer.options; track option) {
                      <button class="btn small-btn" [jpAct]="() => send(option)">{{ option }}</button>
                    }
                  </div>
                }
                @if (turn.answer.sources.length) {
                  <details>
                    <summary>{{ turn.answer.sources.length }} événement(s) source</summary>
                    @for (s of turn.answer.sources; track s.eventId) {
                      <small>{{ s.at | moment }} · {{ s.type }} · {{ s.eventId }}</small>
                    }
                  </details>
                }
                <small>Reporting · {{ turn.at | moment }}</small>
              </div>
            } @empty {
              <p class="hint">
                Exemple : « Combien de candidatures cette semaine ? », puis « Et la semaine dernière ? ».
              </p>
            }
          </div>
          <div class="actions">
            @for (text of suggestions; track text) {
              <button class="btn small-btn" [jpAct]="() => send(text)">{{ text }}</button>
            }
          </div>
          <div class="chat-form">
            <input
              maxlength="240"
              placeholder="Ex. Pourquoi l’offre de Novalys a été écartée ?"
              aria-label="Question à Reporting"
              [(ngModel)]="question"
              (keydown.enter)="submit.click()"
            />
            <button #submit class="btn primary" [jpAct]="() => send(question())">Envoyer</button>
          </div>
          <details>
            <summary>Réglages de la conversation</summary>
            <label class="field"
              >Synthèse périodique (notification locale)
              <select
                [jpSelect]="digests"
                [value]="d['settings'].digest"
                (valueChange)="settings.digest = $event"
              ></select>
            </label>
            <label class="field"
              >Conserver les échanges (jours)
              <input
                type="number"
                min="1"
                max="365"
                [ngModel]="d['settings'].retentionDays"
                (ngModelChange)="settings.retentionDays = $event"
              />
            </label>
            <div class="actions">
              <button class="btn small-btn" [jpAct]="saveSettings">Enregistrer</button>
              <button class="btn small-btn" [jpAct]="clear">Effacer la conversation</button>
            </div>
          </details>
        </section>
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
              {{ m['unknownCompatibility'] }} offre(s) de compatibilité inconnue. « — » : mesure non rattachée à un
              métier.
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
      </div>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Report {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly files = inject(Files);
  protected readonly store = inject(Store);
  private readonly feed = viewChild<ElementRef<HTMLElement>>('feed');

  protected readonly filters = { from: day(-6), to: day(), category: '' };
  protected readonly settings: { digest?: string; retentionDays?: number } = {};
  protected readonly question = signal('');
  protected readonly tones: Record<string, string> = { constat: 'green', hypothèse: 'amber', inconnu: '' };
  protected readonly suggestions = [
    'Bilan',
    'Candidatures cette semaine',
    'Offres compatibles ce mois',
    'Erreurs hier',
  ];
  protected readonly digests = [
    ['off', 'Aucune'],
    ['daily', 'Chaque jour'],
    ['weekly', 'Chaque semaine'],
  ] as const;

  protected readonly page = live(() => this.api.get('/api/reporting'));
  protected readonly metrics = live(() => this.api.get('/api/reporting/metrics', this.filters));
  protected readonly kpis = computed(() => Object.values(this.metrics.value()?.['metrics'] ?? {}) as Payload[]);
  protected readonly gap = computed(() => {
    const r = this.metrics.value()?.['reconciliation'];
    return r ? r.missingEvents.length + r.missingDossiers.length : 0;
  });

  protected async send(message: string): Promise<void> {
    if (!message.trim()) return;
    await this.api.post('/api/reporting/ask', { message });
    this.question.set('');
    await this.page.reload();
    setTimeout(() => this.feed()?.nativeElement.scrollTo({ top: 1e6 }));
  }
  protected readonly saveSettings = async (): Promise<void> => {
    const page = this.page.value()!;
    const next = { ...page['settings'], ...this.settings };
    if (
      next.digest !== 'off' &&
      next.digest !== page['settings'].digest &&
      !this.ui.confirm('Recevoir cette synthèse dans les notifications ?')
    )
      return;
    const settings = await this.api.patch('/api/reporting/settings', {
      digest: next.digest,
      retentionDays: Number(next.retentionDays),
      confirm: true,
    });
    this.page.set({ ...page, settings });
    this.ui.toast('Réglages enregistrés.');
  };
  protected readonly clear = async (): Promise<void> => {
    if (!this.ui.confirm('Effacer toute la conversation avec Reporting ?')) return;
    await this.api.post('/api/reporting/clear', { confirm: true });
    await this.page.reload();
  };
  protected readonly exportReport = async (): Promise<void> => {
    const { content } = await this.api.get<{ content: string }>('/api/reporting/report', {
      ...this.filters,
      format: 'markdown',
    });
    this.files.save('Rapport-JobPilot.md', content, 'text/markdown');
  };
}
