import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

/** Analyse d'une offre, critères complémentaires et faits du candidat. */
@Component({
  selector: 'jp-workshop-evidence',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    <section jpPanel="Analyse explicable et preuves">
      <label class="field">Offre<select [jpSelect]="jobs()" blank="Choisir" [(value)]="job"></select></label>
      <button class="btn" [jpAct]="analyze">Analyser les exigences</button>
      @if (analysis(); as a) {
        <p>{{ a['note'] }}</p>
        @for (s of a['skills']; track s.skill) {
          <div [jpRow]="s.skill + ' · ' + s.importance" [detail]="s.state">
            <div more>
              <p class="hint">{{ s.source }}</p>
              <p>{{ s.cvEvidence.join(' / ') || 'Aucune preuve textuelle' }}</p>
            </div>
          </div>
        }
        <label class="field">Brouillon factuel<textarea rows="6" [(ngModel)]="draft"></textarea></label>
      }
    </section>
    <section jpPanel="Critères complémentaires">
      <div class="split">
        <label class="field"
          >Séniorité<select
            [jpSelect]="['junior', 'intermediaire', 'senior']"
            blank="Toutes"
            [(value)]="criteria().seniority"
          ></select>
        </label>
        <label class="field"
          >Distance déclarée maximale (km)<input type="number" [(ngModel)]="criteria().maxDistance"
        /></label>
        <label class="field"
          >Heures hebdomadaires maximales<input type="number" [(ngModel)]="criteria().maxHours"
        /></label>
      </div>
      <div jpNotice>Les distances non renseignées restent inconnues : aucun géocodage externe implicite.</div>
      <div class="actions">
        <jp-conflict [form]="criteria" />
        <button class="btn primary" [jpAct]="saveCriteria">Enregistrer les critères</button>
        <button class="btn small-btn" jpNav="candidate">Créer une veille depuis le profil</button>
      </div>
    </section>
    <section jpPanel="Langues et qualifications">
      <div jpNotice>
        Modifie et vérifie les faits avant confirmation. Niveaux CECR A1–C2, natif ou inconnu. Pour les certifications,
        conserve les identifiants et les compétences associées.
      </div>
      <label class="field">Langues (JSON)<textarea rows="5" [(ngModel)]="facts().languages"></textarea></label>
      <label class="field"
        >Certifications structurées (JSON)<textarea rows="5" [(ngModel)]="facts().certifications"></textarea>
      </label>
      <jp-conflict [form]="facts" />
      <button class="btn primary" [jpAct]="confirmFacts">Confirmer les faits</button>
      <details>
        <summary>Référentiel de compétences</summary>
        @for (s of reference(); track s['name']) {
          <p>{{ s['name'] }} — {{ s['family'] }}</p>
        }
      </details>
      <button class="btn small-btn" jpNav="candidate">Éditer les compétences</button>
    </section>
  `,
})
export class WorkshopEvidence {
  readonly reference = input.required<Payload[]>();
  readonly reload = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly jobs = computed(() => this.store.jobs().map((j) => [j.id, j.title + ' · ' + j.company] as const));
  protected readonly job = signal('');
  protected readonly analysis = signal<Payload | null>(null);
  protected readonly draft = linkedSignal<string>(() => this.analysis()?.['draft'] ?? '');
  private readonly candidate = computed((): Payload => this.store.profile()['candidate'] ?? {});
  protected readonly criteria = editable(() => {
    const t = this.candidate()['target'] ?? {};
    return {
      seniority: (t.seniority || '') as string,
      maxDistance: (t.maxDistance ?? null) as number | null,
      maxHours: (t.maxHours ?? null) as number | null,
    };
  });
  protected readonly facts = editable(() => ({
    languages: JSON.stringify(this.candidate()['languages'] ?? [], null, 2),
    certifications: JSON.stringify(this.candidate()['certifications'] ?? [], null, 2),
  }));

  private expected(): Payload {
    return { expectedVersion: this.store.profile().version, confirm: true };
  }
  protected readonly analyze = async (): Promise<void> => {
    if (!this.job()) throw new Error('Choisis une offre.');
    this.analysis.set(await this.api.get('/api/workshop/analysis', { jobId: this.job() }));
  };
  protected readonly saveCriteria = async (): Promise<void> => {
    await this.criteria.save((f) => this.api.post('/api/workshop/criteria', { ...this.expected(), ...f }));
    await this.reload()();
    this.ui.toast('Critères enregistrés.');
  };
  protected readonly confirmFacts = async (): Promise<void> => {
    const f = this.facts();
    const body = { languages: JSON.parse(f.languages), certifications: JSON.parse(f.certifications) };
    if (!this.ui.confirm('Confirme que les langues et certifications correspondent à tes acquis réels.')) return;
    await this.facts.save(() => this.api.post('/api/workshop/evidence', { ...this.expected(), ...body }));
    await this.reload()();
    this.ui.toast('Faits enregistrés.');
  };
}
