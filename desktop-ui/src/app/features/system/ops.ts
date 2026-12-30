import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Session } from '../../core/session';
import { Ui } from '../../core/ui';
import { STATES } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';

const CODES = [
  ['connector_issue', 'Connecteur'],
  ['agent_issue', 'Agent'],
  ['other', 'Autre'],
  ['redis_unreachable', 'Redis'],
  ['queue_backlog', 'File chargée'],
  ['restart_loop', 'Redémarrages en boucle'],
  ['disk_low', 'Espace disque'],
  ['backup_late', 'Sauvegarde en retard'],
  ['service_slow', 'Service lent'],
] as const;
const LABELS: Record<string, string> = Object.fromEntries(CODES);
const REASONS: Record<string, string> = {
  running: 'En cours',
  signal: 'Arrêt demandé par le système',
  user: 'Arrêt demandé ici',
  'signal-timeout': 'Arrêt, tâche en cours interrompue',
  'user-timeout': 'Arrêt, tâche en cours interrompue',
  unclean: 'Arrêt brutal',
};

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
          <p>{{ states[q[0]]?.[0] ?? q[0] }} : {{ q[1] }}</p>
        }
        <div class="actions">
          <button class="btn" [jpAct]="page.reload">Actualiser</button>
          <button class="btn" [jpAct]="toggleQueue">{{ d['paused'] ? 'Reprendre' : 'Suspendre la file' }}</button>
          @if (!support()) {
            <button class="btn danger" [jpAct]="stop">Arrêter JobPilot</button>
          }
        </div>
      </section>
      <section jpPanel="Battement et arrêts">
        @let h = d['health'];
        @if (h['looping']) {
          <div jpNotice="warn">
            Cinq démarrages ratés de suite : la file est suspendue. Corrige la cause, puis reprends la file.
          </div>
        }
        <p>
          Dernier battement il y a {{ h['ageSeconds'] }} s · retard de la boucle {{ h['lagMs'] }} ms · arrêts brutaux
          sur 24 h : {{ h['unclean24h'] }}
        </p>
        @if (!support()) {
          <div class="split">
            <label class="field"
              >Battement (5 à 300 s)<input type="number" [(ngModel)]="service().heartbeatSeconds"
            /></label>
            <label class="field"
              >Attente de la tâche en cours à l’arrêt (0 à 120 s)<input
                type="number"
                [(ngModel)]="service().drainSeconds"
            /></label>
            <label class="field"
              >Alerte si une tâche dure plus de (1 à 120 min)<input type="number" [(ngModel)]="service().taskMinutes"
            /></label>
          </div>
          <jp-conflict [form]="service" />
          <button class="btn" [jpAct]="saveService">Enregistrer ces réglages</button>
        }
        @for (r of h['runs']; track r.startedAt) {
          <div
            [jpRow]="reasons[r.reason] ?? r.reason"
            [detail]="(r.startedAt | moment) + ' · ' + round(r.seconds / 60) + ' min · ' + r.version"
          ></div>
        }
      </section>
      <section jpPanel="Limites du jour">
        @let l = d['limits'];
        <p>
          Disque libre : {{ l['disk']?.freeMiB ?? 'non mesuré' }} Mio · données :
          {{ l['disk']?.dataMiB ?? 'non mesuré' }} Mio · envois : {{ l['sendsToday'] }} /
          {{ l['settings'].sendsPerDay }}
        </p>
        @for (r of l['reasons']; track r) {
          <div jpNotice="warn">{{ r }} : les tâches concernées attendent.</div>
        }
        @for (e of l['egress']; track e.destination) {
          <div
            [jpRow]="e.destination"
            [detail]="e.calls + ' appel(s) · ' + e.refused + ' refusé(s) · ' + round(e.received / 1024) + ' Kio reçus'"
          ></div>
        } @empty {
          <p class="hint">Aucun appel externe aujourd’hui.</p>
        }
        @if (!support()) {
          <button class="btn small-btn" jpNav="workshop">Changer les limites</button>
        }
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
      @if (!support()) {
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
      }
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Ops {
  protected readonly states = STATES;
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  /** Le support voit et répare ; il ne règle pas le service et n'ouvre pas les autres écrans. */
  protected readonly support = inject(Session).support;
  protected readonly round = Math.round;
  protected readonly codes = CODES;
  protected readonly labels = LABELS;
  protected readonly reasons = REASONS;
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
  protected readonly service = editable(() => {
    const s = this.page.value()?.['health'].settings ?? {};
    return {
      heartbeatSeconds: s.heartbeatSeconds as number,
      drainSeconds: s.drainSeconds as number,
      taskMinutes: s.taskMinutes as number,
    };
  });
  private readonly incidents = computed((): Payload[] => this.page.value()?.['incidents'] ?? []);
  protected readonly active = computed(() => this.incidents().filter((i) => i['state'] !== 'resolved').length);
  protected readonly shown = computed(() =>
    this.incidents().filter(
      (i) => this.filter() === 'all' || (i['state'] === 'resolved') === (this.filter() === 'resolved'),
    ),
  );
  protected readonly queue = computed(() => Object.entries<number>(this.page.value()?.['queue'] ?? {}));

  protected async change(body: Payload): Promise<void> {
    await this.api.post('/api/ops/incidents', { ...body, confirm: true });
    await this.page.reload();
  }
  protected async resolve(id: string): Promise<void> {
    if (this.ui.confirm('Confirme la résolution de l’incident.')) await this.change({ id, action: 'resolved' });
  }
  protected readonly saveService = async (): Promise<void> => {
    await this.service.save((f) => this.api.patch('/api/ops/service', { confirm: true, ...f }));
    await this.page.reload();
    this.ui.toast('Réglages du service enregistrés.');
  };
  protected readonly stop = async (): Promise<void> => {
    const question =
      'Arrêter JobPilot sur ce PC ? La tâche en cours peut finir ; les tâches en attente reprendront au prochain démarrage.';
    if (!this.ui.confirm(question)) return;
    await this.api.post('/api/ops/service/stop', { confirm: true });
    this.ui.toast('JobPilot s’arrête. Relance-le depuis ton raccourci ou « npm start ».');
  };
  protected readonly toggleQueue = async (): Promise<void> => {
    if (!this.ui.confirm('Modifier l’exécution des nouvelles tâches ?')) return;
    await this.api.post('/api/support/queue', { paused: !this.page.value()!['paused'] });
    await this.page.reload();
  };
}
