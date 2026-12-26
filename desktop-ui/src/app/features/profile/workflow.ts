import { Component, inject } from '@angular/core';
import { Store } from '../../core/store';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-workflow',
  imports: [KIT],
  template: `
    <div
      jpHead="Parcours de candidature"
      desc="Les étapes suivies par JobPilot, avec ta validation avant toute action externe."
    ></div>
    <section jpPanel="De l’offre à l’entretien">
      <div class="flow">
        @for (step of steps; track step[0]; let first = $first) {
          @if (!first) {
            <span class="flow-arrow">→</span>
          }
          <button class="flow-node" [jpNav]="step[2]">
            <strong>{{ step[0] }}</strong><small>{{ step[1] }}</small>
          </button>
        }
      </div>
    </section>
    <section jpPanel="Volumes actuels">
      <div jpRow="Offres en base" detail="Toutes sources">
        <strong class="score">{{ store.jobs().length }}</strong>
      </div>
      <div jpRow="Candidatures suivies" detail="Tous statuts">
        <strong class="score">{{ store.data().applications.length }}</strong>
      </div>
      <div jpRow="Versions de CV" detail="Brouillons et versions enregistrées">
        <strong class="score">{{ store.data().versions.length }}</strong>
      </div>
    </section>
  `,
})
export class Workflow {
  protected readonly store = inject(Store);
  protected readonly steps = [
    ['Offre trouvée', 'Scout et Guetteur', 'jobs'],
    ['Analyse', 'Analyste', 'jobs'],
    ['CV ciblé', 'Atelier CV', 'cv'],
    ['Validation', 'Toi', 'pipeline'],
    ['Candidature', 'Dossier validé', 'pipeline'],
    ['Suivi', 'Messagerie et agenda', 'mail'],
    ['Entretien', 'Coach entretien', 'interviews'],
  ] as const;
}
