import { Component, inject, input } from '@angular/core';
import { Api } from '../../core/api';
import { Job, Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

export const TRACE: Record<string, string> = { matched: 'Compatible', unknown: 'Non renseigné' };

/** Critères appliqués et sources d'une annonce. */
@Component({
  selector: 'jp-offer-origin',
  imports: [KIT],
  template: `
    @if (offer()['sources']?.length) {
      <details>
        <summary>Sources et liens ({{ offer()['sources'].length }})</summary>
        <ul>
          @for (s of offer()['sources']; track $index) {
            <li>
              @if ((s.url | safe) !== '#') {
                <a [href]="s.url | safe" target="_blank" rel="noopener noreferrer">{{ s.source }}</a>
              } @else {
                {{ s.source }}
              }
            </li>
          }
        </ul>
      </details>
    }
    @if (offer()['selectionTrace']?.length) {
      <details>
        <summary>Critères de sélection</summary>
        <ul>
          @for (t of offer()['selectionTrace']; track $index) {
            <li>
              {{ t.label }} : {{ trace[t.status] ?? 'Non compatible' }} · {{ t.expected }}
              @if (t.found !== null && t.found !== undefined) {
                · Valeur : {{ t.found }}
              }
            </li>
          }
        </ul>
      </details>
    }
  `,
})
export class OfferOrigin {
  readonly offer = input.required<Payload>();
  protected readonly trace = TRACE;
}

/** Vérifie 1 à 5 annonces auprès des API configurées. */
export async function checkAvailability(api: Api, ids: string[]): Promise<Payload[]> {
  if (!ids.length || ids.length > 5) throw new Error('Sélectionne de 1 à 5 annonces.');
  return (await api.post('/api/jobs/availability/check', { ids, confirm: true }))['results'];
}

@Component({
  selector: 'jp-offer-health',
  imports: [KIT],
  template: `
    <div class="subsection stack">
      <div class="status-row">
        <h3>Disponibilité de l’annonce</h3>
        <span class="pill" [class]="tone()">{{ job().availability || 'À revérifier' }}</span>
      </div>
      @if (job()['lastSeenAt']) {
        <p class="small">Dernière observation : {{ job()['lastSeenAt'] | moment }}</p>
      }
      @if (job()['health']; as h) {
        <p class="small">Vérification par identifiant : {{ h.checkedAt | moment }} · {{ h.availability }}</p>
        <ul>
          @for (c of h.checks; track $index) {
            <li>
              <strong>{{ c.source }}</strong> — {{ c.reason }}
              @if (c.deadline) {
                ({{ c.deadline | moment }})
              }
            </li>
          }
        </ul>
        @if (h.history?.length) {
          <details>
            <summary>Historique des vérifications</summary>
            <ul>
              @for (x of h.history.toReversed(); track $index) {
                <li>{{ x.checkedAt | moment }} · {{ x.availability }}</li>
              }
            </ul>
          </details>
        }
      }
      <p class="hint">
        Les API de France Travail et des tableaux Greenhouse/Lever configurés sont interrogées par identifiant. Un
        retrait reste présumé ; une erreur ou une source non couverte ne suffit pas. Le suivi de candidature ne change
        pas.
      </p>
      <button class="btn" [jpAct]="check">Vérifier la disponibilité</button>
    </div>
  `,
})
export class OfferHealth {
  readonly job = input.required<Job>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);

  protected tone(): string {
    const state = this.job().availability ?? '';
    return ['Retirée présumée', 'Date limite dépassée'].includes(state)
      ? 'amber'
      : state === 'Consultable'
        ? 'green'
        : '';
  }
  protected readonly check = async (): Promise<void> => {
    if (
      !this.ui.confirm(
        'Vérifier cette référence via les API configurées ? Enregistre d’abord toute modification non sauvegardée.',
      )
    )
      return;
    const [result] = await checkAvailability(this.api, [this.job().id]);
    await this.store.refresh();
    this.ui.toast(result?.['availability'] || result?.['reason'] || 'Vérification terminée.');
  };
}
