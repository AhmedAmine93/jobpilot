import { Component, inject, input } from '@angular/core';
import { Dialogs } from '../../core/dialogs';
import { Job } from '../../core/models';
import { Store } from '../../core/store';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-offer-table',
  imports: [KIT],
  template: `
    @if (offers().length) {
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th></th>
              <th>Poste et entreprise</th>
              @if (!compact()) {
                <th>Famille</th>
              }
              <th>Lieu</th>
              <th>Exp.</th>
              <th>Compatibilité</th>
              <th>Statut</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (job of offers(); track job.id) {
              <tr>
                <td>
                  <button
                    class="favorite"
                    [class.on]="job.favorite"
                    title="Favori"
                    [attr.aria-pressed]="!!job.favorite"
                    [jpAct]="() => store.updateJob(job.id, { favorite: !job.favorite })"
                  >
                    {{ job.favorite ? '★' : '☆' }}
                  </button>
                </td>
                <td>
                  <button class="job-title" [jpAct]="() => dialogs.job(job.id)">{{ job.title }}</button>
                  <span class="job-company">{{ job.company }} · {{ job['contract'] || 'Contrat à vérifier' }}</span>
                  @if (job['source'] === 'Adzuna') {
                    <a class="source-credit" href="https://www.adzuna.fr/" target="_blank" rel="noopener noreferrer"
                      >Adzuna</a
                    >
                  }
                </td>
                @if (!compact()) {
                  <td>
                    <span class="pill">{{ job.category }}</span>
                  </td>
                }
                <td>{{ job.location }}</td>
                <td>{{ job['experience'] }}</td>
                <td><span [jpScore]="job.index"></span></td>
                <td>
                  <span [jpStatus]="job.status"></span>
                  @if (job.availability) {
                    <span class="job-company">{{ job.availability }}</span>
                  }
                </td>
                <td><button class="btn small-btn" [jpAct]="() => dialogs.job(job.id)">Détails</button></td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    } @else {
      <div jpEmpty="Aucune offre correspondante" desc="Essaie d’autres filtres ou ajoute une nouvelle offre."></div>
    }
  `,
})
export class OfferTable {
  readonly offers = input.required<Job[]>();
  readonly compact = input(false);
  protected readonly store = inject(Store);
  protected readonly dialogs = inject(Dialogs);
}
