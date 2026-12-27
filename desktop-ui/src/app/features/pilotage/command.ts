import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { timeline } from '../../core/timeline';
import { Ui } from '../../core/ui';
import { ENGINES, REASONS, ROLES, span, STATES, TOOLS } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';

const AGENTS: Record<string, [string, string]> = {
  working: ['En travail', 'green'],
  queued: ['En attente', 'amber'],
  paused: ['En pause', 'amber'],
  idle: ['Au repos', ''],
};

@Component({
  selector: 'jp-command',
  imports: [KIT],
  template: `
    <div
      jpHead="Commandement"
      desc="L’état réel de chaque agent, avec sa dernière preuve. Tout peut être arrêté d’ici."
    >
      <span role="status" id="command-live">
        @if (feed.staleFor(); as age) {
          <span class="pill rose">Vue périmée depuis {{ age }} s : le serveur ne répond pas</span>
        } @else if (feed.loaded()) {
          <span class="pill green">En direct</span>
        }
      </span>
    </div>
    @if (page.value(); as d) {
      <div class="split">
        <div class="stack">
          <section jpPanel="Arrêt d’urgence">
            @if (d['emergency'].active) {
              <p class="notice warn">
                Actif depuis le {{ d['emergency'].at | moment }} : aucun envoi n’est possible, aucune sortie réseau non
                plus. Les fonctions locales restent disponibles.
              </p>
              <button class="btn" [jpAct]="release">Lever l’arrêt</button>
            } @else {
              <p class="small">
                Bloque tous les envois et toutes les sorties réseau, arrête la tâche en cours, suspend la file et annule
                ce qui n’est pas encore parti. Un message déjà envoyé ne peut pas être rappelé.
              </p>
              <button class="btn danger" [jpAct]="engage">Tout arrêter</button>
            }
          </section>
          <section jpPanel="Tâche en cours" id="command-running" tabindex="-1">
            @if (d['running']; as run) {
              <div [jpRow]="roles[run.role] ?? run.role" [detail]="running(run)">
                @if (run.stopRequestedAt) {
                  <span class="pill amber">Arrêt demandé, pas encore confirmé</span>
                } @else {
                  <button class="btn small-btn danger" [jpAct]="() => stop(run.task)">Arrêter</button>
                }
              </div>
            } @else {
              <p class="small">Aucune tâche en cours pour ce profil.</p>
            }
            <p class="hint" role="status">{{ stopped() }}</p>
          </section>
        </div>
        <section jpPanel="File et ressources">
          <div jpRow="File" [detail]="d['queue'].pending + ' tâche(s) en cours ou en attente'">
            <span class="pill" [class]="d['queue'].paused || d['queue'].profilePaused ? 'amber' : 'green'">{{
              d['queue'].paused ? 'Suspendue' : d['queue'].profilePaused ? 'Profil en pause' : 'Active'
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
              [detail]="x.calls + ' appel(s) aujourd’hui · jetons déclarés : ' + (x.declaredTokens ?? 'non communiqué')"
            ></div>
          }
          <div class="actions">
            <button class="btn" [jpAct]="toggleQueue">
              {{ d['queue'].paused ? 'Reprendre la file' : 'Suspendre la file' }}
            </button>
            <button class="btn" [jpAct]="toggleProfile">
              {{ d['queue'].profilePaused ? 'Reprendre ce profil' : 'Mettre ce profil en pause' }}
            </button>
            <button class="btn" [jpAct]="page.reload">Actualiser</button>
          </div>
          <p class="hint">
            La pause du profil retient ses tâches et ses envois ; les autres profils continuent. {{ d['notice'] }}
          </p>
        </section>
      </div>
      <section jpPanel="Chronologie" class="section" [flush]="true">
        <label class="field" controls
          >Agent
          <select [jpSelect]="actors()" blank="Tous" [(value)]="role"></select
        ></label>
        @if (feed.missed()) {
          <p class="notice warn">{{ feed.missed() }} événement(s) effacé(s) avant d’avoir été lus.</p>
        }
        @if (events().length) {
          <div
            class="table-wrap"
            [style.max-height.px]="460"
            tabindex="0"
            role="region"
            aria-label="Chronologie des agents"
          >
            <table class="table" id="command-timeline">
              <thead>
                <tr>
                  <th>Heure</th>
                  <th>Agent</th>
                  <th>Étape</th>
                  <th>État</th>
                  <th>Moteur et destination</th>
                  <th>Durée</th>
                </tr>
              </thead>
              <tbody>
                @for (e of events(); track e['seq']) {
                  <tr [attr.data-seq]="e['seq']">
                    <td>{{ time(e['at']) }}</td>
                    <td>
                      {{ roles[e['role']] ?? e['role'] }}
                      @if (e['task']) {
                        <span class="job-company">Tâche {{ e['task'] }}</span>
                      }
                    </td>
                    <td>{{ step(e) }}</td>
                    <td>
                      <span class="pill" [class]="states[e['state']]?.[1]">{{
                        states[e['state']]?.[0] ?? e['state'] ?? '—'
                      }}</span>
                      @if (e['reason']) {
                        <span class="job-company">{{ reasons[e['reason']] ?? 'code ' + e['reason'] }}</span>
                      }
                    </td>
                    <td>{{ engine(e) }}</td>
                    <td>{{ duration(e['durationMs']) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div jpEmpty="Aucun événement" desc="Les prochaines étapes des agents s’afficheront ici."></div>
        }
        <p class="hint panel-body">
          Des codes, des durées et des compteurs : ni CV, ni message, ni adresse, ni texte écrit par un modèle.
        </p>
      </section>
      <div class="split">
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
        <div class="stack">
          <section jpPanel="Actes vers l’extérieur">
            <div jpRow="Attendent ton accord" detail="Dossiers et réponses préparés, rien n’est parti">
              <strong class="score">{{ d['acts'].waiting }}</strong>
            </div>
            <div jpRow="Envoi en cours" detail="Ne peut plus être rappelé">
              <strong class="score">{{ d['acts'].sending }}</strong>
            </div>
            <div jpRow="Transmis" detail="Acceptés par la messagerie ou déclarés par toi">
              <strong class="score">{{ d['acts'].sent }}</strong>
            </div>
            <div jpRow="Résultat inconnu" detail="Vérifie tes messages envoyés : JobPilot ne renvoie jamais seul">
              <strong class="score" [class.low]="d['acts'].uncertain">{{ d['acts'].uncertain }}</strong>
            </div>
            @for (c of d['connectors']; track c.name) {
              <div [jpRow]="c.name" [detail]="connector(c)">
                @if (c.last) {
                  <span class="pill" [class]="states[c.last.state]?.[1]">{{ states[c.last.state]?.[0] }}</span>
                }
              </div>
            }
          </section>
          <section jpPanel="Protection sur ce PC">
            @for (f of d['confinement'].families; track f.id) {
              <div [jpRow]="f.label" [detail]="f.detail + ' Sinon : ' + f.fallback + '.'">
                <span class="pill">{{ f.level }}</span>
              </div>
            }
          </section>
        </div>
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
  protected readonly feed = timeline(() => void this.page.reload().then(() => this.settle()));
  protected readonly role = signal('');
  protected readonly stopped = signal('');
  private stopping: string | null = null;
  protected readonly roles = ROLES;
  protected readonly states = STATES;
  protected readonly reasons = REASONS;
  protected readonly duration = span;
  protected readonly state = (agent: Payload) => AGENTS[agent['state']] ?? [agent['state'], ''];
  protected readonly events = computed(() =>
    this.feed.events().filter((e) => !this.role() || e['role'] === this.role()),
  );
  protected readonly actors = computed(() =>
    [...new Set([...this.feed.events().map((e) => e['role'] as string), this.role()])]
      .filter(Boolean)
      .sort()
      .map((id) => [id, ROLES[id] ?? id] as const),
  );

  protected readonly time = (at: string): string => new Date(at).toLocaleTimeString('fr-FR');
  protected step(e: Payload): string {
    if (e['kind'] === 'task') return 'Tâche';
    if (e['kind'] === 'act') return 'Acte externe';
    if (e['kind'] === 'control') return 'Commande';
    return TOOLS[e['tool']] ?? e['tool'] ?? 'Étape';
  }
  protected engine(e: Payload): string {
    const cost =
      e['engine'] === 'cloud' ? (e['tokens'] === null ? 'coût inconnu' : e['tokens'] + ' jetons déclarés') : null;
    return [ENGINES[e['engine']], e['target'], cost].filter(Boolean).join(' · ') || '—';
  }
  protected running(run: Payload): string {
    return `${TOOLS[run['tool']] ?? 'Démarrage'} · depuis ${this.time(run['since'])} · tâche ${run['task'].slice(0, 8)}`;
  }
  protected connector(c: Payload): string {
    const last = c['last'] ? 'dernier passage de ce profil le ' + new Date(c['last'].at).toLocaleString('fr-FR') : '';
    return `${c['callsToday']} appel(s) et ${c['refusedToday']} refus aujourd’hui sur ce PC${last && ' · ' + last}`;
  }
  protected proof(agent: Payload): string {
    const duration = agent['durationMs'];
    const last = agent['last'] && !['succeeded'].includes(agent['last'].state) ? agent['last'] : null;
    return [
      `${agent['done24h']} réussie(s), ${agent['failed24h']} en échec sur 24 h`,
      `durée médiane ${span(duration.p50)}, p95 ${span(duration.p95)}`,
      last &&
        `dernière tâche : ${(STATES[last.state]?.[0] ?? last.state).toLowerCase()}${last.reason ? ', ' + (REASONS[last.reason] ?? 'code ' + last.reason) : ''}`,
      agent['proof'] ? `dernière preuve il y a ${agent['proof'].ageMinutes} min` : 'aucune activité enregistrée',
    ]
      .filter(Boolean)
      .join(' · ');
  }

  protected readonly engage = async (): Promise<void> => {
    if (!this.ui.confirm('Bloquer tous les envois et toutes les sorties réseau maintenant ?')) return;
    const r = await this.api.post('/api/emergency/engage', { confirm: true });
    await this.page.reload();
    this.ui.toast(
      `Arrêt confirmé : ${r['stoppedTasks']} tâche(s) arrêtée(s), ${r['canceledTasks']} annulée(s), ${r['expiredAuthorizations']} autorisation(s) retirée(s). ${r['notice']}`,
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
  protected readonly toggleProfile = async (): Promise<void> => {
    await this.api.patch('/api/queue/config', { profilePaused: !this.page.value()!['queue'].profilePaused });
    await this.page.reload();
  };
  protected async cancel(task: string): Promise<void> {
    if (!this.ui.confirm('Annuler cette tâche en attente ?')) return;
    await this.api.post('/api/queue/tasks/' + encodeURIComponent(task) + '/cancel');
    await this.page.reload();
  }
  /** Le clic demande l'arrêt. Seule la fin de la tâche, lue sur le serveur, le confirme. */
  protected async stop(task: string): Promise<void> {
    if (!this.ui.confirm('Arrêter cette tâche ? Le travail déjà enregistré est gardé.')) return;
    await this.api.post('/api/queue/tasks/' + encodeURIComponent(task) + '/cancel');
    this.stopping = task;
    this.stopped.set('Arrêt demandé.');
    // Le bouton disparaît : le clavier reste dans ce panneau.
    document.getElementById('command-running')?.focus();
    await this.page.reload();
    this.settle();
  }
  private settle(): void {
    if (!this.stopping || this.page.value()?.['running']?.task === this.stopping) return;
    this.stopping = null;
    this.stopped.set('Arrêt confirmé par le serveur.');
  }
}
