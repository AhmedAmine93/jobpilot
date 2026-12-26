import { Component, input } from '@angular/core';
import { Payload } from '../../core/models';

/** Avis de l'agent sur une offre, avec son explication. */
@Component({
  selector: 'jp-prediction',
  template: `
    @let p = prediction();
    <div class="stack">
      <strong>Priorité {{ p['score'] }} / 100 · Confiance données {{ p['confidence'] }} %</strong>
      <p class="small">
        {{ decisions[p['decision']] ?? 'Décision inconnue' }} ·
        {{ p['method'] === 'experimental-logistic' ? 'Modèle expérimental' : 'Règles locales' }} ·
        {{ p['modelSamples'] }} résultats d’apprentissage
      </p>
      <p class="small">
        {{
          p['sourceStability'] === null
            ? 'Disponibilité source non confirmée'
            : 'Disponibilité source : ' + p['sourceStability'] + ' / 100'
        }}
      </p>
      <details>
        <summary>Explication du score</summary>
        @if (p['reasons']?.length) {
          <h4>Motifs de décision</h4>
          <ul>
            @for (r of p['reasons']; track $index) {
              <li>{{ r }}</li>
            }
          </ul>
        }
        @if (p['thresholds']; as t) {
          <p class="small">
            Seuils : préparation {{ t.prepare }} / revue {{ t.review }} / confiance {{ t.confidence }}
          </p>
        }
        @if (p['requiresApproval']) {
          <p class="notice">Validation humaine requise avant tout envoi.</p>
        }
        <ul>
          @for (s of p['signals']; track s.source) {
            <li>{{ s.source }} : {{ s.value === null ? 'inconnu' : round(s.value * 100) + ' / 100' }}</li>
          }
        </ul>
        <p class="small">{{ p['notice'] }}</p>
      </details>
    </div>
  `,
})
export class Prediction {
  readonly prediction = input.required<Payload>();
  protected readonly round = Math.round;
  protected readonly decisions: Record<string, string> = {
    prepare: 'Agent : préparer',
    review: 'Agent : vérifier',
    skip: 'Agent : ne pas prioriser',
  };
}
