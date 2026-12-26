import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { CATEGORIES } from '../../../../../public/core.mjs';
import { Api } from '../../core/api';
import { Drafts } from '../../core/drafts';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const MODES: Record<string, string> = {
  mixte: 'RH et technique',
  rh: 'RH',
  technique: 'Technique / métier',
  revision: 'Révision',
};

@Component({
  selector: 'jp-feedback',
  imports: [KIT],
  template: `
    @let a = answer();
    @if (a['kind'] === 'quiz') {
      <div class="task-card">
        <div>
          <strong>{{ a['correct'] ? 'Bonne réponse' : 'Réponse à reprendre' }}</strong>
          <p>Ta réponse : {{ question()['options'][a['value']] }}</p>
          <p>Correction : {{ question()['options'][a['correctIndex']] }}</p>
          <p class="hint">{{ a['explanation'] }}</p>
        </div>
      </div>
    } @else {
      <div class="stack">
        <div class="field">
          <span>Ta réponse enregistrée</span>
          <p class="mail-text">{{ a['value'] }}</p>
        </div>
        <div class="split">
          <div>
            <strong>Repères mentionnés</strong>
            <ul>
              @for (x of a['covered']; track x) {
                <li>{{ x }}</li>
              }
            </ul>
          </div>
          <div>
            <strong>À relire / compléter</strong>
            <ul>
              @for (x of a['missing']; track x) {
                <li>{{ x }}</li>
              }
            </ul>
          </div>
        </div>
        <p><strong>Piste de réponse : </strong>{{ a['example'] }}</p>
        <p class="hint">{{ a['note'] }}</p>
      </div>
    }
  `,
})
export class Feedback {
  readonly answer = input.required<Payload>();
  readonly question = input.required<Payload>();
}

@Component({
  selector: 'jp-interviews',
  imports: [KIT, Feedback],
  template: `
    @if (session(); as s) {
      <div jpHead="Interview Coach" [desc]="s['job'] ? s['job'].title + ' · ' + s['job'].company : s['family']">
        <button class="btn" [jpAct]="back">Mes séances</button>
      </div>
      <div jpNotice>
        Profil : {{ s['profileLabel'] }} · Séance {{ modes[s['mode']] }} · les réponses restent sur le PC. Les quiz
        mesurent uniquement cet entraînement.
      </div>
      @if (s['stale']) {
        <div jpNotice="warn">
          {{ s['staleReasons'].join(' ') }} Tu peux terminer cet exercice, mais prépare une nouvelle séance pour
          actualiser la cible.
        </div>
      }
      <section jpPanel="Progression">
        <div class="status-row">
          <strong>{{ s['answered'] }} / {{ s['questionCount'] }} réponses</strong>
          <span>Quiz : {{ s['quiz'].correct }} / {{ s['quiz'].answered }} correctes</span>
        </div>
        <div [jpMeter]="(100 * s['answered']) / (s['questionCount'] || 1)"></div>
      </section>
      @if (last(); as l) {
        <section jpPanel="Retour sur la dernière réponse">
          <strong>{{ l.question['prompt'] }}</strong>
          <jp-feedback [answer]="l.answer" [question]="l.question" />
        </section>
      }
      @if (next(); as q) {
        <section jpPanel="Question suivante">
          <div class="chips">
            <span class="pill blue">{{ q['kind'] === 'quiz' ? 'Quiz' : 'Mise en situation' }}</span>
            <span class="pill">{{ q['family'] }}</span>
          </div>
          <h3>{{ q['prompt'] }}</h3>
          <p class="hint">{{ q['why'].join(' · ') }}</p>
          @if (q['kind'] === 'quiz') {
            @for (option of q['options']; track $index) {
              <label class="task-card">
                <input type="radio" name="interview-choice" [value]="$index" [(ngModel)]="reply().choice" />
                {{ option }}
              </label>
            }
          } @else {
            <ul>
              @for (x of q['rubric']; track x) {
                <li>{{ x }}</li>
              }
            </ul>
            <label class="field"
              >Ta réponse (faits réels, ou démarche hypothétique)<textarea
                rows="6"
                maxlength="5000"
                [(ngModel)]="reply().text"
              ></textarea>
            </label>
          }
          <button class="btn primary" [jpAct]="answer">Enregistrer et voir le retour</button>
        </section>
      } @else {
        <section jpPanel="Bilan de la séance">
          <strong>Quiz : {{ s['quiz'].correct }} / {{ s['quiz'].total }}</strong>
          <p>
            {{ s['reviewItems'] }} point(s) de révision repéré(s). Les scénarios libres ne reçoivent pas de score de
            compétence.
          </p>
          <p>Révision conseillée : {{ s['reviewAt'] | moment }}</p>
          <div class="actions">
            <button class="btn primary" [jpAct]="review">Créer une séance de révision</button>
            <button class="btn" jpNav="certifications">Voir les formations</button>
          </div>
        </section>
      }
      @if (s['answers'].length) {
        <section jpPanel="Historique des réponses">
          @for (a of s['answers']; track a.questionId) {
            <details>
              <summary>{{ question(a.questionId)['prompt'] }}</summary>
              <jp-feedback [answer]="a" [question]="question(a.questionId)" />
            </details>
          }
        </section>
      }
    } @else {
      <div
        jpHead="Interview Coach"
        desc="Entraîne-toi pour tes prochaines rencontres avec des recruteurs, sans appel IA."
      >
        <button class="btn" [jpAct]="page.reload">Actualiser</button>
      </div>
      <section jpPanel="Nouvelle séance">
        <div jpNotice>
          Profil actif : {{ store.profile().label }}. Les scénarios et quiz sont originaux ; le retour de texte libre
          repose sur une grille indicative.
        </div>
        <label class="field"
          >Offre ciblée (facultatif)<select
            [jpSelect]="jobs()"
            blank="Entraînement général"
            [(value)]="start().jobId"
          ></select
        ></label>
        <p class="hint">
          Les 150 premières offres actives, entretiens prioritaires. Pour une autre annonce, ouvre sa fiche puis «
          Préparer un entretien ».
        </p>
        <div class="split">
          <label class="field"
            >Famille (si aucune offre)<select [jpSelect]="categories" [(value)]="start().family"></select
          ></label>
          <label class="field">Type de séance<select [jpSelect]="kinds" [(value)]="start().mode"></select></label>
        </div>
        <label class="field"
          >Nombre souhaité de questions (selon le catalogue)<input
            type="number"
            min="2"
            max="12"
            [(ngModel)]="start().count"
        /></label>
        <button class="btn primary" [jpAct]="create">Créer ma séance</button>
      </section>
      <section jpPanel="Séances du profil">
        @if (page.value(); as d) {
          @for (x of d['sessions']; track x.id) {
            <div class="task-card">
              <div>
                <strong>{{ x.job?.title || x.family }}</strong>
                <p class="small">
                  {{ x.job?.company || modes[x.mode] }} · {{ x.answered }}/{{ x.questionCount }} · Quiz
                  {{ x.quiz.correct }}/{{ x.quiz.answered }} ·
                  {{ x.createdAt | moment }}
                </p>
                @if (x.reviewAt) {
                  <span class="pill" [class.amber]="due(x.reviewAt)">Révision {{ x.reviewAt | moment }}</span>
                }
              </div>
              <button class="btn small-btn" [jpAct]="() => open(x.id)">
                {{ x.status === 'completed' ? 'Voir le bilan' : 'Reprendre' }}
              </button>
            </div>
          } @empty {
            <div jpEmpty="Aucune séance" desc="Crée un entraînement général ou lié à une offre."></div>
          }
        } @else {
          <jp-wait [source]="page" />
        }
      </section>
    }
  `,
})
export class Interviews {
  /** Offre choisie depuis sa fiche. */
  readonly offre = input('');
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly store = inject(Store);
  protected readonly modes = MODES;
  protected readonly categories = CATEGORIES;
  protected readonly kinds = ['mixte', 'rh', 'technique'].map((m) => [m, MODES[m]] as const);
  protected readonly page = live(() => this.api.get('/api/interviews', { profileId: this.store.profile().id }));
  protected readonly session = signal<Payload | null>(null);

  protected readonly start = linkedSignal(() => ({
    jobId: this.offre(),
    family: this.store.profile().family || 'Autres métiers',
    mode: 'mixte',
    count: 8,
  }));
  protected readonly jobs = computed(() => {
    const chosen = this.offre();
    return this.store
      .jobs()
      .filter((j) => !['Refus', 'Archivée'].includes(j.status) || j.id === chosen)
      .sort(
        (a, b) =>
          Number(b.id === chosen) - Number(a.id === chosen) ||
          Number(b.status === 'Entretien') - Number(a.status === 'Entretien'),
      )
      .slice(0, 150)
      .map((j) => [j.id, j.title + ' · ' + j.company] as const);
  });
  protected question(id: string): Payload {
    return this.session()!['questions'].find((q: Payload) => q['id'] === id);
  }
  protected readonly next = computed((): Payload | undefined => {
    const s = this.session();
    return s?.['questions'].find((q: Payload) => !s['answers'].some((a: Payload) => a['questionId'] === q['id']));
  });
  protected readonly last = computed(() => {
    const answer = this.session()?.['answers'].at(-1);
    return answer ? { answer: answer as Payload, question: this.question(answer.questionId) } : null;
  });
  protected readonly reply = linkedSignal(() => (this.next(), { choice: null as number | null, text: '' }));
  constructor() {
    inject(Drafts).track(() => this.reply().text.trim() !== '');
  }
  protected due(at: string): boolean {
    return Date.parse(at) <= Date.now();
  }

  private profile() {
    const p = this.store.profile();
    return { profileId: p.id, expectedProfileVersion: p.version };
  }
  protected readonly create = async (): Promise<void> => {
    this.session.set(await this.api.post('/api/interviews', { ...this.profile(), ...this.start() }));
  };
  protected async open(id: string): Promise<void> {
    this.session.set(
      await this.api.get('/api/interviews/' + encodeURIComponent(id), { profileId: this.store.profile().id }),
    );
  }
  protected readonly back = async (): Promise<void> => {
    this.session.set(null);
    await this.page.reload();
  };
  protected readonly review = async (): Promise<void> => {
    const body = { ...this.profile(), mode: 'revision', reviewOf: this.session()!['id'], count: 8 };
    this.session.set(await this.api.post('/api/interviews', body));
  };
  protected readonly answer = async (): Promise<void> => {
    const s = this.session()!;
    const q = this.next()!;
    const { choice, text } = this.reply();
    if (q['kind'] === 'quiz' && choice === null) throw new Error('Sélectionne une réponse.');
    if (!this.ui.confirm('Enregistrer cette réponse et afficher le retour ?')) return;
    const path = `/api/interviews/${encodeURIComponent(s['id'])}/answer?profileId=${encodeURIComponent(s['profileId'])}`;
    const value = q['kind'] === 'quiz' ? choice : text;
    this.session.set(await this.api.post(path, { expectedRevision: s['revision'], questionId: q['id'], value }));
  };
}
