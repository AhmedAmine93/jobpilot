import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const ROLES: Record<string, string> = {
  reporting: 'Reporting',
  analyst: 'Analyste',
  application: 'Candidatures',
  quality: 'Qualité',
  predictive: 'Prédiction',
  candidate: 'Toi',
};
const inDays = (n: number): string => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA');

@Component({
  selector: 'jp-incidents',
  imports: [KIT],
  template: `
    <div
      jpHead="Incidents"
      desc="Signale une candidature inadaptée, suspends les envois et reprends après correction."
    ></div>
    @if (current(); as i) {
      @let open = i['state'] === 'open';
      <div class="split">
        <section [jpPanel]="i['label'] + ' — ' + i['title']">
          <p>{{ i['reason'] }}</p>
          <div jpRow="Envois suspendus" [detail]="i['hold'] === 'profile' ? 'Tout le profil' : 'Cette offre'">
            <span class="pill" [class]="open ? 'rose' : 'green'">{{ open ? 'Ouvert' : 'Clos' }}</span>
          </div>
          @if (i['recurrence']) {
            <p class="notice warn">{{ i['recurrence'] }} incident(s) du même type sur 90 jours.</p>
          }
          @for (t of i['evidence'].criteria.trace; track t.label) {
            <div [jpRow]="t.label" [detail]="'Attendu : ' + t.expected + ' · Annonce : ' + (t.found ?? 'non précisé')">
              <span class="pill" [class]="traces[t.status][1]">{{ traces[t.status][0] }}</span>
            </div>
          }
          <button class="btn" [jpAct]="back">Retour à la liste</button>
        </section>
        <section jpPanel="Réunion d’urgence">
          @if (i['slot']) {
            <p>Créneau réservé : {{ i['slot'].start | moment }}</p>
          } @else if (open) {
            <button class="btn small-btn" [jpAct]="findSlots">Proposer des créneaux</button>
            @if (slots(); as s) {
              <p class="hint">{{ s['notice'] }}</p>
              <div class="actions">
                @for (slot of s['slots']; track slot.start) {
                  <button class="btn small-btn" [jpAct]="() => reserve(slot)">{{ slot.start | moment }}</button>
                }
              </div>
            }
          }
          @if (open) {
            <div class="actions">
              <button class="btn small-btn primary" [jpAct]="meet">
                {{ statements().length ? 'Rouvrir la réunion' : 'Ouvrir la réunion maintenant' }}
              </button>
              <button class="btn small-btn" jpNav="room">Parler dans la Salle des agents</button>
            </div>
          }
          @for (s of statements(); track s[0]) {
            <div [jpRow]="roles[s[0]] ?? s[0]" [detail]="s[1]"></div>
          }
          @for (n of notes(); track $index) {
            <div class="bubble" [class.mine]="n['author'] === 'candidate'">{{ n['payload'].text }}</div>
          }
          @if (open) {
            <label class="field"
              >Destinataire<select [jpSelect]="targets" blank="Remarque générale" [(value)]="talk.role"></select
            ></label>
            <label class="field"
              >Ta remarque ou ta question<textarea rows="2" maxlength="1000" [(ngModel)]="talk.text"></textarea>
            </label>
            <button class="btn small-btn" [jpAct]="say">Consigner</button>
          }
        </section>
        <section jpPanel="Plan correctif">
          @for (a of i['actions']; track a.id) {
            <div [jpRow]="a.title" [detail]="actionText(a)">
              <div class="actions">
                <span class="pill" [class]="actionStates[a.state][1]">{{ actionStates[a.state][0] }}</span>
                @if (open && a.state === 'proposed') {
                  <button class="btn small-btn" [jpAct]="() => decide('Approuver', a.id, 'approve')">Approuver</button>
                  <button class="btn small-btn" [jpAct]="() => decide('Refuser', a.id, 'reject')">Refuser</button>
                }
                @if (open && a.state === 'approved') {
                  <button class="btn small-btn" [jpAct]="() => finish(a.id)">Terminer</button>
                }
                @if (open && a.previous) {
                  <button class="btn small-btn" [jpAct]="() => decide('Restaurer les critères', a.id, 'rollback')">
                    Restaurer les critères
                  </button>
                }
              </div>
            </div>
          }
          @if (open) {
            <details>
              <summary>Ajouter une action</summary>
              <div class="stack">
                <label class="field">Décision<input maxlength="200" [(ngModel)]="plan.title" /></label>
                <label class="field">Échéance<input type="date" [(ngModel)]="plan.due" /></label>
                <label class="field">Critère de réussite<input maxlength="300" [(ngModel)]="plan.criterion" /></label>
                <label class="field"
                  >Nouveau salaire minimum annuel (facultatif)<input
                    type="number"
                    min="0"
                    max="500000"
                    [(ngModel)]="plan.minSalary"
                /></label>
                <label class="field"
                  >Nouvelle expérience maximum en années (facultatif)<input
                    type="number"
                    min="0"
                    max="50"
                    [(ngModel)]="plan.maxExperience"
                /></label>
                <button class="btn small-btn" [jpAct]="propose">Proposer</button>
              </div>
            </details>
          }
        </section>
        <section jpPanel="Simulation et reprise">
          @if (simulation(); as s) {
            @if (s['caught']) {
              <p class="notice green">Le même cas serait maintenant bloqué : {{ s['reasons'].join(', ') }}.</p>
            } @else {
              <p class="notice warn">Le même cas passerait encore avec les règles actuelles.</p>
            }
            <p class="small">
              {{ s['toRevalidate'] }} dossier(s) validé(s) à régénérer · {{ s['pending'].length }} dossier(s) en attente
              contrôlé(s).
            </p>
          } @else {
            <p class="hint">Aucune simulation.</p>
          }
          @if (open) {
            <button class="btn small-btn" [jpAct]="() => act('simulate')">Simuler avec les critères actuels</button>
            <label class="field"
              >Conclusion (10 caractères minimum)<textarea
                rows="2"
                maxlength="1000"
                [(ngModel)]="closing.text"
              ></textarea>
            </label>
            @if (simulation() && !simulation()!['caught']) {
              <label class="check"
                ><input type="checkbox" [(ngModel)]="closing.accept" /> J’accepte que ce cas puisse se reproduire</label
              >
            }
            <button class="btn small-btn primary" [jpAct]="resolve">Clôturer et reprendre les envois</button>
          } @else {
            <p>{{ i['resolution'] }}</p>
          }
          <details>
            <summary>Compte rendu</summary>
            <pre>{{ i['minutes'] }}</pre>
          </details>
        </section>
      </div>
    } @else if (page.value(); as d) {
      <div class="split">
        <section jpPanel="Suivi">
          @for (i of d['incidents']; track i.id) {
            <div [jpRow]="i.label" [detail]="i.title + ' · ' + i.company + ' · ' + (i.openedAt | moment)">
              <div class="actions">
                <span class="pill" [class]="i.state === 'open' ? 'rose' : 'green'">{{
                  i.state === 'open' ? 'Ouvert' : 'Clos'
                }}</span>
                <button class="btn small-btn" [jpAct]="() => show(i.id)">Ouvrir</button>
              </div>
            </div>
          } @empty {
            <p class="hint">Aucun incident.</p>
          }
          @if (d['suspects'].length) {
            <h3>À examiner</h3>
            @for (s of d['suspects']; track s.jobId) {
              <div
                [jpRow]="s.title + ' — ' + s.company"
                [detail]="'Déjà transmise, hors critères : ' + s.excluded.join(', ')"
              ></div>
            }
          }
        </section>
        <section jpPanel="Signaler">
          <label class="field"
            >Offre concernée<select
              [jpSelect]="jobs()"
              [value]="draft.jobId || d['suspects'][0]?.jobId || jobs()[0]?.[0] || ''"
              (valueChange)="draft.jobId = $event"
            ></select>
          </label>
          <label class="field">Type<select [jpSelect]="kinds()" [(value)]="draft.kind"></select></label>
          <label class="field"
            >Ce qui ne va pas (10 caractères minimum)<textarea
              rows="3"
              maxlength="1000"
              [(ngModel)]="draft.reason"
            ></textarea>
          </label>
          <p class="hint">
            Les envois de cette offre sont suspendus. Si la candidature est déjà partie, tous les envois du profil le
            sont.
          </p>
          <button class="btn primary" [jpAct]="report">Ouvrir l’incident</button>
        </section>
      </div>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Incidents {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly page = live(() => this.api.get('/api/incidents'));
  protected readonly current = signal<Payload | null>(null);
  protected readonly slots = signal<Payload | null>(null);
  protected readonly roles = ROLES;
  protected readonly traces: Record<string, [string, string]> = {
    matched: ['Respecté', 'green'],
    excluded: ['Non respecté', 'rose'],
    unknown: ['Inconnu', ''],
  };
  protected readonly actionStates: Record<string, [string, string]> = {
    proposed: ['À décider', 'amber'],
    approved: ['Approuvée', 'amber'],
    done: ['Terminée', 'green'],
    rejected: ['Refusée', 'rose'],
  };
  protected readonly targets = [
    ['analyst', 'Question à l’Analyste'],
    ['application', 'Question à Candidatures'],
    ['quality', 'Question à Qualité'],
    ['predictive', 'Question à Prédiction'],
  ] as const;

  protected readonly draft = { jobId: '', kind: 'mismatch', reason: '' };
  protected talk = { role: '', text: '' };
  protected plan = this.emptyPlan();
  protected closing = { text: '', accept: false };

  protected readonly jobs = computed(() =>
    this.store
      .jobs()
      .slice(0, 500)
      .map((j) => [j.id, j.title + ' — ' + j.company] as const),
  );
  protected readonly kinds = computed(() => Object.entries<string>(this.page.value()?.['kinds'] ?? {}));
  private last(kind: string): Payload | undefined {
    return this.current()?.['entries'].findLast((e: Payload) => e['kind'] === kind)?.payload;
  }
  protected readonly statements = computed(() => Object.entries<string>(this.last('meeting')?.['statements'] ?? {}));
  protected readonly simulation = computed(() => this.last('simulation'));
  protected readonly notes = computed((): Payload[] =>
    (this.current()?.['entries'] ?? []).filter((e: Payload) => ['note', 'answer'].includes(e['kind'])),
  );

  private emptyPlan() {
    return {
      title: '',
      due: inDays(7),
      criterion: '',
      minSalary: null as number | null,
      maxExperience: null as number | null,
    };
  }
  /** Une action à la fois : la suivante part de la version que la précédente a laissée. */
  private turn: Promise<unknown> = Promise.resolve();
  protected act(operation: string, body: Payload = {}): Promise<void> {
    const mine = this.turn.then(async () => {
      const i = this.current()!;
      const path = '/api/incidents/' + encodeURIComponent(i['id']) + '/' + operation;
      this.current.set(await this.api.post(path, { expectedVersion: i['version'], ...body }));
    });
    this.turn = mine.catch(() => undefined);
    return mine;
  }
  protected async show(id: string): Promise<void> {
    const incident = await this.api.get('/api/incidents/' + encodeURIComponent(id));
    this.slots.set(null);
    this.talk = { role: '', text: '' };
    this.plan = this.emptyPlan();
    this.closing = { text: '', accept: false };
    this.current.set(incident);
  }
  protected readonly back = async (): Promise<void> => {
    await this.page.reload();
    this.current.set(null);
  };
  protected readonly report = async (): Promise<void> => {
    if (!this.ui.confirm('Ouvrir l’incident et suspendre les envois concernés ?')) return;
    const jobId = this.draft.jobId || this.page.value()!['suspects'][0]?.jobId || this.jobs()[0]?.[0];
    const incident = await this.api.post('/api/incidents', { ...this.draft, jobId, confirm: true });
    Object.assign(this.draft, { jobId: '', reason: '' });
    await this.page.reload();
    await this.show(incident['id']);
  };
  protected readonly findSlots = async (): Promise<void> => {
    this.slots.set(await this.api.get('/api/incidents/' + encodeURIComponent(this.current()!['id']) + '/slots'));
  };
  protected async reserve(slot: Payload): Promise<void> {
    if (!this.ui.confirm('Réserver ce créneau dans ton agenda JobPilot ?')) return;
    await this.act('reserve', { start: slot['start'], end: slot['end'], confirm: true });
  }
  protected readonly meet = async (): Promise<void> => {
    if (this.ui.confirm('Réunir les agents concernés ?')) await this.act('meeting', { confirm: true });
  };
  protected readonly say = async (): Promise<void> => {
    await this.act('say', { text: this.talk.text, ...(this.talk.role ? { role: this.talk.role } : {}) });
    this.talk = { role: '', text: '' };
  };
  protected actionText(a: Payload): string {
    const change = a['change']
      ? ' · Critères : ' +
        Object.entries(a['change'])
          .map(([k, v]) => k + ' → ' + v)
          .join(', ')
      : '';
    return `${ROLES[a['owner']] ?? a['owner']} · avant le ${a['due']} · réussite : ${a['criterion']}${change}`;
  }
  protected async decide(label: string, actionId: string, decision: string, more: Payload = {}): Promise<void> {
    if (this.ui.confirm(label + ' ?')) await this.act('decide', { actionId, decision, confirm: true, ...more });
  }
  protected async finish(actionId: string): Promise<void> {
    const proof = this.ui.prompt('Quelle preuve montre que c’est fait ?');
    if (proof) await this.decide('Terminer', actionId, 'done', { proof });
  }
  protected readonly propose = async (): Promise<void> => {
    const { minSalary, maxExperience, ...rest } = this.plan;
    const criteria = {
      ...(minSalary === null ? {} : { minSalary }),
      ...(maxExperience === null ? {} : { maxExperience }),
    };
    await this.act('plan', {
      ...rest,
      owner: 'candidate',
      ...(Object.keys(criteria).length ? { change: { criteria } } : {}),
    });
    this.plan = this.emptyPlan();
  };
  protected readonly resolve = async (): Promise<void> => {
    if (!this.ui.confirm('Clôturer l’incident ? Aucun envoi n’est relancé automatiquement.')) return;
    await this.act('resolve', { resolution: this.closing.text, acceptUncaught: this.closing.accept, confirm: true });
  };
}
