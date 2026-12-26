import { Component, inject } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const STATES: Record<string, [string, string]> = {
  working: ['En travail', 'green'],
  queued: ['En attente', 'amber'],
  paused: ['En pause', 'amber'],
  idle: ['Au repos', ''],
};
const seconds = (ms: number | null): string =>
  ms === null ? '—' : ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s';

@Component({
  selector: 'jp-command',
  imports: [KIT],
  template: `
    <div
      jpHead="Commandement"
      desc="L’état réel de chaque agent, avec sa dernière preuve. Tout peut être arrêté d’ici."
    ></div>
    @if (page.value(); as d) {
      <div class="split">
        <div class="stack">
          <section jpPanel="Arrêt d’urgence">
            @if (d['emergency'].active) {
              <p class="notice warn">Actif depuis le {{ d['emergency'].at | moment }} : aucun envoi n’est possible.</p>
              <button class="btn" [jpAct]="release">Lever l’arrêt</button>
            } @else {
              <p class="small">
                Bloque tous les envois, suspend la file et annule ce qui n’est pas encore parti. Un message déjà envoyé
                ne peut pas être rappelé.
              </p>
              <button class="btn danger" [jpAct]="engage">Tout arrêter</button>
            }
          </section>
          <section jpPanel="File et ressources">
            <div jpRow="File" [detail]="d['queue'].pending + ' tâche(s) en cours ou en attente'">
              <span class="pill" [class]="d['queue'].paused ? 'amber' : 'green'">{{
                d['queue'].paused ? 'Suspendue' : 'Active'
              }}</span>
            </div>
            <div jpRow="Incidents ouverts" detail="Suspendent les envois concernés">
              <strong class="score">{{ d['openIncidents'] }}</strong>
            </div>
            <div
              jpRow="Machine"
              [detail]="d['pressure'].freeMiB + ' Mio libres · charge ' + d['pressure'].loadPerCore + ' par cœur'"
            >
              <span class="pill" [class]="d['pressure'].blocked ? 'rose' : 'green'">{{
                d['pressure'].blocked ? 'Saturée' : 'Disponible'
              }}</span>
            </div>
            @for (x of d['ai']; track x.provider) {
              <div
                [jpRow]="x.provider + (x.paid ? ' (payant)' : ' (local)')"
                [detail]="
                  x.calls + ' appel(s) aujourd’hui · jetons déclarés : ' + (x.declaredTokens ?? 'non communiqué')
                "
              ></div>
            }
            <div class="actions">
              <button class="btn" [jpAct]="toggleQueue">
                {{ d['queue'].paused ? 'Reprendre la file' : 'Suspendre la file' }}
              </button>
              <button class="btn" [jpAct]="page.reload">Actualiser</button>
            </div>
            <p class="hint">{{ d['notice'] }}</p>
          </section>
        </div>
        <section jpPanel="Agents">
          @for (agent of d['agents']; track agent.label) {
            <div [jpRow]="agent.label" [detail]="proof(agent)">
              <div class="actions">
                <span class="pill" [class]="state(agent)[1]">{{ state(agent)[0] }}</span>
                @if (agent.task && agent.state !== 'working') {
                  <button class="btn small-btn" [jpAct]="() => cancel(agent.task)">Annuler</button>
                }
              </div>
            </div>
          }
        </section>
      </div>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Command {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly page = live(() => this.api.get('/api/command'));
  protected readonly state = (agent: Payload) => STATES[agent['state']] ?? [agent['state'], ''];

  protected proof(agent: Payload): string {
    const duration = agent['durationMs'];
    return `${agent['done24h']} réussie(s), ${agent['failed24h']} en échec sur 24 h · durée médiane ${seconds(duration.p50)}, p95 ${seconds(duration.p95)} · ${
      agent['proof'] ? 'dernière preuve il y a ' + agent['proof'].ageMinutes + ' min' : 'aucune activité enregistrée'
    }`;
  }
  protected readonly engage = async (): Promise<void> => {
    if (!this.ui.confirm('Bloquer tous les envois maintenant ?')) return;
    const r = await this.api.post('/api/emergency/engage', { confirm: true });
    await this.page.reload();
    this.ui.toast(
      `${r['canceledTasks']} tâche(s) annulée(s), ${r['expiredAuthorizations']} autorisation(s) retirée(s). ${r['notice']}`,
    );
  };
  protected readonly release = async (): Promise<void> => {
    if (!this.ui.confirm('Autoriser de nouveau les envois ? Chaque dossier devra être autorisé à nouveau.')) return;
    const r = await this.api.post('/api/emergency/release', { confirm: true });
    await this.page.reload();
    this.ui.toast(r['notice']);
  };
  protected readonly toggleQueue = async (): Promise<void> => {
    if (!this.ui.confirm('Modifier l’exécution des nouvelles tâches ?')) return;
    await this.api.patch('/api/queue/config', { paused: !this.page.value()!['queue'].paused });
    await this.page.reload();
  };
  protected async cancel(task: string): Promise<void> {
    if (!this.ui.confirm('Annuler cette tâche en attente ?')) return;
    await this.api.post('/api/queue/tasks/' + encodeURIComponent(task) + '/cancel');
    await this.page.reload();
  }
}
