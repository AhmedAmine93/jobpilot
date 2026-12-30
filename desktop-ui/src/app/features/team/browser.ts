import { Component, computed, inject } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';
import { refreshEvery } from '../../shared/refresh';

const TONES: Record<string, string> = {
  opening: 'blue',
  running: 'blue',
  paused: 'amber',
  waiting: 'violet',
  done: 'green',
  partial: 'amber',
  blocked: 'rose',
  failed: 'rose',
};
const ACTIONS: Record<string, string> = { pause: 'Mettre en pause', resume: 'Reprendre', close: 'Fermer' };

/** Ce que le navigateur de JobPilot est en train de lire, et la main dessus à tout moment. */
@Component({
  selector: 'jp-browser',
  imports: [KIT],
  template: `
    <div
      jpHead="Navigateur"
      desc="Suis chaque lecture en direct : le site, l’étape, les annonces trouvées. Mets en pause, reprends la main ou ferme."
    >
      <button class="btn" [jpAct]="page.reload">Actualiser</button>
      <button class="btn danger" [disabled]="!open().length" [jpAct]="closeAll">Tout fermer</button>
    </div>
    @if (page.value(); as d) {
      <section jpPanel="Lectures en cours" aria-live="polite">
        @for (s of open(); track s['id']) {
          <article class="task-card stack" [attr.data-session]="s['id']">
            <div class="status-row">
              <strong>{{ s['source'] }}</strong>
              <span class="pill" [class]="tones[s['state']]">{{ s['label'] }}</span>
            </div>
            <p>{{ s['step'] }}</p>
            <p class="small">
              {{ s['engine'] }}{{ s['visible'] ? ' · fenêtre visible' : ' · sans fenêtre' }} · {{ s['pages'] }} page(s)
              · {{ s['seen'] }} annonce(s) vue(s) · {{ s['kept'] }} gardée(s)
            </p>
            @if (s['url']) {
              <p class="small wrap">{{ s['url'] }}</p>
            }
            @if (s['reason']) {
              <div jpNotice="warn">{{ s['reason'] }}</div>
            }
            @if (s['state'] === 'waiting') {
              <p class="hint">
                Le site demande une action humaine. Fais-la toi-même dans la fenêtre du navigateur, puis reprends.
                JobPilot ne la fait jamais à ta place.
              </p>
            }
            <div class="actions">
              @for (op of s['actions']; track op) {
                <button class="btn small-btn" [class.danger]="op === 'close'" [jpAct]="() => act(s, op)">
                  {{ actions[op] }}
                </button>
              }
            </div>
          </article>
        } @empty {
          <div
            jpEmpty="Aucune lecture en cours"
            desc="Le Job Hunter et le Guetteur ouvrent le navigateur quand ils travaillent."
          >
            <button class="btn" jpNav="team">Ouvrir l’équipe</button>
          </div>
        }
      </section>
      <section jpPanel="Réglages">
        <div class="split">
          <label class="field">Navigateur<select [jpSelect]="engines()" [(value)]="form().engine"></select></label>
          <label class="check"
            ><input type="checkbox" [(ngModel)]="form().visible" /> Afficher la fenêtre pendant que l’agent lit</label
          >
        </div>
        <button class="btn primary" [jpAct]="save">Enregistrer</button>
        <p class="hint">
          Un profil vide et temporaire est ouvert à chaque lecture : tes comptes, tes mots de passe et ton historique ne
          sont jamais utilisés. LinkedIn, Indeed et HelloWork interdisent la lecture automatisée : leurs recherches
          s’ouvrent depuis Veille, et c’est toi qui navigues.
        </p>
      </section>
      <section jpPanel="Lectures passées" [flush]="true">
        @if (past().length) {
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Site</th>
                  <th>État</th>
                  <th>Annonces</th>
                  <th>Début</th>
                  <th>Raison</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (s of past(); track s['id']) {
                  <tr>
                    <td>
                      <strong>{{ s['source'] }}</strong><span class="job-company">{{ s['engine'] }}</span>
                    </td>
                    <td>
                      <span class="pill" [class]="tones[s['state']]">{{ s['label'] }}</span>
                    </td>
                    <td>{{ s['kept'] }} / {{ s['seen'] }}</td>
                    <td>{{ s['startedAt'] | moment }}</td>
                    <td>{{ s['reason'] || '—' }}</td>
                    <td>
                      @if (s['actions'].includes('resume')) {
                        <button class="btn small-btn" [jpAct]="() => act(s, 'resume')">Reprendre</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div jpEmpty="Aucune lecture passée"></div>
        }
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Browser {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly tones = TONES;
  protected readonly actions = ACTIONS;
  protected readonly page = live(() => this.api.get('/api/browser'));
  private readonly sessions = computed((): Payload[] => this.page.value()?.['sessions'] ?? []);
  protected readonly open = computed(() => this.sessions().filter((s) => s['live']));
  protected readonly past = computed(() => this.sessions().filter((s) => !s['live']));
  protected readonly engines = computed(() => [
    ['auto', 'Automatique : le premier installé'] as const,
    ...((this.page.value()?.['engines'] ?? []) as Payload[]).map(
      (e) => [e['id'] as string, e['label'] + (e['installed'] ? '' : ' (non installé)')] as const,
    ),
  ]);
  protected readonly form = editable(() => {
    const s: Payload = this.page.value()?.['settings'] ?? {};
    return { engine: (s['engine'] ?? 'auto') as string, visible: !!s['visible'] };
  });
  constructor() {
    refreshEvery(this.page, 2500);
  }
  protected async act(s: Payload, op: string): Promise<void> {
    if (op === 'close' && !this.ui.confirm('Fermer cette lecture ? Les annonces déjà lues sont gardées.')) return;
    await this.api.post('/api/browser/sessions/' + encodeURIComponent(s['id']) + '/' + op, { confirm: true });
    await this.page.reload();
  }
  protected readonly closeAll = async (): Promise<void> => {
    if (!this.ui.confirm('Fermer toutes les lectures en cours ?')) return;
    await Promise.all(
      this.open().map((s) =>
        this.api.post('/api/browser/sessions/' + encodeURIComponent(s['id']) + '/close', { confirm: true }),
      ),
    );
    await this.page.reload();
  };
  protected readonly save = async (): Promise<void> => {
    this.page.set(await this.form.save((f) => this.api.patch('/api/browser', f)));
    this.ui.toast('Navigateur enregistré.');
  };
}
