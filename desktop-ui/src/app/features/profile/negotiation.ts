import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Api } from '../../core/api';
import { Drafts } from '../../core/drafts';
import { editable } from '../../core/editable';
import { live } from '../../core/live';
import { Job, Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const PERIODS = [
  ['', 'Non précisée'],
  ['annual', 'Fixe annuel brut'],
  ['monthly', 'Fixe mensuel brut'],
  ['hourly', 'Taux horaire brut'],
  ['day', 'TJM HT freelance'],
] as const;
const NUMBERS = [
  ['amount', 'Montant (€)'],
  ['paidMonths', 'Mois payés par an (mensuel)'],
  ['annualPaidHours', 'Heures rémunérées par an (horaire)'],
  ['billableDays', 'Jours facturables estimés par an (TJM)'],
  ['guaranteedBonus', 'Primes annuelles garanties (€)'],
  ['variableTarget', 'Variable annuel cible (€)'],
  ['hoursWeek', 'Heures par semaine'],
  ['remoteDays', 'Jours de télétravail / semaine'],
  ['commuteMinutes', 'Trajet aller (minutes)'],
] as const;
const TEXTS = [
  'title',
  'company',
  'location',
  'contract',
  'source',
  'receivedDate',
  'deadline',
  'period',
  'weekend',
  'benefits',
  'notes',
  'status',
];
const PREFERENCES = [
  ['salaryMin', 'Fixe annuel brut minimum (€)'],
  ['dayMin', 'TJM HT minimum (€)'],
  ['maxHours', 'Heures hebdomadaires maximum'],
  ['minRemote', 'Jours de télétravail minimum'],
  ['maxCommute', 'Trajet aller maximum (min)'],
] as const;
const WEIGHTS = [...PREFERENCES.map((p) => p[0]), 'contract', 'noWeekends'];
const CONTRACTS = ['CDI', 'CDD', 'Intérim', 'Alternance', 'Stage', 'Freelance', 'Autre'];
const RATINGS = ['1', '2', '3', '4', '5'];

const shown = (v: string | number | boolean | null | undefined): string =>
  v === null || v === undefined || v === ''
    ? 'Non renseigné'
    : typeof v === 'boolean'
      ? v
        ? 'Oui'
        : 'Non'
      : String(v);
const euro = (v: number | null | undefined): string =>
  v === null || v === undefined
    ? 'Non renseigné'
    : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(v);
const score = (c: Payload): string =>
  c['minScore'] === null
    ? 'Aucun critère applicable'
    : c['exactScore'] !== null
      ? c['exactScore'] + ' %'
      : c['minScore'] + '–' + c['maxScore'] + ' %';

@Component({
  selector: 'jp-proposal',
  template: `
    <div class="details">
      @for (row of rows(); track row[0]) {
        <div class="detail">
          <small>{{ row[0] }}</small><strong class="wrap">{{ row[1] }}</strong>
        </div>
      }
    </div>
  `,
})
export class Proposal {
  readonly offer = input.required<Payload>();
  protected readonly rows = computed((): [string, string][] => {
    const t = this.offer()['terms'];
    const c = this.offer()['comparison']?.compensation;
    const period = PERIODS.find((p) => p[0] === t.period)?.[1];
    const computedPay: [string, string][] = !c
      ? []
      : c.regime === 'freelance'
        ? [
            ['TJM HT', euro(c.dayRate)],
            ['CA annuel HT estimé (pas un salaire)', euro(c.turnover)],
          ]
        : [
            ['Fixe annuel brut', euro(c.fixedAnnual)],
            ['Total annuel garanti brut', euro(c.guaranteedAnnual)],
          ];
    const rows: [string, string | number | null][] = [
      ['Poste', t.title],
      ['Entreprise', t.company],
      ['Lieu', t.location],
      ['Source', t.source],
      ['Contrat', t.contract],
      ['Statut', t.status],
      ['Réception', t.receivedDate],
      ['Échéance', t.deadline],
      ...computedPay,
      ['Rémunération déclarée', t.amount === null || t.amount === undefined ? null : euro(t.amount) + ' · ' + period],
      ['Mois payés / an', t.paidMonths],
      ['Heures rémunérées / an', t.annualPaidHours],
      ['Jours facturables estimés', t.billableDays],
      ['Primes garanties', euro(t.guaranteedBonus)],
      ['Variable cible', euro(t.variableTarget)],
      ['Heures / semaine', t.hoursWeek],
      ['Télétravail', t.remoteDays],
      ['Trajet aller (min)', t.commuteMinutes],
      ['Travail le week-end', t.weekend],
      ['Avantages', t.benefits],
      ['Notes', t.notes],
    ];
    return rows.map(([label, value]) => [label, shown(value)]);
  });
}

@Component({
  selector: 'jp-comparison',
  imports: [KIT],
  template: `
    @let c = comparison();
    <strong>Compatibilité : {{ score(c) }}</strong>
    <p class="small">Couverture des critères pondérés : {{ c['coverage'] === null ? '—' : c['coverage'] + ' %' }}</p>
    @for (r of c['criteria']; track r.label) {
      <div class="status-row">
        <div>
          <strong>{{ r.label }}</strong>
          <p class="small">
            Souhait : {{ shown(r.wanted) }} · Proposition : {{ shown(r.actual) }} · Poids {{ r.weight }}
          </p>
        </div>
        <span class="pill" [class]="states[r.state][1]">{{ states[r.state][0] }}</span>
      </div>
    } @empty {
      <p class="hint">Aucun critère configuré pour ce régime.</p>
    }
  `,
})
export class Comparison {
  readonly comparison = input.required<Payload>();
  protected readonly score = score;
  protected readonly shown = shown;
  protected readonly states: Record<string, [string, string]> = {
    met: ['Respecté', 'green'],
    unmet: ['Non respecté', 'red'],
    unknown: ['Inconnu', 'amber'],
  };
}

@Component({
  selector: 'jp-proposal-revision',
  imports: [KIT, Proposal],
  template: `
    <div [jpDialogHead]="'Révision ' + offer()['revision']" [desc]="offer()['terms'].title"></div>
    <div class="dialog-body"><jp-proposal [offer]="offer()" /></div>
  `,
})
export class ProposalRevision {
  readonly offer = input.required<Payload>();
}

interface Editor {
  id?: string;
  revision?: number;
  jobId: string;
  terms: Payload;
}
const newEditor = (job?: Job): Editor => ({
  jobId: job?.id ?? '',
  terms: {
    ...Object.fromEntries([...TEXTS.map((k) => [k, '']), ...NUMBERS.map(([k]) => [k, null])]),
    title: job?.title ?? '',
    company: job?.company ?? '',
    location: job?.location ?? '',
    source: 'Non précisée',
    status: 'À étudier',
  },
});

@Component({
  selector: 'jp-negotiation',
  imports: [KIT, Proposal, Comparison],
  template: `
    @if (editor(); as e) {
      @let t = e.terms;
      <div
        [jpHead]="e.id ? 'Modifier la proposition' : 'Enregistrer une proposition'"
        desc="Conditions communiquées par le recruteur, pas celles supposées d’une annonce."
      >
        <button class="btn" [jpAct]="back">Annuler</button>
      </div>
      <div jpNotice>
        Laisse les conditions inconnues vides. Indique 0 uniquement lorsqu’une valeur nulle est confirmée. Pour un TJM,
        sélectionne Freelance. Renseigne seulement l’hypothèse d’annualisation correspondant à ton unité.
      </div>
      <section jpPanel="Conditions déclarées">
        @if (e.jobId) {
          <p class="hint">Liée à une annonce suivie, sans modifier son statut.</p>
        }
        <div class="split">
          <label class="field">Poste<input maxlength="300" [(ngModel)]="t['title']" /></label>
          <label class="field">Entreprise<input maxlength="200" [(ngModel)]="t['company']" /></label>
          <label class="field">Lieu<input [(ngModel)]="t['location']" /></label>
          <label class="field"
            >Contrat<select [jpSelect]="contracts" blank="Non précisé" [(value)]="t['contract']"></select
          ></label>
          <label class="field">Source<select [jpSelect]="sources" [(value)]="t['source']"></select></label>
          <label class="field">Statut<select [jpSelect]="statuses" [(value)]="t['status']"></select></label>
          <label class="field">Date de réception<input type="date" [(ngModel)]="t['receivedDate']" /></label>
          <label class="field">Date limite de réponse<input type="date" [(ngModel)]="t['deadline']" /></label>
          <label class="field"
            >Unité de rémunération<select [jpSelect]="periods" [(value)]="t['period']"></select
          ></label>
          @for (n of numbers; track n[0]) {
            <label class="field">{{ n[1] }}<input type="number" min="0" step="any" [(ngModel)]="t[n[0]]" /></label>
          }
          <label class="field"
            >Travail le week-end<select
              [jpSelect]="[
                ['oui', 'Oui'],
                ['non', 'Non'],
              ]"
              blank="Non renseigné"
              [(value)]="t['weekend']"
            ></select>
          </label>
        </div>
        <label class="field"
          >Avantages et conditions<textarea maxlength="2500" [(ngModel)]="t['benefits']"></textarea>
        </label>
        <label class="field">Notes<textarea maxlength="4000" [(ngModel)]="t['notes']"></textarea></label>
        <button class="btn primary" [jpAct]="save">Enregistrer localement</button>
      </section>
    } @else if (detail(); as o) {
      <div [jpHead]="o['terms'].title" [desc]="o['terms'].company + ' · Révision ' + o['revision']">
        <button class="btn" [jpAct]="back">Mes propositions</button>
        <button class="btn" [jpAct]="() => open(o!['id'])">Actualiser</button>
        <button class="btn" type="button" (click)="edit(o)">Modifier</button>
      </div>
      <div jpNotice>Conditions déclaratives. Aucun envoi, signature ou acceptation automatique.</div>
      @if (o['deadlinePassed']) {
        <div jpNotice="warn">Échéance déclarée dépassée.</div>
      }
      <section jpPanel="Conditions"><jp-proposal [offer]="o" /></section>
      <section jpPanel="Comparaison avec mes critères"><jp-comparison [comparison]="o['comparison']" /></section>
      <section jpPanel="Négociation">
        @if (o['terms'].status === 'Archivée') {
          <p class="hint">Proposition archivée.</p>
        } @else {
          <button class="btn primary" [jpAct]="prepare">Préparer un brouillon local</button>
        }
        @for (d of o['drafts'] ?? []; track $index) {
          <div class="stack">
            <strong>{{ d.subject }}</strong>
            <p class="small">
              Révision {{ d.offerRevision }} · {{ d.stale ? 'Brouillon obsolète, actualiser' : 'Brouillon non envoyé' }}
            </p>
            <textarea readonly rows="10" aria-label="Brouillon">{{ d.body }}</textarea>
            <p class="hint">{{ d.note }}</p>
          </div>
        }
      </section>
      <section jpPanel="Historique des conditions">
        @for (v of o['history'] ?? []; track v.revision) {
          <div class="status-row">
            <span>Révision {{ v.revision }}</span>
            <button class="btn small-btn" [jpAct]="() => history(o!['id'], v.revision)">Consulter</button>
          </div>
        }
      </section>
    } @else {
      <div
        jpHead="Propositions & négociation"
        desc="Compare les conditions réelles à tes propres priorités. Calcul local, sans appels IA."
      >
        <button class="btn primary" type="button" (click)="editor.set(fresh())">Nouvelle proposition</button>
      </div>
      @if (page.value(); as d) {
        <div jpNotice>
          Profil : {{ d['profileLabel'] }}. Ne compare pas un chiffre d’affaires HT freelance à un salaire brut. Les
          informations inconnues donnent une fourchette, pas une garantie.
        </div>
        <section jpPanel="Mes critères de décision">
          @for (p of preferenceFields; track p[0]) {
            <div class="split">
              <label class="field"
                >{{ p[1] }}<input type="number" min="0" step="any" [(ngModel)]="criteria().values[p[0]]"
              /></label>
              <label class="field"
                >Importance (1–5)<select [jpSelect]="ratings" [(value)]="criteria().weights[p[0]]"></select
              ></label>
            </div>
          }
          <div class="split">
            <label class="field"
              >Contrat souhaité<select
                [jpSelect]="contracts"
                blank="Non précisé"
                [(value)]="criteria().contract"
              ></select
            ></label>
            <label class="field"
              >Importance (1–5)<select [jpSelect]="ratings" [(value)]="criteria().weights['contract']"></select
            ></label>
          </div>
          <div class="split">
            <label class="check"><input type="checkbox" [(ngModel)]="criteria().noWeekends" /> Week-ends libres</label>
            <label class="field"
              >Importance (1–5)<select [jpSelect]="ratings" [(value)]="criteria().weights['noWeekends']"></select
            ></label>
          </div>
          <div class="split">
            <label class="field"
              >Cible fixe annuel brut (€)<input
                type="number"
                min="0"
                step="any"
                [(ngModel)]="criteria().values['targetSalary']"
            /></label>
            <label class="field"
              >Cible TJM HT (€)<input type="number" min="0" step="any" [(ngModel)]="criteria().values['targetDay']"
            /></label>
          </div>
          <p class="hint">
            Les cibles sont communicables dans un brouillon de discussion ; tes minima restent privés. Les seuils de
            recherche du profil ne sont pas repris automatiquement.
          </p>
          <jp-conflict [form]="criteria" />
          <button class="btn primary" [jpAct]="saveCriteria">Enregistrer mes critères</button>
        </section>
        <section jpPanel="Propositions reçues">
          @for (o of d['offers']; track o.id) {
            <div [jpRow]="o.terms.title + ' · ' + o.terms.company" [detail]="line(o)">
              <div class="actions">
                <button class="btn small-btn" [jpAct]="() => toggle(o.id)">
                  {{ selected().includes(o.id) ? 'Retirer de la comparaison' : 'Comparer' }}
                </button>
                <button class="btn small-btn primary" [jpAct]="() => open(o.id)">Ouvrir</button>
              </div>
            </div>
          } @empty {
            <div jpEmpty="Aucune proposition" desc="Enregistre une proposition réelle, même incomplète."></div>
          }
        </section>
        @if (compared().length) {
          <section jpPanel="Comparaison (jusqu’à 4, sans classement automatique)">
            @for (o of compared(); track o['id']) {
              <div class="candidate-row stack">
                <h3>{{ o['terms'].title }} · {{ o['terms'].company }}</h3>
                <jp-proposal [offer]="o" />
                <jp-comparison [comparison]="o['comparison']" />
              </div>
            }
          </section>
        }
      } @else {
        <jp-wait [source]="page" />
      }
    }
  `,
})
export class Negotiation {
  /** Offre choisie depuis sa fiche. */
  readonly offre = input('');
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly contracts = CONTRACTS;
  protected readonly periods = PERIODS;
  protected readonly numbers = NUMBERS;
  protected readonly preferenceFields = PREFERENCES;
  protected readonly ratings = RATINGS;
  protected readonly sources = ['Non précisée', 'Orale déclarée', 'Écrite déclarée'];
  protected readonly statuses = ['À étudier', 'En négociation', 'Archivée'];
  protected readonly fresh = newEditor;

  private readonly query = () => ({ profileId: this.store.profile().id });
  protected readonly page = live(() => this.api.get('/api/negotiation', this.query()));
  protected readonly editor = signal<Editor | null>(null);
  protected readonly detail = signal<Payload | null>(null);
  private readonly choice = signal<string[] | null>(null);
  protected readonly selected = computed(
    () =>
      this.choice() ??
      ((this.page.value()?.['offers'] ?? []) as Payload[])
        .filter((o) => o['terms'].status !== 'Archivée')
        .slice(0, 3)
        .map((o) => o['id'] as string),
  );
  protected readonly compared = computed((): Payload[] =>
    (this.page.value()?.['offers'] ?? []).filter((o: Payload) => this.selected().includes(o['id'])),
  );
  protected readonly criteria = editable(() => {
    const c = this.page.value()?.['preferences']?.criteria ?? {};
    return {
      values: Object.fromEntries(
        [...PREFERENCES.map((p) => p[0]), 'targetSalary', 'targetDay'].map((k) => [k, c[k] ?? null]),
      ),
      contract: (c.contract || '') as string,
      noWeekends: !!c.noWeekends,
      weights: Object.fromEntries(WEIGHTS.map((k) => [k, String(c.weights?.[k] || 1)])),
    };
  });

  constructor() {
    let before: string | undefined;
    effect(() => (before = JSON.stringify(this.editor()?.terms)));
    inject(Drafts).track(() => JSON.stringify(this.editor()?.terms) !== before);
    effect(() => {
      const job = this.store.job(this.offre());
      if (job) untracked(() => this.editor.set(newEditor(job)));
    });
  }
  protected line(o: Payload): string {
    const deadline = o['terms'].deadline ? ' · Échéance ' + o['terms'].deadline : '';
    return `${o['terms'].status} · ${o['terms'].source} · ${score(o['comparison'])}${deadline}${o['deadlinePassed'] ? ' (dépassée)' : ''}`;
  }
  private path(id: string): string {
    return '/api/negotiation/offers/' + encodeURIComponent(id);
  }
  protected readonly back = async (): Promise<void> => {
    this.editor.set(null);
    this.detail.set(null);
    await this.page.reload();
  };
  protected async open(id: string): Promise<void> {
    this.detail.set(await this.api.get(this.path(id), this.query()));
  }
  protected edit(o: Payload): void {
    this.editor.set({
      id: o['id'],
      revision: o['revision'],
      jobId: o['jobId'],
      terms: { ...newEditor().terms, ...o['terms'] },
    });
  }
  protected toggle(id: string): void {
    const now = this.selected();
    if (!now.includes(id) && now.length >= 4) throw new Error('Compare au maximum quatre propositions.');
    this.choice.set(now.includes(id) ? now.filter((x) => x !== id) : [...now, id]);
  }
  protected readonly saveCriteria = async (): Promise<void> => {
    const d = this.page.value()!;
    await this.criteria.save(({ values, weights, contract, noWeekends }) =>
      this.api.post('/api/negotiation/preferences', {
        profileId: d['profileId'],
        expectedProfileVersion: d['profileVersion'],
        expectedRevision: d['preferences'].revision,
        criteria: {
          ...values,
          contract,
          noWeekends,
          weights: Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, Number(v)])),
        },
      }),
    );
    await this.page.reload();
    this.ui.toast('Critères enregistrés.');
  };
  protected readonly save = async (): Promise<void> => {
    const e = this.editor()!;
    const d = this.page.value()!;
    const terms = Object.fromEntries([...TEXTS, ...NUMBERS.map((n) => n[0])].map((k) => [k, e.terms[k]]));
    const saved = e.id
      ? await this.api.patch(this.path(e.id) + '?profileId=' + encodeURIComponent(d['profileId']), {
          expectedRevision: e.revision,
          terms,
        })
      : await this.api.post('/api/negotiation/offers', {
          profileId: d['profileId'],
          expectedProfileVersion: d['profileVersion'],
          jobId: e.jobId,
          terms,
        });
    this.detail.set(saved);
    this.editor.set(null);
    await this.page.reload();
    this.ui.toast('Proposition enregistrée.');
  };
  protected readonly prepare = async (): Promise<void> => {
    const o = this.detail()!;
    if (!this.ui.confirm('Préparer un brouillon local à relire ? Aucun message ni acceptation ne sera envoyé.')) return;
    await this.api.post(this.path(o['id']) + '/draft?profileId=' + encodeURIComponent(o['profileId']), {
      expectedRevision: o['revision'],
      expectedProfileVersion: o['profileVersion'],
      expectedPreferencesRevision: o['preferencesRevision'],
      confirm: true,
    });
    await this.open(o['id']);
    this.ui.toast('Brouillon préparé, non envoyé.');
  };
  protected async history(id: string, revision: number): Promise<void> {
    this.ui.open(ProposalRevision, {
      offer: await this.api.get(this.path(id) + '/history', { ...this.query(), revision }),
    });
  }
}
