import { Component, computed, inject } from '@angular/core';
import { Dialogs } from '../../core/dialogs';
import { Store } from '../../core/store';
import { KIT, today } from '../../shared/kit';

@Component({
  selector: 'jp-tasks',
  imports: [KIT],
  template: `
    <div
      jpHead="Relances & entretiens"
      desc="Planifie tes prochains échanges et ne laisse aucune candidature sans suivi."
    >
      <button class="btn" jpNav="jobs">Voir les offres</button>
    </div>
    <section jpPanel="Échéances">
      @for (j of due(); track j.id) {
        <div class="task-card">
          <div>
            <strong>{{ j.company }} — {{ j.title }}</strong>
            <div class="small">
              {{ j.nextAction ? 'Relance : ' + (j.nextAction | day) : ''
              }}{{ j.interview ? ' · Entretien : ' + (j.interview | day) : '' }}
            </div>
          </div>
          <div class="actions">
            @if (j.nextAction && j.nextAction <= now) {
              <span class="pill amber">À traiter</span>
            }
            <button class="btn small-btn" [jpAct]="() => dialogs.job(j.id)">Préparer</button>
          </div>
        </div>
      } @empty {
        <div
          jpEmpty="Aucune échéance pour le moment"
          desc="Définis une date de relance ou d’entretien dans la fiche d’une offre."
        >
          <button class="btn primary" jpNav="jobs">Choisir une offre</button>
        </div>
      }
    </section>
  `,
})
export class Tasks {
  private readonly store = inject(Store);
  protected readonly dialogs = inject(Dialogs);
  protected readonly now = today();
  protected readonly due = computed(() =>
    this.store
      .jobs()
      .filter((j) => (j.nextAction || j.interview) && !['Refus', 'Archivée', 'Offre reçue'].includes(j.status))
      .sort((a, b) => (a.nextAction || a.interview)!.localeCompare((b.nextAction || b.interview)!)),
  );
}
