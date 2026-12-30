import { Component, computed, inject } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { TASK_TONES } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';
import { refreshEvery } from '../../shared/refresh';

const EVERY = [15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080];
const every = (minutes: number): string =>
  minutes < 60
    ? minutes + ' min'
    : minutes < 1440
      ? minutes / 60 + ' h'
      : minutes === 1440
        ? '1 jour'
        : minutes / 1440 + ' jours';

/** Les 22 agents : démarrer ensemble ou un par un, régler leur fréquence, voir ce qui les retient. */
@Component({
  selector: 'jp-team',
  imports: [KIT],
  template: `
    <div
      jpHead="L’équipe"
      desc="Démarre tous les agents ou un seul. Chacun travaille sur ce qui existe déjà, même sans nouvelle offre."
    >
      @if (page.value(); as d) {
        @if (d['active']) {
          <button class="btn" [jpAct]="() => stop(false)">Mettre en pause</button>
          <button class="btn danger" [jpAct]="() => stop(true)">Tout arrêter</button>
        }
        <button class="btn primary" [jpAct]="start">
          {{ d['active'] ? 'Refaire un passage' : 'Démarrer l’équipe' }}
        </button>
      }
    </div>
    @if (page.value(); as d) {
      <section class="aurora-report-grid" aria-label="État de l’équipe">
        <article jpKpi="Équipe" [value]="d['active'] ? 'Active' : 'En pause'"></article>
        <article jpKpi="Au travail" [value]="count('running')"></article>
        <article jpKpi="En file" [value]="count('queued')"></article>
        <article jpKpi="Reportés" [value]="count('deferred')"></article>
        <article jpKpi="Attendent ton accord" [value]="count('waiting')"></article>
      </section>
      <div [jpNotice]="d['active'] ? 'green' : ''">
        {{
          d['active']
            ? 'Active depuis le ' +
              (d['since'] | moment) +
              '. Chaque agent repart à sa fréquence tant que JobPilot est ouvert, et reprend après un redémarrage.'
            : 'En pause : aucun agent ne repart tout seul. Tu peux toujours en lancer un à la main.'
        }}
        Aucun agent n’envoie de message ni de candidature sans ton accord.
      </div>
      @if (d['runs'][0]; as r) {
        <section jpPanel="Dernier passage" aria-live="polite">
          <p>
            {{ r.startedAt | moment }} · {{ r.done + r.partial }} / {{ r.total }} agent(s) passés
            @if (r.deferred) {
              · {{ r.deferred }} reporté(s)
            }
            @if (r.waiting) {
              · {{ r.waiting }} en attente de toi
            }
            @if (r.failed) {
              · {{ r.failed }} en échec
            }
          </p>
          <div [jpMeter]="r.total ? ((r.done + r.partial) / r.total) * 100 : 0"></div>
          @for (x of r.absent; track x.role) {
            <p class="hint">{{ nameOf(x.role) }} n’est pas parti : {{ x.reason }}</p>
          }
        </section>
      }
      @for (stage of stages(); track stage.name) {
        <section [jpPanel]="stage.name">
          <div class="preset-grid">
            @for (a of stage.agents; track a['role']) {
              <article class="preset-card" [attr.data-agent]="a['role']">
                <div class="status-row">
                  <strong>{{ a['name'] }}</strong>
                  <span class="pill" [class]="tone(a)">{{ label(a) }}</span>
                </div>
                <p class="small">{{ a['mission'] }}</p>
                @if (a['task']?.reason) {
                  <p class="hint">
                    {{ a['task'].reason }}
                    @if (a['task'].resumeAt) {
                      Reprise {{ a['task'].resumeAt | moment }}.
                    }
                  </p>
                }
                @if (a['task']?.action) {
                  <p class="hint">{{ a['task'].action }}</p>
                }
                @if (a['missing']; as m) {
                  <p class="hint">{{ m.reason }}</p>
                }
                <p class="hint">
                  @if (a['task']?.finishedAt) {
                    Dernier passage {{ a['task'].finishedAt | moment }}.
                  }
                  @if (a['nextAt']) {
                    Prochain {{ a['nextAt'] | moment }}.
                  }
                </p>
                <label class="field"
                  >Fréquence<select
                    [jpSelect]="frequencies(a)"
                    [value]="'' + a['everyMinutes']"
                    [attr.aria-label]="'Fréquence de ' + a['name']"
                    (valueChange)="set(a, { everyMinutes: +$event })"
                  ></select>
                </label>
                <div class="actions">
                  @if (a['missing']?.action; as go) {
                    <button class="btn small-btn primary" [jpNav]="go.route">{{ go.label }}</button>
                  } @else {
                    <button
                      class="btn small-btn"
                      [disabled]="busy(a)"
                      [attr.aria-label]="'Lancer ' + a['name']"
                      [jpAct]="() => run(a)"
                    >
                      Lancer
                    </button>
                  }
                  <button
                    class="btn small-btn"
                    [attr.aria-label]="(a['enabled'] ? 'Suspendre ' : 'Activer ') + a['name']"
                    [jpAct]="() => set(a, { enabled: !a['enabled'] })"
                  >
                    {{ a['enabled'] ? 'Suspendre' : 'Activer' }}
                  </button>
                  <button class="btn small-btn" jpNav="executions" [jpQuery]="{ agent: a['role'] }">Exécutions</button>
                </div>
              </article>
            }
          </div>
        </section>
      }
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Team {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly page = live(() => this.api.get('/api/team'));
  private readonly agents = computed((): Payload[] => this.page.value()?.['agents'] ?? []);
  protected readonly stages = computed(() =>
    ((this.page.value()?.['stages'] ?? []) as string[]).map((name, i) => ({
      name,
      agents: this.agents().filter((a) => a['stage'] === i),
    })),
  );
  constructor() {
    refreshEvery(this.page, 4000);
  }
  protected nameOf(role: string): string {
    return this.agents().find((a) => a['role'] === role)?.['name'] ?? role;
  }
  protected count(state: string): number {
    return this.agents().filter((a) => a['task']?.state === state).length;
  }
  protected busy(a: Payload): boolean {
    return ['queued', 'running'].includes(a['task']?.state);
  }
  /** Une tâche vivante passe avant tout ; sinon, ce qui empêche l'agent de partir. */
  protected label(a: Payload): string {
    if (['queued', 'running', 'deferred', 'waiting'].includes(a['task']?.state)) return a['task'].label;
    if (!a['enabled']) return 'Suspendu';
    if (a['missing']) return 'À préparer';
    return a['task']?.label ?? 'Prêt';
  }
  protected tone(a: Payload): string {
    if (['queued', 'running', 'deferred', 'waiting'].includes(a['task']?.state)) return TASK_TONES[a['task'].state];
    if (!a['enabled']) return '';
    if (a['missing']) return 'amber';
    return a['task'] ? (TASK_TONES[a['task'].state] ?? '') : 'green';
  }
  protected frequencies(a: Payload): (readonly [string, string])[] {
    return [...new Set([...EVERY.filter((m) => m >= a['minMinutes']), a['everyMinutes'] as number])]
      .sort((x, y) => x - y)
      .map((m) => ['' + m, 'Toutes les ' + every(m)] as const);
  }
  protected readonly start = async (): Promise<void> => {
    const question =
      'Démarrer l’équipe ? Les agents lisent tes sources autorisées et préparent ton travail. Rien n’est envoyé sans ton accord.';
    if (!this.ui.confirm(question)) return;
    this.page.set(await this.api.post('/api/team/start', { confirm: true }));
  };
  protected async stop(cancel: boolean): Promise<void> {
    const question = cancel
      ? 'Arrêter l’équipe et annuler ses tâches en cours et en file ? Le travail déjà enregistré est gardé.'
      : 'Mettre l’équipe en pause ? Les tâches déjà en file se terminent, puis plus rien ne repart tout seul.';
    if (!this.ui.confirm(question)) return;
    this.page.set(await this.api.post('/api/team/stop', { confirm: true, cancel }));
  }
  protected async run(a: Payload): Promise<void> {
    await this.api.post('/api/team/agents/' + a['role'] + '/run', { confirm: true });
    await this.page.reload();
  }
  protected async set(a: Payload, change: Payload): Promise<void> {
    try {
      this.page.set(await this.api.patch('/api/team/agents/' + a['role'], change));
    } catch (error) {
      this.ui.fail(error);
      await this.page.reload();
    }
  }
}
