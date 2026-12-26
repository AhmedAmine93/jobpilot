import { Component, computed, inject } from '@angular/core';
import { STATUSES } from '../../../../../public/core.mjs';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { live } from '../../core/live';
import { DossierSummary } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';
import { DOSSIER_STATES } from './dossier-dialog';
import { Prediction } from './prediction';

const COLUMNS = ['À préparer', 'Candidature envoyée', 'Réponse reçue', 'Entretien', 'Offre reçue', 'Refus'];

@Component({
  selector: 'jp-plan-dialog',
  imports: [KIT, Prediction],
  template: `
    <div jpDialogHead="Planificateur local" [desc]="store.profile().label"></div>
    <div class="dialog-body stack">
      <div jpNotice>
        Sélection par expérience, salaire, contrat, télétravail et ancienneté selon le profil ; indice CV indicatif. Les
        offres déjà suivies comme envoyées et celles avec un dossier sont exclues. Aucune candidature n’est envoyée.
      </div>
      @if (plan.value(); as p) {
        @for (j of p['suggestions']; track j.jobId) {
          <div class="task-card">
            <div>
              <strong>{{ j.title }}</strong>
              <p class="small">
                {{ j.company }} · {{ j.index }} / 100 · {{ j.matched }} compétences reconnues · {{ j.gaps }} écarts ·
                Couverture profil {{ j.profileCoverage }} % (déclarations incluses) · env.
                {{ j.estimatedMinutes ?? '—' }} min de préparation
                @if (j.criteria?.unknown?.length) {
                  · À vérifier : {{ j.criteria.unknown.join(', ') }}
                }
              </p>
              @if (j.prediction) {
                <jp-prediction [prediction]="j.prediction" />
              }
            </div>
            @if (j.prediction?.decision !== 'skip') {
              <button class="btn primary small-btn" [jpAct]="() => dialogs.startDossier(j.jobId)">
                {{ j.prediction?.decision === 'review' ? 'Vérifier' : 'Préparer' }}
              </button>
            }
          </div>
        } @empty {
          <div
            jpEmpty="Pas de dossier supplémentaire à préparer"
            desc="Ajoute d’autres offres ou vérifie celles déjà suivies."
          ></div>
        }
      } @else {
        <jp-wait [source]="plan" />
      }
    </div>
  `,
})
export class PlanDialog {
  private readonly api = inject(Api);
  protected readonly store = inject(Store);
  protected readonly dialogs = inject(Dialogs);
  protected readonly plan = live(() => this.api.get('/api/applications/plan', { profileId: this.store.profile().id }));
}

@Component({
  selector: 'jp-pipeline',
  imports: [KIT],
  template: `
    <div jpHead="Candidatures" desc="Fais progresser chaque candidature jusqu’à la décision finale.">
      <button class="btn primary" jpNav="jobs">Choisir une offre</button>
    </div>
    <div jpNotice>
      Les offres ajoutées ou importées restent à étudier. Une candidature ne passe à « envoyée » qu’après ta
      confirmation ou l’acceptation d’un envoi Outlook.
    </div>
    <section jpPanel="Dossiers de candidature">
      <button controls class="btn primary" type="button" (click)="ui.open(plan)">Planifier des candidatures</button>
      @for (d of dossiers(); track d.id) {
        <div [jpRow]="d.title" [detail]="d.company + ' · ' + d['profileLabel'] + ' · Révision ' + d.revision">
          <div class="actions">
            <span class="pill" [class]="state(d)[1]">{{ state(d)[0] }}</span>
            <button class="btn small-btn" [jpAct]="() => dialogs.dossier(d.id)">Ouvrir</button>
          </div>
        </div>
      } @empty {
        <div jpEmpty="Aucun dossier généré" desc="L’agent peut préparer un dossier à partir du CV et de l’offre."></div>
      }
    </section>
    <div class="kanban">
      @for (column of columns(); track column.status) {
        <section class="kanban-col">
          <div class="kanban-head">
            {{ column.status }}<span class="pill">{{ column.jobs.length }}</span>
          </div>
          @for (j of column.jobs; track j.id) {
            <article class="kanban-card">
              <button class="job-title" [jpAct]="() => dialogs.job(j.id)">{{ j.title }}</button>
              <span class="job-company">{{ j.company }}</span>
              <p class="hint">
                {{ j.appliedAt ? 'Envoyée le ' + (j.appliedAt | day) : ''
                }}{{ j.nextAction ? ' · Relance ' + (j.nextAction | day) : '' }}
              </p>
              <select
                class="kanban-status"
                aria-label="Changer le statut"
                [jpSelect]="statuses"
                [value]="j.status"
                (valueChange)="move(j.id, $event)"
              ></select>
            </article>
          } @empty {
            <small>Aucune candidature à cette étape</small>
          }
        </section>
      }
    </div>
    <section jpPanel="Historique récent">
      @for (e of store.data().events.slice(0, 18); track $index) {
        <div [jpRow]="store.job(e['job_id'])?.company ?? 'Offre'" [detail]="e['detail']">
          <small>{{ e['created'] | day }}</small>
        </div>
      } @empty {
        <div
          jpEmpty="Aucune activité enregistrée"
          desc="Prépare une offre ou mets à jour un statut pour commencer."
        ></div>
      }
    </section>
  `,
})
export class Pipeline {
  protected readonly store = inject(Store);
  protected readonly dialogs = inject(Dialogs);
  protected readonly ui = inject(Ui);
  protected readonly plan = PlanDialog;
  protected readonly statuses = STATUSES;
  protected readonly dossiers = computed(() => this.store.data().applications.slice(0, 30));
  protected readonly columns = computed(() =>
    COLUMNS.map((status) => ({ status, jobs: this.store.jobs().filter((j) => j.status === status) })),
  );
  protected readonly state = (d: DossierSummary) => DOSSIER_STATES[d.state] ?? [d.state, ''];

  protected async move(id: string, status: string): Promise<void> {
    try {
      await this.store.updateJob(id, { status });
      this.ui.toast('Statut mis à jour.');
    } catch (error) {
      await this.store.refresh();
      this.ui.fail(error);
    }
  }
}
