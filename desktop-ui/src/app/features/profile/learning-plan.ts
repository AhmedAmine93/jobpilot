import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { CATEGORIES } from '../../../../../public/core.mjs';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const money = (n: number): string => Number(n).toLocaleString('fr-FR') + ' €';

@Component({
  selector: 'jp-plan-steps',
  imports: [KIT],
  template: `
    @let v = plan();
    <div class="stack">
      <div class="status-row">
        <strong>{{ money(v['totals'].budgetEur) }} / {{ money(v['constraints'].budgetEur) }}</strong>
        <span>{{ v['totals'].hours }} h / {{ v['constraints'].hoursPerWeek * v['constraints'].weeks }} h</span>
      </div>
      <p class="hint">
        {{ v['offersAnalyzed'] }} annonce(s) analysée(s) · {{ v['steps'].length }} étape(s) retenue(s) ·
        {{ v['totals'].verificationCount }} à vérifier
      </p>
      @for (s of v['steps']; track s.id) {
        <div class="task-card">
          <div>
            <strong>{{ s.step }}. {{ s.name }}</strong>
            <p>
              {{ s.kind }} · {{ money(s.price.amount) }} · {{ s.duration.hours }} h · semaine(s) {{ s.startWeek }}–{{
                s.endWeek
              }}
            </p>
            <p class="small">{{ s.reasons.join(' ') }}</p>
            @if (progressOf(s.id); as t) {
              <div [jpMeter]="t['progress']"></div>
              <span class="small">{{ t['status'] }} · {{ t['progress'] }} %</span>
            }
          </div>
          <button class="btn small-btn" type="button" (click)="follow()(s.id)">Suivre</button>
        </div>
      } @empty {
        <div
          jpEmpty="Aucune étape chiffrée"
          desc="Vérifie les coûts, durées et conditions ci-dessous ou adapte ton objectif."
        ></div>
      }
      @if (v['verification'].length) {
        <details>
          <summary>À vérifier ({{ v['totals'].verificationCount }})</summary>
          @for (s of v['verification']; track s.id) {
            <div [jpRow]="s.name" [detail]="s.blockers.join(' · ')">
              <button class="btn small-btn" type="button" (click)="follow()(s.id)">Renseigner</button>
            </div>
          }
        </details>
      }
      @if (v['deferred'].length) {
        <details>
          <summary>Non retenus ({{ v['totals'].deferredCount }})</summary>
          @for (s of v['deferred']; track $index) {
            <div [jpRow]="s.name" [detail]="s.reason"></div>
          }
        </details>
      }
    </div>
  `,
})
export class PlanSteps {
  readonly plan = input.required<Payload>();
  readonly progress = input<Payload[]>([]);
  readonly follow = input.required<(id: string) => void>();
  protected readonly money = money;
  protected progressOf(id: string): Payload | undefined {
    return this.progress().find((p) => p['id'] === id);
  }
}

@Component({
  selector: 'jp-plan-revision',
  imports: [KIT],
  template: `
    <div
      [jpDialogHead]="'Plan · révision ' + revision()['revision']"
      [desc]="revision()['createdAt'].slice(0, 10)"
    ></div>
    <div class="dialog-body stack">
      <p>{{ revision()['plan'].totals.budgetEur }} € · {{ revision()['plan'].totals.hours }} h</p>
      @for (s of revision()['plan'].steps; track s.id) {
        <div [jpRow]="s.name" [detail]="s.duration.hours + ' h'"></div>
      }
    </div>
  `,
})
export class PlanRevision {
  readonly revision = input.required<Payload>();
}

@Component({
  selector: 'jp-learning-plan',
  host: { class: 'part' },
  imports: [KIT, PlanSteps],
  template: `
    <section jpPanel="Mon plan de formation">
      <p class="hint">
        Calcul local sans appel IA. Seuls les programmes avec coût total, durée et conditions vérifiées entrent dans le
        budget.
      </p>
      <div class="split">
        <label class="field"
          >Budget total (€)<input type="number" min="0" max="50000" step="0.01" [(ngModel)]="form().budgetEur"
        /></label>
        <label class="field"
          >Heures par semaine<input type="number" min="1" max="60" step="0.5" [(ngModel)]="form().hoursPerWeek"
        /></label>
        <label class="field"
          >Nombre de semaines<input type="number" min="1" max="52" [(ngModel)]="form().weeks"
        /></label>
        <label class="field"
          >Famille des offres<select
            [jpSelect]="categories"
            blank="Toutes les familles"
            [(value)]="form().family"
          ></select
        ></label>
      </div>
      <label class="field"
        >Objectifs de compétences (facultatif)<input
          maxlength="180"
          placeholder="SQL, gestion de paie, RGPD"
          [(ngModel)]="form().focus"
      /></label>
      <button class="btn primary" [jpAct]="compute">Calculer le plan</button>
      @if (preview(); as p) {
        <div class="subsection">
          <h3>Aperçu à confirmer</h3>
          <jp-plan-steps [plan]="p" [follow]="follow()" />
          <button class="btn primary" [jpAct]="save">Enregistrer ce plan</button>
        </div>
      }
      @if (page.value(); as r) {
        @if (r['plan']) {
          <div class="subsection">
            <h3>Plan enregistré · révision {{ r['revision'] }}</h3>
            @if (r['stale']) {
              <div jpNotice="warn">{{ r['staleReasons'].join(' ') }} Recalcule le plan.</div>
            }
            <jp-plan-steps [plan]="r['plan']" [progress]="r['progress'] ?? []" [follow]="follow()" />
            @if (r['history']?.length) {
              <details>
                <summary>Historique des versions</summary>
                @for (h of r['history']; track h.revision) {
                  <div [jpRow]="'Révision ' + h.revision" [detail]="h.created_at?.slice(0, 10) ?? ''">
                    <button class="btn small-btn" [jpAct]="() => consult(h.revision)">Consulter</button>
                  </div>
                }
              </details>
            }
          </div>
        }
      }
    </section>
  `,
})
export class LearningPlan {
  readonly profileId = input.required<string>();
  readonly profileVersion = input.required<number>();
  readonly family = input('');
  readonly follow = input.required<(id: string) => void>();
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly categories = CATEGORIES;
  protected readonly page = live(() =>
    Promise.resolve().then(() => this.api.get('/api/learning', { profileId: this.profileId() })),
  );
  protected readonly preview = signal<Payload | null>(null);
  private readonly initial = computed(
    () =>
      this.page.value()?.['plan']?.constraints ?? {
        budgetEur: 200,
        hoursPerWeek: 5,
        weeks: 8,
        family: this.family(),
        focus: '',
      },
  );
  protected readonly form = linkedSignal(() => ({ ...this.initial() }) as Payload & { family: string });

  private body(): Payload {
    const f = this.form();
    return {
      profileId: this.profileId(),
      expectedProfileVersion: this.profileVersion(),
      budgetEur: Number(f['budgetEur']),
      hoursPerWeek: Number(f['hoursPerWeek']),
      weeks: Number(f['weeks']),
      family: f['family'] || '',
      focus: (f['focus'] || '').trim(),
    };
  }
  protected readonly compute = async (): Promise<void> => {
    this.preview.set(await this.api.post('/api/learning/preview', this.body()));
  };
  protected readonly save = async (): Promise<void> => {
    const p = this.preview()!;
    const body = this.body();
    const same = ['budgetEur', 'hoursPerWeek', 'weeks', 'family', 'focus'].every(
      (k) => body[k] === p['constraints'][k],
    );
    if (!same) throw new Error('Contraintes modifiées : recalcule le plan.');
    if (!this.ui.confirm('Conserver ce plan local ? Aucun achat ni inscription ne sera effectué.')) return;
    await this.api.post('/api/learning', {
      ...body,
      expectedRevision: p['planRevision'],
      digest: p['digest'],
      confirm: true,
    });
    this.preview.set(null);
    await this.page.reload();
    this.ui.toast('Plan enregistré.');
  };
  protected async consult(revision: number): Promise<void> {
    this.ui.open(PlanRevision, {
      revision: await this.api.get('/api/learning/history', { profileId: this.profileId(), revision }),
    });
  }
}
