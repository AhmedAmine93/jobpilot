import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { CODES } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-workers',
  imports: [KIT],
  template: `
    <div jpHead="Workers privés" desc="Calculs de compatibilité sur plusieurs PC autorisés.">
      <button class="btn" [jpAct]="page.reload">Actualiser</button>
    </div>
    @if (page.value(); as s) {
      <div jpNotice>
        Tâches déterministes uniquement : le worker reçoit des catégories de compétences, jamais de CV brut, de mails,
        de jetons OAuth ou de droit d’envoi. Les compétences déclarées avec un niveau positif sont incluses si reconnues
        par le dictionnaire, sans les confondre avec un CV vérifié. La sortie est vérifiée sur l’hôte.
      </div>
      <section jpPanel="Associer un worker">
        <p>Origine HTTPS : {{ s['origin'] || 'Canal mobile désactivé' }}</p>
        <label class="field">Nom du PC<input [(ngModel)]="label" /></label>
        <button class="btn primary" [jpAct]="enroll">Créer un jeton de 24 h</button>
        @if (token()) {
          <div class="notice">
            <div>
              <p>Copie ce jeton une seule fois dans la session du worker (JOBPILOT_WORKER_TOKEN) ; ne le publie pas.</p>
              <pre class="wrap">{{ token() }}</pre>
              <button class="btn" type="button" (click)="token.set('')">Masquer</button>
            </div>
          </div>
        }
        @for (w of s['workers']; track w.id) {
          <div [jpRow]="w.label" [detail]="w.revoked ? 'Révoqué' : w.online ? 'Joignable récemment' : 'Hors ligne'">
            @if (!w.revoked) {
              <button class="btn small-btn" [jpAct]="() => revoke(w.id)">Révoquer</button>
            }
          </div>
        }
      </section>
      <section jpPanel="File distribuée">
        <label class="field">Offre<select [jpSelect]="jobs()" blank="Choisir" [(value)]="job"></select></label>
        <button class="btn primary" [jpAct]="enqueue">Déléguer la comparaison de compétences</button>
        @for (t of s['tasks']; track t.id) {
          <div
            [jpRow]="t.id"
            [detail]="
              t.state +
              ' · tentative ' +
              t.attempt +
              (t.result ? ' · couverture ' + (t.result.coverage ?? 'inconnue') + ' %' : '') +
              (t.current === false ? ' · résultat ou tâche obsolète' : '')
            "
          >
            @if (t.state === 'queued' || t.state === 'leased') {
              <button class="btn small-btn" [jpAct]="() => cancel(t.id)">Annuler</button>
            }
          </div>
        }
      </section>
      <section jpPanel="Journal de corrélation">
        @for (e of s['events']; track $index) {
          <p>{{ e.at | moment }} · {{ codes[e.kind] ?? e.kind }} · {{ e.task_id || e.worker_id || '' }}</p>
        } @empty {
          <p class="hint">Aucun événement.</p>
        }
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Workers {
  protected readonly codes = CODES;
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly page = live(() => this.api.get('/api/workers'));
  protected readonly token = signal('');
  protected readonly label = signal('');
  protected readonly job = signal('');
  protected readonly jobs = computed(() => this.store.jobs().map((j) => [j.id, j.title + ' · ' + j.company] as const));

  protected readonly enroll = async (): Promise<void> => {
    if (!this.ui.confirm('Créer un jeton worker privé de 24 h ?')) return;
    const r = await this.api.post('/api/workers/enroll', {
      confirm: true,
      profileId: this.store.profile().id,
      label: this.label(),
    });
    this.token.set(r['token']);
    await this.page.reload();
  };
  protected async revoke(id: string): Promise<void> {
    if (!this.ui.confirm('Révoquer le worker et reprendre les tâches non terminées ?')) return;
    await this.api.post('/api/workers/revoke', { id, confirm: true });
    await this.page.reload();
  }
  protected readonly enqueue = async (): Promise<void> => {
    if (!this.job()) throw new Error('Choisis une offre.');
    if (!this.ui.confirm('Déléguer uniquement les catégories de compétences au worker autorisé ?')) return;
    const p = this.store.profile();
    await this.api.post('/api/workers/tasks', {
      jobId: this.job(),
      profileId: p.id,
      expectedVersion: p.version,
      confirm: true,
    });
    await this.page.reload();
  };
  protected async cancel(id: string): Promise<void> {
    if (!this.ui.confirm('Annuler cette tâche distribuée ?')) return;
    await this.api.post('/api/workers/cancel', { id, confirm: true });
    await this.page.reload();
  }
}
