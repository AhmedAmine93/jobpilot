import { Component, inject, input, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { ROLES, span, TASK_TONES, TOOLS } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';
import { refreshEvery } from '../../shared/refresh';

const STATES = [
  ['done', 'Terminées'],
  ['partial', 'En partie'],
  ['degraded', 'Mode réduit'],
  ['deferred', 'Reportées'],
  ['waiting', 'En attente de toi'],
  ['failed', 'Échecs'],
  ['interrupted', 'Interrompues'],
] as const;

@Component({
  selector: 'jp-execution-dialog',
  imports: [KIT],
  template: `
    <div [jpDialogHead]="run()['agent']" [desc]="run()['label']"></div>
    <div class="dialog-body stack">
      @let x = run();
      <p>{{ x['produced'] || 'Rien de produit.' }}</p>
      @if (x['reason']) {
        <div jpNotice="warn">{{ x['reason'] }}</div>
      }
      <div jpRow="Identifiant" [detail]="x['id']"></div>
      <div
        jpRow="Durée"
        [detail]="
          span(x['durationMs']) +
          ' · tentative ' +
          x['attempt'] +
          (x['deferrals'] ? ' · ' + x['deferrals'] + ' report(s)' : '')
        "
      ></div>
      <div jpRow="Réponse donnée par" [detail]="x['model'] ? 'Modèle ' + x['model'] : 'Règles locales'"></div>
      @if (x['fallback']) {
        <div jpNotice="warn">Règles utilisées à la place du modèle : {{ x['fallback'] }}</div>
      }
      @if (x['ai']; as ai) {
        <div
          jpRow="Calcul local"
          [detail]="
            ai.answers +
            ' réponse(s), ' +
            ai.failures +
            ' sans réponse · ' +
            ai.inputTokens +
            ' jetons lus, ' +
            ai.outputTokens +
            ' écrits · ' +
            ai.seconds +
            ' s' +
            (ai.gpuPercent === null ? '' : ' · ' + ai.gpuPercent + ' % sur la carte graphique')
          "
        ></div>
      }
      @if (x['remaining'].length) {
        <h3>Reste à faire</h3>
        @for (r of x['remaining']; track $index) {
          <p>• {{ r }}</p>
        }
      }
      @if (x['details'].length) {
        <h3>Sources</h3>
        @for (s of x['details']; track $index) {
          <div [jpRow]="s.name" [detail]="s.error || s.reason || (s.found ?? 0) + ' résultat(s)'"></div>
        }
      }
      <h3>Étapes</h3>
      @for (s of x['steps']; track $index) {
        <div
          [jpRow]="tools[s.tool] ?? s.tool"
          [detail]="(s.target ? s.target + ' · ' : '') + span(s.ms) + (s.reason ? ' · ' + s.reason : '')"
        >
          <span class="pill" [class]="s.decision === 'refused' ? 'rose' : ''">{{
            s.decision === 'refused' ? 'Refusée' : s.state === 'failed' ? 'Échec' : 'Faite'
          }}</span>
        </div>
      } @empty {
        <p class="hint">Aucune étape enregistrée.</p>
      }
    </div>
  `,
})
export class ExecutionDialog {
  readonly run = input.required<Payload>();
  protected readonly tools = TOOLS;
  protected readonly span = span;
}

/** Une ligne par exécution : qui, quand, avec quoi, ce qui en est sorti, ce qui reste. */
@Component({
  selector: 'jp-executions',
  imports: [KIT],
  template: `
    <div
      jpHead="Exécutions"
      desc="Ce que chaque passage a vraiment produit. Une tentative du modèle sans réponse n’est jamais comptée comme une réussite."
    >
      <button class="btn" jpNav="team">L’équipe</button>
      <button class="btn" [jpAct]="page.reload">Actualiser</button>
    </div>
    <section jpPanel="Journal" [flush]="true">
      <div controls class="filter-row">
        <label class="field"
          >Agent<select [jpSelect]="roles" blank="Tous" [value]="role()" (valueChange)="pick(role, $event)"></select
        ></label>
        <label class="field"
          >État<select [jpSelect]="states" blank="Tous" [value]="state()" (valueChange)="pick(state, $event)"></select
        ></label>
      </div>
      @if (page.value(); as d) {
        @if (d['executions'].length) {
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>État</th>
                  <th>Résultat</th>
                  <th>Réponse par</th>
                  <th>Durée</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (x of d['executions']; track x.id) {
                  <tr>
                    <td>
                      <strong>{{ x.agent }}</strong><span class="job-company"
                        >{{ x.trigger }} · {{ x.startedAt ? (x.startedAt | moment) : 'pas encore commencée' }}</span
                      >
                    </td>
                    <td>
                      <span class="pill" [class]="tones[x.state]">{{ x.label }}</span>
                      @if (x.resumeAt) {
                        <span class="job-company">Reprise {{ x.resumeAt | moment }}</span>
                      }
                    </td>
                    <td>
                      {{ x.produced || '—' }}
                      @if (x.reason) {
                        <span class="job-company">{{ x.reason }}</span>
                      }
                      @if (x.remaining.length) {
                        <span class="job-company">Reste : {{ x.remaining[0] }}</span>
                      }
                    </td>
                    <td>
                      {{ x.model ?? 'Règles' }}
                      @if (x.fallback) {
                        <span class="job-company">Modèle sans réponse</span>
                      }
                    </td>
                    <td>{{ span(x.durationMs) }}</td>
                    <td>
                      <button class="btn small-btn" [jpAct]="() => open(x.id)">Détail</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div jpEmpty="Aucune exécution" desc="Lance un agent depuis L’équipe."></div>
        }
      } @else {
        <jp-wait [source]="page" />
      }
    </section>
  `,
})
export class Executions {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly tones = TASK_TONES;
  protected readonly span = span;
  protected readonly states = STATES;
  protected readonly roles = Object.entries(ROLES).filter(([id]) => id !== 'candidate');
  protected readonly role = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('agent') ?? '');
  protected readonly state = signal('');
  protected readonly page = live(() => this.api.get('/api/executions', { role: this.role(), state: this.state() }));
  constructor() {
    refreshEvery(this.page, 5000);
  }
  protected pick(target: { set(value: string): void }, value: string): void {
    target.set(value);
    void this.page.reload();
  }
  protected async open(id: string): Promise<void> {
    this.ui.open(ExecutionDialog, { run: await this.api.get('/api/executions/' + encodeURIComponent(id)) });
  }
}
