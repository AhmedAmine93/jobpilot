import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const LEVELS = ['Aucune pratique', 'Notions', 'Pratique assistée', 'Autonome', 'Avancé', 'Expert'];
type Group = 'experiences' | 'degrees' | 'certifications';
interface Skill extends Payload {
  id: string;
  name: string;
  level: number | null;
}
interface Entry extends Payload {
  id: string;
  title: string;
  skillIds: string[];
}
interface Candidate extends Record<Group, Entry[]> {
  skills: Skill[];
  target: Payload;
}
const EMPTY = {
  skills: [],
  experiences: [],
  degrees: [],
  certifications: [],
  target: {
    keywords: '',
    location: '',
    days: 14,
    maxExperience: null,
    minSalary: null,
    contract: '',
    remote: false,
    strictUnknown: false,
  },
};

@Component({
  selector: 'jp-candidate',
  imports: [KIT],
  template: `
    @let c = form();
    <div jpHead="Profil professionnel" desc="Définis les métiers ciblés, compétences et preuves du profil CV actif.">
      <button class="btn" jpNav="cv">CV & documents</button>
      <button class="btn primary" [jpAct]="save">Enregistrer le profil</button>
    </div>
    <div jpNotice>
      Profil actif : {{ store.profile().label }} · version {{ store.profile().version }}. Les données sont déclaratives
      et restent séparées du CV source. Les qualifications visées ne sont pas des qualifications obtenues.
    </div>
    <jp-conflict [form]="form" />
    <section jpPanel="Critères de recherche">
      <div class="split">
        <label class="field">Métiers / mots-clés<input maxlength="180" [(ngModel)]="c.target['keywords']" /></label>
        <label class="field">Lieu / zone<input maxlength="150" [(ngModel)]="c.target['location']" /></label>
        <label class="field"
          >Expérience maximale demandée (ans)<input
            type="number"
            min="0"
            max="50"
            [(ngModel)]="c.target['maxExperience']"
        /></label>
        <label class="field"
          >Rémunération minimale annuelle brute (€)<input
            type="number"
            min="0"
            max="500000"
            [(ngModel)]="c.target['minSalary']"
        /></label>
        <label class="field"
          >Contrat<select [jpSelect]="contracts" blank="Tous" [(value)]="c.target['contract']"></select
        ></label>
        <label class="field"
          >Ancienneté max (jours)<input type="number" min="1" max="30" [(ngModel)]="c.target['days']"
        /></label>
      </div>
      <label class="field"
        >Objectif de couverture CV (%)<input type="number" min="1" max="100" [(ngModel)]="c.target['coverageGoal']"
      /></label>
      <label class="check"><input type="checkbox" [(ngModel)]="c.target['remote']" /> Télétravail requis</label>
      <label class="check"
        ><input type="checkbox" [(ngModel)]="c.target['strictUnknown']" /> Exclure les offres aux critères non
        renseignés</label
      >
      <p class="hint">
        L’analyste applique expérience, rémunération, contrat et télétravail. Enregistre le profil puis crée une
        recherche à partir de ces critères pour transmettre uniquement les mots-clés et la zone aux sources.
      </p>
      <button class="btn" [jpAct]="createWatch">Créer une veille depuis le profil enregistré</button>
    </section>
    <section jpPanel="Compétences">
      @for (s of c.skills; track s.id) {
        <div class="candidate-row stack">
          <div class="actions candidate-remove">
            <button class="btn small-btn danger" type="button" (click)="removeSkill(s.id)">Retirer</button>
          </div>
          <div class="split">
            <label class="field">Compétence<input maxlength="100" [(ngModel)]="s.name" /></label>
            <label class="field"
              >Niveau<select
                [jpSelect]="levels"
                blank="Non renseigné"
                [value]="s.level === null ? '' : '' + s.level"
                (valueChange)="s.level = $event === '' ? null : +$event"
              ></select>
            </label>
          </div>
        </div>
      } @empty {
        <p class="hint">Aucun élément renseigné.</p>
      }
      <button class="btn small-btn" type="button" (click)="addSkill()">+ Ajouter</button>
    </section>
    @for (g of groups; track g.key) {
      <section [jpPanel]="g.title">
        @for (row of c[g.key]; track row.id) {
          <div class="candidate-row stack">
            <div class="actions candidate-remove">
              <button class="btn small-btn danger" type="button" (click)="remove(g.key, row.id)">Retirer</button>
            </div>
            <div class="split">
              <label class="field">Intitulé<input maxlength="180" [(ngModel)]="row.title" /></label>
              <label class="field"
                >Organisme / employeur<input maxlength="150" [(ngModel)]="row['organization']"
              /></label>
              @if (g.key === 'experiences') {
                <label class="field">Début<input type="date" [(ngModel)]="row['start']" /></label>
                <label class="field">Fin (vide si en cours)<input type="date" [(ngModel)]="row['end']" /></label>
              } @else {
                <label class="field"
                  >Statut<select [jpSelect]="qualifications" [(value)]="row['status']"></select
                ></label>
                <label class="field">Date d’obtention<input type="date" [(ngModel)]="row['obtained']" /></label>
              }
            </div>
            @if (g.key === 'experiences') {
              <label class="field"
                >Missions / réalisations<textarea maxlength="1500" [(ngModel)]="row['description']"></textarea>
              </label>
            } @else {
              <label class="field">Expiration (facultative)<input type="date" [(ngModel)]="row['expiry']" /></label>
            }
            <div class="field">
              <span>Compétences associées</span>
              <div class="profile-skill-links">
                @for (s of c.skills; track s.id) {
                  <label class="check"
                    ><input type="checkbox" [checked]="row.skillIds.includes(s.id)" (change)="link(row, s.id)" />
                    {{ s.name || 'Compétence sans nom' }}</label
                  >
                } @empty {
                  <p class="hint">Ajoute d’abord une compétence.</p>
                }
              </div>
            </div>
          </div>
        } @empty {
          <p class="hint">Aucun élément renseigné.</p>
        }
        <button class="btn small-btn" type="button" (click)="add(g.key)">+ Ajouter</button>
      </section>
    }
    <div class="actions"><button class="btn primary" [jpAct]="save">Enregistrer le profil</button></div>
  `,
})
export class CandidateScreen {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  protected readonly store = inject(Store);
  protected readonly levels = LEVELS.map((label, i) => [String(i), i + ' — ' + label] as const);
  protected readonly contracts = ['CDI', 'CDD', 'Alternance', 'Stage', 'Intérim', 'Freelance'];
  protected readonly qualifications = ['visée', 'en cours', 'obtenue', 'expirée'];
  protected readonly groups: { key: Group; title: string }[] = [
    { key: 'experiences', title: 'Expériences' },
    { key: 'degrees', title: 'Diplômes' },
    { key: 'certifications', title: 'Certifications' },
  ];
  private readonly saved = computed((): Candidate => this.store.profile()['candidate'] ?? EMPTY);
  protected readonly form = editable((): Candidate => {
    const c = this.saved();
    const rows = (key: Group): Entry[] => (c[key] ?? []).map((r) => ({ ...r, skillIds: r.skillIds ?? [] }));
    return {
      ...c,
      experiences: rows('experiences'),
      degrees: rows('degrees'),
      certifications: rows('certifications'),
      target: { ...EMPTY.target, ...c.target, coverageGoal: c.target?.['coverageGoal'] ?? 90 },
    };
  });

  protected addSkill(): void {
    this.form().skills.push({ id: crypto.randomUUID(), name: '', level: null });
  }
  protected removeSkill(id: string): void {
    const c = this.form();
    c.skills = c.skills.filter((s) => s.id !== id);
    for (const { key } of this.groups) for (const row of c[key]) row.skillIds = row.skillIds.filter((x) => x !== id);
  }
  protected add(group: Group): void {
    const base = { id: crypto.randomUUID(), title: '', organization: '', skillIds: [] };
    this.form()[group].push(
      group === 'experiences'
        ? { ...base, start: '', end: '', description: '' }
        : { ...base, status: 'visée', obtained: '', expiry: '' },
    );
  }
  protected remove(group: Group, id: string): void {
    this.form()[group] = this.form()[group].filter((r) => r.id !== id);
  }
  protected link(row: Entry, id: string): void {
    row.skillIds = row.skillIds.includes(id) ? row.skillIds.filter((x) => x !== id) : [...row.skillIds, id];
  }
  protected readonly save = async (): Promise<void> => {
    const p = this.store.profile();
    await this.form.save((candidate) =>
      this.api.patch('/api/candidate', { profileId: p.id, expectedVersion: p.version, candidate }),
    );
    await this.store.refresh();
    this.ui.toast('Profil enregistré.');
  };
  protected readonly createWatch = async (): Promise<void> => {
    if (this.form.changed()) throw new Error('Enregistre d’abord le profil modifié.');
    if (!this.ui.confirm('Créer une veille à partir du profil enregistré ? Aucun appel réseau ne sera lancé.')) return;
    const p = this.store.profile();
    await this.api.post('/api/candidate/search', { profileId: p.id, expectedVersion: p.version });
    await this.store.refresh();
    await this.router.navigate(['watch']);
    this.ui.toast('Recherche créée, non planifiée.');
  };
}
