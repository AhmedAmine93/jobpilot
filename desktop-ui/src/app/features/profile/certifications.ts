import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { CATEGORIES } from '../../../../../public/core.mjs';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT, today } from '../../shared/kit';
import { LearningPlan } from './learning-plan';

const KINDS = [
  'Certification',
  'Certification éditeur',
  'Attestation de formation',
  'Badge numérique',
  'Titre professionnel',
  'Certificat de formation',
  'Test de langue',
];
const STATUSES = ['À évaluer', 'À préparer', 'En cours', 'Examen planifié', 'Obtenue', 'Écartée'];
const TONES: Record<string, string> = { Obtenue: 'green', 'En cours': 'blue', 'Examen planifié': 'amber' };

@Component({
  selector: 'jp-certification-new',
  imports: [KIT],
  template: `
    <div jpDialogHead="Ajouter un programme" desc="Utilise un lien de l’organisme officiel."></div>
    <div class="dialog-body stack">
      <label class="field">Nom du programme *<input [(ngModel)]="form.name" /></label>
      <label class="field">Organisme *<input [(ngModel)]="form.issuer" /></label>
      <label class="field">Lien HTTPS officiel *<input type="url" [(ngModel)]="form.url" /></label>
      <div class="split">
        <label class="field">Famille de métier<select [jpSelect]="categories" [(value)]="form.family"></select></label>
        <label class="field">Type<select [jpSelect]="kinds" [(value)]="form.kind"></select></label>
      </div>
      <label class="field"
        >Compétences associées (mots-clés)<input placeholder="SQL, Oracle, Linux" [(ngModel)]="form.skillText"
      /></label>
      <label class="field"
        >Nom/code à trouver dans les annonces (séparés par des virgules)<input
          placeholder="Certification Exemple, EX-001"
          [(ngModel)]="form.aliasText"
      /></label>
      <button class="btn primary" [jpAct]="create">Ajouter</button>
    </div>
  `,
})
export class CertificationNew {
  readonly profileId = input.required<string>();
  readonly done = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly categories = CATEGORIES;
  protected readonly kinds = KINDS;
  protected readonly form = {
    name: '',
    issuer: '',
    url: '',
    family: CATEGORIES[0],
    kind: 'Certification',
    skillText: '',
    aliasText: '',
  };
  protected readonly create = async (): Promise<void> => {
    await this.api.post('/api/certifications', { profileId: this.profileId(), ...this.form });
    this.ui.close();
    await this.done()();
    this.ui.toast('Programme ajouté.');
  };
}

@Component({
  selector: 'jp-certification-dialog',
  imports: [KIT],
  template: `
    @let c = certification();
    <div [jpDialogHead]="c['name']" [desc]="c['issuer'] + ' · ' + c['kind']"></div>
    <div class="dialog-body stack">
      <div class="actions">
        <a class="btn small-btn" target="_blank" rel="noopener noreferrer" [href]="c['url'] | safe"
          >Ouvrir la page officielle</a
        >
        <button class="btn small-btn" [jpAct]="reviewLink">Confirmer une vérification manuelle</button>
        <span class="pill">
          @if (c['linkReview']; as r) {
            Vérification déclarée : {{ r.status }} · {{ r.checked_on | day }}
          } @else if (c['checkedOn']) {
            Référence initiale du {{ c['checkedOn'] | day }}
          } @else {
            Lien non vérifié
          }
        </span>
      </div>
      @if (c['publicPrice']; as p) {
        <div jpNotice>
          Tarif public indicatif : {{ p.amount.toLocaleString('fr-FR') }} {{ p.currency }} ({{ p.scope }}). Vérifie le
          prix TTC local avant inscription.
        </div>
      }
      <div class="subsection">
        <h3>Adéquation avec les annonces</h3>
        <p>
          {{ c['directCount'] }} mention(s) du nom/code · {{ c['relatedCount'] }} offre(s) associée(s) aux compétences ·
          {{ c['gapCount'] ?? '—' }} avec compétence non retrouvée.
        </p>
        <ul>
          @for (s of c['missingSkills']; track s.skill) {
            <li>{{ s.skill }} : {{ s.count }} offre(s)</li>
          }
        </ul>
        @for (j of examples(); track j['id']) {
          <div [jpRow]="j['title']" [detail]="j['company']">
            <button class="btn small-btn" [jpAct]="() => dialogs.job(j['id'])">Ouvrir</button>
          </div>
        }
      </div>
      <div class="split">
        <label class="field">Statut<select [jpSelect]="statuses" [(value)]="form().status"></select></label>
        <label class="field"
          >Progression (%)<input type="number" min="0" max="100" [(ngModel)]="form().progress"
        /></label>
        <label class="field">Examen prévu<input type="date" [(ngModel)]="form().plannedDate" /></label>
        <label class="field">Date d’obtention<input type="date" [(ngModel)]="form().obtainedDate" /></label>
        <label class="field">Expiration éventuelle<input type="date" [(ngModel)]="form().expiryDate" /></label>
        <label class="field"
          >Coût total vérifié (préparation + examen) en euros<input
            type="number"
            step="0.01"
            min="0"
            placeholder="À vérifier"
            [(ngModel)]="form().costEur"
        /></label>
        <label class="field"
          >Date de vérification du prix<input type="date" [(ngModel)]="form().priceCheckedOn"
        /></label>
        <label class="field"
          >Temps total estimé (heures)<input
            type="number"
            step="0.5"
            min="0.5"
            max="3000"
            [placeholder]="c['officialHours'] ? c['officialHours'] + ' h indicatives' : 'À vérifier'"
            [(ngModel)]="form().estimatedHours"
        /></label>
      </div>
      <p class="hint">{{ c['access'] || 'Conditions à vérifier.' }}</p>
      <label class="check"
        ><input type="checkbox" [(ngModel)]="form().requirementsConfirmed" /> J’ai vérifié les conditions d’accès, les
        prérequis et le format.</label
      >
      <label class="field"
        >Notes, prérequis, préparation, lien des ressources<textarea [(ngModel)]="form().notes"></textarea>
      </label>
      <div class="actions">
        <button class="btn primary" [jpAct]="save">Enregistrer le suivi</button>
        @if (c['status'] === 'Obtenue') {
          <button class="btn" [jpAct]="declare">Reporter l’obtention dans mon profil</button>
        }
      </div>
    </div>
  `,
})
export class CertificationDialog {
  readonly certification = input.required<Payload>();
  readonly page = input.required<Payload>();
  readonly done = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly dialogs = inject(Dialogs);
  protected readonly statuses = STATUSES;
  protected readonly examples = computed((): Payload[] => {
    const c = this.certification();
    return c['examples'].length ? c['examples'] : (c['relatedExamples'] ?? []);
  });
  protected readonly form = linkedSignal(() => {
    const c = this.certification();
    const keys = [
      'status',
      'progress',
      'plannedDate',
      'obtainedDate',
      'expiryDate',
      'costEur',
      'priceCheckedOn',
      'estimatedHours',
      'notes',
    ];
    return {
      ...Object.fromEntries(keys.map((k) => [k, c[k] ?? null])),
      requirementsConfirmed: !!c['requirementsConfirmed'],
    } as unknown as Payload & {
      status: string;
    };
  });
  private async finish(operation: Promise<unknown>, message: string): Promise<void> {
    await operation;
    this.ui.close();
    await this.done()();
    this.ui.toast(message);
  }
  private path(): string {
    return '/api/certifications/' + encodeURIComponent(this.certification()['id']);
  }
  protected readonly save = (): Promise<void> => {
    const f = this.form();
    const text = (key: string): string => f[key] ?? '';
    const body = {
      ...f,
      plannedDate: text('plannedDate'),
      obtainedDate: text('obtainedDate'),
      expiryDate: text('expiryDate'),
      priceCheckedOn: text('priceCheckedOn'),
      notes: text('notes'),
      profileId: this.page()['profileId'],
      expectedRevision: this.certification()['progressRevision'],
    };
    return this.finish(this.api.patch(this.path(), body), 'Suivi de certification enregistré.');
  };
  protected readonly reviewLink = async (): Promise<void> => {
    if (!this.ui.confirm('As-tu réellement ouvert la page de l’organisme et vérifié la référence ?')) return;
    const c = this.certification();
    const body = {
      profileId: this.page()['profileId'],
      checkedOn: today(),
      status: 'accessible',
      url: c['url'],
      confirm: true,
    };
    await this.finish(this.api.post(this.path() + '/review-link', body), 'Vérification enregistrée.');
  };
  protected readonly declare = async (): Promise<void> => {
    const question =
      'Confirme avoir réellement obtenu cette qualification à la date enregistrée. Aucune compétence nouvelle ne sera ajoutée automatiquement.';
    if (!this.ui.confirm(question)) return;
    const body = {
      profileId: this.page()['profileId'],
      expectedProfileVersion: this.page()['profileVersion'],
      expectedRevision: this.certification()['progressRevision'],
      confirm: true,
    };
    await this.api.post(this.path() + '/declare', body);
    await this.finish(this.store.refresh(), 'Qualification reportée dans le profil.');
  };
}

@Component({
  selector: 'jp-certifications',
  imports: [KIT, LearningPlan],
  template: `
    <div
      jpHead="Compétences & certifications"
      desc="Appuie tes choix de formation sur les annonces, le CV et les compétences déclarées."
    >
      <button class="btn primary" [disabled]="!page.value()" [jpAct]="add">Ajouter une certification</button>
      <button class="btn" [jpAct]="page.reload">Actualiser</button>
    </div>
    @if (page.value(); as r) {
      <div class="grid-cards">
        <article
          jpMetric="Offres analysées"
          [value]="r['total']"
          [note]="r['described'] + ' avec descriptif fourni' + (r['total'] < 2 ? ' · échantillon insuffisant' : '')"
          icon="◫"
        ></article>
        <article jpMetric="Catalogue" [value]="all().length" note="Certifications et attestations" icon="✓"></article>
        <article
          jpMetric="En préparation"
          [value]="count(['À préparer', 'En cours', 'Examen planifié'])"
          note="Suivi personnel"
          icon="◷"
        ></article>
        <article jpMetric="Obtenues" [value]="count(['Obtenue'])" note="Déclarées par toi" icon="★"></article>
      </div>
      <div jpNotice>
        Profil actif : {{ r['profileLabel'] }}. Les mentions de certification et les compétences associées sont
        distinctes. Les prix sont à confirmer sur les pages officielles.
      </div>
      @if (!(r['hasProfileData'] ?? r['hasCv'])) {
        <div jpNotice="warn">
          Aucune compétence reconnue dans le CV ou le profil actif : les écarts ne sont pas évaluables.
        </div>
      }
      <jp-learning-plan
        [profileId]="r['profileId']"
        [profileVersion]="r['profileVersion']"
        [family]="family()"
        [follow]="follow"
      />
      <section jpPanel="Compétences dans les offres">
        <label class="field"
          >Filtrer les offres par famille<select
            [jpSelect]="categories"
            blank="Toutes les familles"
            [value]="family()"
            (valueChange)="changeFamily($event)"
          ></select>
        </label>
        @for (s of r['skills'].slice(0, 16); track s.skill) {
          <div class="skill-record">
            <div class="status-row">
              <strong>{{ s.skill }}</strong>
              <span
                >{{ s.count }} offre(s) ·
                @if (s.present === true) {
                  <span class="pill green">{{
                    s.source === 'profile' ? 'Déclarée dans le profil' : 'Retrouvée dans le CV'
                  }}</span>
                } @else if (s.present === false) {
                  <span class="pill amber">Non retrouvée</span>
                } @else {
                  <span class="pill">Inconnu</span>
                }
              </span>
            </div>
            <div [jpMeter]="(100 * s.count) / (r['total'] || 1)"></div>
          </div>
        } @empty {
          <div
            jpEmpty="Aucune compétence reconnue"
            desc="Ajoute des offres avec leurs descriptifs pour calculer les fréquences."
          ></div>
        }
      </section>
      <section jpPanel="Catalogue de programmes">
        <div class="filter-row">
          <label class="field"
            >Statut<select [jpSelect]="statuses" blank="Tous les statuts" [(value)]="status"></select
          ></label>
          <label class="field"
            >Type de qualification<select [jpSelect]="kinds" blank="Tous les types" [(value)]="kind"></select
          ></label>
          <label class="field"
            >Coût total confirmé<select
              [jpSelect]="['Gratuit', 'Payant', 'À vérifier']"
              blank="Tous les prix"
              [(value)]="price"
            ></select>
          </label>
        </div>
        <p class="hint">
          Le classement privilégie les mentions du nom/code et les compétences non retrouvées dans le CV ou les
          compétences déclarées ; il ne prédit pas un recrutement.
        </p>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Programme</th>
                <th>Nom / code cité</th>
                <th>Offres liées</th>
                <th>Écarts CV</th>
                <th>État</th>
                <th>Prix renseigné</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (c of shown(); track c['id']) {
                <tr>
                  <td>
                    <strong>{{ c['name'] }}</strong><span class="job-company">{{ c['issuer'] }} · {{ c['kind'] }}</span
                    ><span class="small">{{ c['family'] }}</span>
                  </td>
                  <td>{{ c['directCount'] }}</td>
                  <td>{{ c['relatedCount'] }}</td>
                  <td>{{ c['gapCount'] ?? '—' }}</td>
                  <td>
                    <span class="pill" [class]="tones[c['status']]">{{ c['status'] }}</span><span class="job-company"
                      >{{ c['progress'] }} %</span
                    >
                    @if (c['ownership']?.state === 'held') {
                      <span class="pill green">Déclarée détenue</span>
                    } @else if (c['ownership']?.state === 'expired') {
                      <span class="pill amber">Expirée</span>
                    }
                  </td>
                  <td>{{ priceOf(c) }}</td>
                  <td>
                    <div class="actions">
                      <a class="btn small-btn" target="_blank" rel="noopener noreferrer" [href]="c['url'] | safe"
                        >Site officiel</a
                      >
                      <button class="btn small-btn" type="button" (click)="follow(c['id'])">Suivre</button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Certifications {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly categories = CATEGORIES;
  protected readonly statuses = STATUSES;
  protected readonly kinds = KINDS;
  protected readonly tones = TONES;
  protected readonly family = signal('');
  protected readonly status = signal('');
  protected readonly kind = signal('');
  protected readonly price = signal('');
  protected readonly page = live(() =>
    this.api.get('/api/certifications', { family: this.family(), profileId: this.store.profile().id }),
  );
  protected readonly all = computed((): Payload[] => this.page.value()?.['certifications'] ?? []);
  protected readonly shown = computed(() =>
    this.all().filter((c) => {
      const amount = c['budgetPrice']?.amount ?? null;
      const matches = { '': true, Gratuit: amount === 0, Payant: amount > 0, 'À vérifier': amount === null }[
        this.price()
      ];
      return (
        (!this.status() || c['status'] === this.status()) && (!this.kind() || c['kind'] === this.kind()) && matches
      );
    }),
  );
  protected count(statuses: string[]): number {
    return this.all().filter((c) => statuses.includes(c['status'])).length;
  }
  protected priceOf(c: Payload): string {
    const euro = (n: number): string => n.toLocaleString('fr-FR') + ' €';
    if (c['budgetPrice'])
      return c['budgetPrice'].amount === null ? c['budgetPrice'].source : euro(c['budgetPrice'].amount);
    if (c['costEur'] !== null && c['costEur'] !== undefined) return euro(c['costEur']);
    if (c['publicPrice'])
      return `${c['publicPrice'].amount.toLocaleString('fr-FR')} ${c['publicPrice'].currency} (tarif public indicatif)`;
    return 'À vérifier';
  }
  protected async changeFamily(family: string): Promise<void> {
    this.family.set(family);
    await this.page.reload();
  }
  protected readonly add = (): void =>
    this.ui.open(CertificationNew, { profileId: this.page.value()!['profileId'], done: this.page.reload });
  protected readonly follow = (id: string): void => {
    const certification = this.all().find((c) => c['id'] === id);
    if (!certification) return this.ui.toast('Certification introuvable avec ce filtre.', true);
    this.ui.open(CertificationDialog, { certification, page: this.page.value(), done: this.page.reload });
  };
}
