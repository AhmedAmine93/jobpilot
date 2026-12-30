import { Component, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { KIT } from '../../shared/kit';

const STATES: Record<string, string> = {
  accepted: 'Accepté',
  refused: 'Refusé',
  failed: 'Échec',
  uncertain: 'Incertain',
  queued: 'En attente',
  started: 'Commencé',
  completed: 'Fait',
  canceled: 'Annulé',
  deferred: 'Reporté',
};
const LABELS: Record<string, string> = {
  requestId: 'demande',
  method: '',
  route: '',
  status: 'réponse',
  durationMs: 'durée (ms)',
  errorName: 'erreur',
  at: 'à',
  taskId: 'tâche',
  attempt: 'essai',
  role: 'agent',
};
const ACTORS: Record<string, string> = {
  local: 'Candidat, sur ce PC',
  support: 'Support',
  mobile: 'Téléphone',
  worker: 'Autre PC',
  agent: 'Agent',
  anonymous: 'Appareil non reconnu',
};

/** Journaux techniques et d'audit : ce qui s'est passé, sans contenu ni nom. */
@Component({
  selector: 'jp-journal',
  imports: [KIT],
  template: `
    <section jpPanel="Journal technique">
      <p class="hint">Les dernières lignes depuis le démarrage. Aucune ne contient de CV, de mail ni de nom.</p>
      <div class="filter-row">
        <label class="field">Niveau minimum<select [jpSelect]="levels" [(value)]="level"></select></label>
        <label class="field">Événement<input maxlength="64" placeholder="http.request" [(ngModel)]="event" /></label>
        <label class="field">Numéro de demande<input maxlength="64" [(ngModel)]="requestId" /></label>
        <button class="btn" [jpAct]="logs.reload">Afficher</button>
      </div>
      @if (logs.value(); as l) {
        <div class="table-wrap" tabindex="0" role="region" aria-label="Journal technique">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Heure</th>
                <th scope="col">Niveau</th>
                <th scope="col">Événement</th>
                <th scope="col">Détail</th>
              </tr>
            </thead>
            <tbody>
              @for (e of l['entries']; track $index) {
                <tr>
                  <td>{{ e.ts | moment }}</td>
                  <td>{{ e.level }}</td>
                  <td>
                    <code>{{ e.event }}</code>
                  </td>
                  <td>{{ detail(e) }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="4">Aucune ligne pour ces filtres.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <jp-wait [source]="logs" />
      }
    </section>
    <section jpPanel="Journal d’audit">
      <div class="filter-row">
        <label class="field">Résultat<select [jpSelect]="states" blank="Tous" [(value)]="state"></select></label>
        <label class="field">Action<input maxlength="64" placeholder="protection" [(ngModel)]="action" /></label>
        <button class="btn" [jpAct]="audit.reload">Afficher</button>
      </div>
      @if (audit.value(); as a) {
        @if (!a['ok']) {
          <div jpNotice="warn">Le journal a été modifié hors de JobPilot : ses lignes ne se suivent plus.</div>
        }
        <div class="table-wrap" tabindex="0" role="region" aria-label="Journal d’audit">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">Heure</th>
                <th scope="col">Qui</th>
                <th scope="col">Action</th>
                <th scope="col">Résultat</th>
              </tr>
            </thead>
            <tbody>
              @for (e of a['entries']; track $index) {
                <tr>
                  <td>{{ e.at | moment }}</td>
                  <td>{{ actors[e.actor] ?? e.actor }}</td>
                  <td>
                    <code>{{ e.action }}</code>
                  </td>
                  <td>{{ stateLabels[e.state] ?? e.state }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="4">Aucune ligne pour ces filtres.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <jp-wait [source]="audit" />
      }
    </section>
  `,
})
export class Journal {
  private readonly api = inject(Api);
  protected readonly actors = ACTORS;
  protected readonly stateLabels = STATES;
  protected readonly levels = [
    ['info', 'Tout'],
    ['warn', 'Avertissements et erreurs'],
    ['error', 'Erreurs'],
  ] as const;
  protected readonly states = Object.entries(STATES);
  protected readonly level = signal<string>('info');
  protected readonly event = signal('');
  protected readonly requestId = signal('');
  protected readonly state = signal<string>('');
  protected readonly action = signal('');
  protected readonly logs = live(() =>
    this.api.get('/api/support/logs', {
      level: this.level(),
      event: this.event().trim(),
      requestId: this.requestId().trim(),
    }),
  );
  protected readonly audit = live(() =>
    this.api.get('/api/support/audit', { state: this.state(), action: this.action().trim() }),
  );
  protected detail(entry: Record<string, string | number>): string {
    const shown = Object.entries(entry).filter(([key]) => !['ts', 'level', 'event'].includes(key));
    return shown.map(([key, value]) => ((LABELS[key] ?? key) + ' ' + value).trim()).join(' · ') || '—';
  }
}
