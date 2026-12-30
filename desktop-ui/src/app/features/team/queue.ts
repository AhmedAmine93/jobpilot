import { Component, DestroyRef, inject } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Ui } from '../../core/ui';
import { CODES, REASONS, ROLES, TASK_TONES } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-queue',
  imports: [KIT],
  template: `
    <div
      jpHead="File des agents"
      desc="Les tâches en attente sont enregistrées sur ce PC. Les agents compatibles travaillent en même temps, selon la mémoire libre."
    >
      <button class="btn" jpNav="team">L’équipe</button>
      <button class="btn primary" [disabled]="!page.value()" [jpAct]="pause">
        {{ page.value()?.['paused'] ? 'Reprendre' : 'Suspendre' }}
      </button>
      <button class="btn" [jpAct]="page.reload">Actualiser</button>
    </div>
    @if (page.value(); as q) {
      <div class="grid-cards">
        <article jpMetric="En attente" [value]="q['counts'].queued || 0" icon="◷"></article>
        <article jpMetric="En cours" [value]="q['counts'].running || 0" icon="▤"></article>
        <article jpMetric="Terminées" [value]="q['counts'].succeeded || 0" icon="✓"></article>
        <article jpMetric="En attente de toi" [value]="q['counts'].waiting || 0" icon="!"></article>
      </div>
      <div [jpNotice]="q['paused'] ? 'warn' : ''">
        {{
          q['paused']
            ? 'File suspendue : la tâche en cours finit son travail local, sans nouvelle sortie réseau. Les tâches en attente sont conservées.'
            : 'La file reprend les tâches en attente après redémarrage. Une tâche automatique coupée est reprise ; une tâche lancée à la main t’attend. Un quota atteint reporte la tâche à l’heure affichée. Aucune action d’envoi n’est placée dans cette file.'
        }}
      </div>
      <section jpPanel="Tâches récentes" [flush]="true">
        @if (q['tasks'].length) {
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>État</th>
                  <th>Création</th>
                  <th>Tentative</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (t of q['tasks']; track t.id) {
                  <tr>
                    <td>
                      <strong>{{ roles[t.role] ?? t.role }}</strong><span class="job-company">{{
                        codes[t.trigger] ?? t.trigger
                      }}</span>
                    </td>
                    <td>
                      <span class="pill" [class]="tones[t.view.state]">{{ t.view.label }}</span>
                      @if (t.view.reason) {
                        <span class="job-company">{{ t.view.reason }}</span>
                      } @else if (t.error_code) {
                        <span class="job-company">{{ reasons[t.error_code] ?? 'code ' + t.error_code }}</span>
                      }
                      @if (t.view.resumeAt) {
                        <span class="job-company">Reprise {{ t.view.resumeAt | moment }}</span>
                      }
                      @if (t.view.action) {
                        <span class="job-company">{{ t.view.action }}</span>
                      }
                    </td>
                    <td>{{ t.created_at | moment }}</td>
                    <td>{{ t.attempt }} / 3</td>
                    <td>
                      @if (t.state === 'queued') {
                        <button class="btn small-btn danger" [jpAct]="() => cancel(t.id)">Annuler</button>
                      } @else if (t.state === 'running' && !t.stop_requested_at) {
                        <button class="btn small-btn danger" [jpAct]="() => stop(t.id)">Arrêter</button>
                      } @else if (t.state === 'waiting') {
                        <button class="btn small-btn" [jpAct]="() => retry(t.id)">Reprendre</button>
                      } @else if ((t.state === 'failed' || t.state === 'interrupted') && t.attempt < 3) {
                        <button class="btn small-btn" [jpAct]="() => retry(t.id)">Nouvelle tentative</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div jpEmpty="Aucune tâche" desc="Démarre l’équipe ou un agent."></div>
        }
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Queue {
  protected readonly codes = CODES;
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly tones = TASK_TONES;
  protected readonly roles = ROLES;
  protected readonly reasons = REASONS;
  protected readonly page = live(() => this.api.get('/api/queue'));

  constructor() {
    const timer = setInterval(() => {
      if (!document.hidden && !this.page.failure()) void this.page.reload();
    }, 4000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
  protected readonly pause = async (): Promise<void> => {
    this.page.set(await this.api.patch('/api/queue/config', { paused: !this.page.value()!['paused'] }));
  };
  protected async cancel(id: string): Promise<void> {
    if (!this.ui.confirm('Annuler cette tâche en attente ?')) return;
    await this.api.post('/api/queue/tasks/' + encodeURIComponent(id) + '/cancel');
    await this.page.reload();
  }
  protected async stop(id: string): Promise<void> {
    if (!this.ui.confirm('Arrêter cette tâche ? Le travail déjà enregistré est gardé.')) return;
    await this.api.post('/api/queue/tasks/' + encodeURIComponent(id) + '/cancel');
    await this.page.reload();
  }
  protected async retry(id: string): Promise<void> {
    if (!this.ui.confirm('Créer une nouvelle tentative ? Une recherche peut utiliser les quotas du fournisseur.'))
      return;
    await this.api.post('/api/queue/tasks/' + encodeURIComponent(id) + '/retry', { confirm: true });
    await this.page.reload();
  }
}
