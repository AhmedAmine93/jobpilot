import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const CODES = [
  ['connector_issue', 'Connecteur'],
  ['agent_issue', 'Agent'],
  ['other', 'Autre'],
  ['redis_unreachable', 'Redis'],
  ['queue_backlog', 'File chargée'],
] as const;
const LABELS: Record<string, string> = Object.fromEntries(CODES);

@Component({
  selector: 'jp-ops',
  imports: [KIT],
  template: `
    <div jpHead="Support & exploitation" desc="État technique local, sans CV, mails ni secrets."></div>
    @if (page.value(); as d) {
      <section class="aurora-report-grid">
        <article jpKpi="Incidents actifs" [value]="active()"></article>
        <article jpKpi="Mémoire (Mio)" [value]="round(d['memoryBytes'] / 1048576)"></article>
        <article
          jpKpi="Redis"
          [value]="d['redis'].enabled ? (d['redis'].reachable ? 'OK' : 'Indisponible') : 'Désactivé'"
        ></article>
        <article jpKpi="Métriques" [value]="d['metricsEnabled'] ? 'Actives' : 'Inactives'"></article>
      </section>
      <section jpPanel="État du service">
        <p>{{ round(d['uptimeSeconds'] / 60) }} min d’activité · File : {{ d['paused'] ? 'suspendue' : 'active' }}</p>
        @for (q of queue(); track q[0]) {
          <p>{{ q[0] }} : {{ q[1] }}</p>
        }
        <div class="actions">
          <button class="btn" [jpAct]="page.reload">Actualiser</button>
          <button class="btn" [jpAct]="toggleQueue">{{ d['paused'] ? 'Reprendre' : 'Suspendre la file' }}</button>
        </div>
      </section>
      <section jpPanel="Incidents techniques">
        <div class="filter-row">
          <label class="field">Catégorie<select [jpSelect]="codes" [(value)]="code"></select></label>
          <button class="btn" [jpAct]="() => change({ action: 'open', code: code() })">Ouvrir un incident</button>
          <label class="field">Filtrer les incidents<select [jpSelect]="filters" [(value)]="filter"></select></label>
        </div>
        @for (i of shown(); track i['id']) {
          <div [jpRow]="labels[i['code']] ?? i['code']" [detail]="i['state'] + ' · ' + i['opened']">
            @if (i['state'] !== 'resolved') {
              <div class="actions">
                <button class="btn small-btn" [jpAct]="() => change({ id: i['id'], action: 'acknowledged' })">
                  Prendre en charge
                </button>
                <button class="btn small-btn" [jpAct]="() => resolve(i['id'])">Clôturer</button>
              </div>
            }
          </div>
        } @empty {
          <p class="hint">Aucun incident.</p>
        }
      </section>
      <section jpPanel="Administration">
        <div class="actions">
          @for (l of links; track l[0]) {
            <button class="btn" [jpNav]="l[0]">{{ l[1] }}</button>
          }
          <a
            class="btn"
            target="_blank"
            rel="noopener noreferrer"
            href="https://github.com/AhmedAmine93/jobpilot/blob/dev/docs/EXPLOITATION_CLOUD.md"
            >Runbook exploitation</a
          >
        </div>
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Ops {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly round = Math.round;
  protected readonly codes = CODES;
  protected readonly labels = LABELS;
  protected readonly filters = [
    ['active', 'En cours'],
    ['resolved', 'Résolus'],
    ['all', 'Tous'],
  ] as const;
  protected readonly links = [
    ['settings', 'Paramètres, diagnostics et confidentialité'],
    ['agents', 'Configuration des agents'],
    ['workers', 'Workers privés'],
    ['accounts', 'Connecteurs de messagerie'],
    ['queue', 'File des tâches'],
    ['activity', 'Journal d’activité'],
    ['mobile', 'Association mobile'],
    ['room', 'Salle des agents'],
  ] as const;
  protected readonly code = signal<string>('connector_issue');
  protected readonly filter = signal<string>('active');
  protected readonly page = live(() => this.api.get('/api/ops'));
  private readonly incidents = computed((): Payload[] => this.page.value()?.['incidents'] ?? []);
  protected readonly active = computed(() => this.incidents().filter((i) => i['state'] !== 'resolved').length);
  protected readonly shown = computed(() =>
    this.incidents().filter(
      (i) => this.filter() === 'all' || (i['state'] === 'resolved') === (this.filter() === 'resolved'),
    ),
  );
  protected readonly queue = computed(() => Object.entries(this.page.value()?.['queue'] ?? {}) as [string, number][]);

  protected async change(body: Payload): Promise<void> {
    await this.api.post('/api/ops/incidents', { ...body, confirm: true });
    await this.page.reload();
  }
  protected async resolve(id: string): Promise<void> {
    if (this.ui.confirm('Confirme la résolution de l’incident.')) await this.change({ id, action: 'resolved' });
  }
  protected readonly toggleQueue = async (): Promise<void> => {
    if (!this.ui.confirm('Modifier l’exécution des nouvelles tâches ?')) return;
    await this.api.patch('/api/queue/config', { paused: !this.page.value()!['paused'] });
    await this.page.reload();
  };
}
