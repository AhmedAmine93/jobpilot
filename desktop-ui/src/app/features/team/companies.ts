import { Component, computed, input } from '@angular/core';
import { Payload } from '../../core/models';
import { KIT } from '../../shared/kit';

/** Entreprises qui recrutent d'après ce que JobPilot a déjà lu. Une proposition se copie ; rien ne part d'ici. */
@Component({
  selector: 'jp-companies',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    <section jpPanel="Entreprises qui recrutent">
      <p class="muted">
        D’après les offres, les publications et les cabinets déjà lus. Une candidature spontanée se prépare depuis un
        canal professionnel que tu as vérifié.
      </p>
      @for (c of rows(); track c['company']) {
        <div class="task-card stack">
          <div class="status-row">
            <strong>{{ c['company'] }}</strong>
            @if (c['opposed']) {
              <span class="pill rose">Opposition</span>
            } @else if (c['applied']) {
              <span class="pill green">Déjà candidat</span>
            }
          </div>
          <p class="small">
            {{ c['offers'] }} offre(s) · {{ c['publications'] }} publication(s) · {{ c['contacts'] }} contact(s)
            @if (c['lastSeen']) {
              · vu {{ c['lastSeen'] | day }}
            }
          </p>
          <p class="hint">Sources : {{ c['sources'].join(', ') || 'non précisées' }}</p>
          @if (c['suggestion']; as s) {
            <p>{{ s.reason }}</p>
            <div class="actions">
              @if (s.url) {
                <a class="btn small-btn" target="_blank" rel="noopener noreferrer" [href]="s.url | safe"
                  >Voir l’annonce</a
                >
              }
              <button class="btn small-btn" type="button" (click)="use()(c)">Ajouter un canal vérifié</button>
            </div>
          }
        </div>
      } @empty {
        <p class="hint">Aucune entreprise pour l’instant : lance le Hunter ou ajoute une source.</p>
      }
    </section>
  `,
})
export class Companies {
  readonly data = input.required<Payload>();
  readonly use = input.required<(company: Payload) => void>();
  protected readonly rows = computed(() => ((this.data()['companies'] ?? []) as Payload[]).slice(0, 30));
}
