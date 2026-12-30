import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { editable } from '../../core/editable';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { ROLES } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';
import { AgentEngine } from './agent-engine';

const TONES: Record<string, string> = {
  terminé: 'green',
  validé: 'green',
  'en cours': 'blue',
  échec: 'rose',
  interrompu: 'amber',
  'à vérifier': 'amber',
};

@Component({
  selector: 'jp-agents',
  imports: [KIT, AgentEngine],
  template: `
    <div
      jpHead="Agents & automatisations"
      desc="Prépare tes candidatures et analyse tes résultats depuis un seul tableau de bord."
    >
      <button class="btn" [jpAct]="reload">Actualiser</button>
      <button class="btn primary" [disabled]="busy()" [jpAct]="() => run('daily')">Exécuter le cycle</button>
    </div>
    @if (page.value(); as a) {
      <div class="grid-cards">
        <article
          jpMetric="Brouillons à vérifier"
          [value]="a['pending'] ?? '—'"
          note="Aucun envoi automatique"
          icon="▧"
        ></article>
        <article
          jpMetric="Offres classées"
          [value]="a['ranking']?.ranked ?? '—'"
          note="Dernière analyse enregistrée"
          icon="◎"
        ></article>
        <article
          jpMetric="Dernier cycle"
          [value]="a['lastDaily'] | day"
          [note]="a['running'] ? 'Agent en cours' : 'Exécution locale'"
          icon="◷"
        ></article>
        <article
          jpMetric="Planification"
          [value]="a['settings'].auto ? 'Active' : 'Arrêtée'"
          [note]="a['settings'].auto ? 'Toutes les ' + a['settings'].intervalHours + ' h' : 'À activer si souhaité'"
          icon="↻"
        ></article>
      </div>
      @if (a['running']) {
        <div jpNotice>
          {{ roles[a['running'].kind] ?? a['running'].kind }} en cours. Actualise pour suivre le résultat.
        </div>
      }
      <jp-agent-engine [inference]="a['inference'] ?? store.data()['inference']" [done]="reload" />
      <div class="settings-grid">
        <section jpPanel="Cycle et autorisations">
          <span controls class="pill" [class.blue]="a['settings'].auto">{{
            a['settings'].auto ? 'en cours' : 'arrêté'
          }}</span>
          <label class="check"
            ><input type="checkbox" [(ngModel)]="form().auto" /> Lancer automatiquement classement, brouillons,
            compétences et statistiques lorsque JobPilot fonctionne.</label
          >
          <div class="split">
            <label class="field"
              >Fréquence (heures)<input type="number" min="6" max="168" [(ngModel)]="form().intervalHours"
            /></label>
            <label class="field"
              >Brouillons maximum / cycle<input type="number" min="1" max="10" [(ngModel)]="form().maxDrafts"
            /></label>
          </div>
          <label class="field"
            >Indice minimum pour préparer un CV (20–100)<input
              type="number"
              min="20"
              max="100"
              [(ngModel)]="form().minScore"
          /></label>
          <label class="field"
            >Objectif de couverture des compétences (%)<input
              type="number"
              min="0"
              max="100"
              [(ngModel)]="form().targetCoverage"
          /></label>
          <p class="hint">
            Les offres atteignant cet objectif sont traitées en priorité. Ce n’est pas un score ATS garanti.
          </p>
          <div class="subsection">
            <h3>Reformulation OpenAI historique (mode léger uniquement)</h3>
            <label class="check"
              ><input type="checkbox" [disabled]="store.localInference()" [(ngModel)]="form().cloudReview" /> Autoriser
              OpenAI à recevoir le CV source et l’offre pour proposer une reformulation indépendante à vérifier. Les
              appels peuvent être facturés.</label
            >
            <label class="field"
              >Plafond d’appels automatiques par jour<input
                type="number"
                min="1"
                max="3"
                [(ngModel)]="form().cloudDailyLimit"
            /></label>
            <p class="hint">
              {{ a['cloud']?.used || 0 }} appel(s) tenté(s) aujourd’hui ·
              {{ a['cloud']?.available ? 'clé OpenAI configurée' : 'clé OpenAI à configurer dans Paramètres' }}. Les
              demandes manuelles ne sont pas incluses dans ce plafond.
            </p>
          </div>
          <p class="hint">Les agents locaux ne modifient aucun CV source et ne déposent aucune candidature.</p>
          <jp-conflict [form]="form" />
          <button class="btn primary" [jpAct]="save">Enregistrer</button>
        </section>
        <section jpPanel="Job Hunter">
          <span controls class="pill">{{ watch()['configured'] ? 'identifiants configurés' : 'à configurer' }}</span>
          <p>
            Exécute une recherche enregistrée, importe les annonces et ignore les doublons. Les recherches planifiées
            continuent depuis Veille.
          </p>
          <label class="field">Recherche à exécuter<select [jpSelect]="presets()" [(value)]="preset"></select></label>
          <div class="actions">
            <button
              class="btn primary"
              [disabled]="busy() || !watch()['configured'] || !presets().length"
              [jpAct]="() => run('hunter')"
            >
              Rechercher et importer
            </button>
            <button class="btn" jpNav="watch">Configurer la veille</button>
          </div>
          <p class="hint">
            Requêtes via les sources configurées, selon tes quotas et tes autorisations. Pas de scraping ni d’envoi de
            candidature.
          </p>
        </section>
      </div>
      <section jpPanel="Agents locaux">
        <div class="preset-grid">
          @for (x of agents(); track x['id']) {
            <div class="preset-card">
              <strong>{{ x['name'] }}</strong>
              <p class="small">{{ x['description'] }}</p>
              @if (x['capabilities']) {
                <p class="hint">Périmètre : {{ x['capabilities'].join(', ') }}</p>
              }
              <div class="actions">
                <button class="btn small-btn" [disabled]="busy()" [jpAct]="() => run(x['id'])">Exécuter</button>
              </div>
            </div>
          }
        </div>
      </section>
      <section jpPanel="Brouillons proposés" [flush]="true">
        @if (a['drafts'].length) {
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Offre</th>
                  <th>Profil source</th>
                  <th>Indice</th>
                  <th>Statut</th>
                  <th>Création</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (d of a['drafts'].slice(0, 40); track d.id) {
                  <tr>
                    <td>
                      <strong>{{ d.title }}</strong><span class="job-company">{{ d.company }}</span>
                    </td>
                    <td>
                      {{ d.profileLabel }}
                      @if (d.hasAI) {
                        <span class="job-company">Proposition IA disponible</span>
                      }
                    </td>
                    <td><span [jpScore]="d.index"></span></td>
                    <td>
                      <span class="pill" [class]="tones[d.status]">{{ d.status }}</span>
                    </td>
                    <td>{{ d.created | day }}</td>
                    <td>
                      <button class="btn small-btn" [jpAct]="() => dialogs.agentDraft(d.id, page.reload)">
                        Ouvrir
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div
            jpEmpty="Aucun brouillon proposé"
            desc="Ajoute des offres et un CV source, puis exécute CV Optimizer."
          ></div>
        }
      </section>
      <section jpPanel="Offres à prioriser" [flush]="true">
        @if (a['ranking']?.shortlist?.length) {
          @let r = a['ranking'];
          <p class="hint panel-body">
            Analyse du {{ r.date | moment }}{{ r.stale ? ' · Profil modifié : relancer le classement' : '' }} ·
            {{ r.atTarget ?? 0 }} offre(s) à l’objectif de {{ r.targetCoverage ?? 90 }}% · indice de mots-clés, pas une
            probabilité d’embauche. Les exigences non reconnues restent à vérifier.
          </p>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Offre</th>
                  <th>Meilleur profil</th>
                  <th>Indice</th>
                  <th>Compétences</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (x of r.shortlist.slice(0, 20); track x.jobId) {
                  <tr>
                    <td>
                      <strong>{{ x.title }}</strong><span class="job-company">{{ x.company }} · {{ x.location }}</span>
                    </td>
                    <td>{{ x.profileLabel }}</td>
                    <td><span [jpScore]="x.index"></span></td>
                    <td>
                      {{ x.coverage ?? 0 }}% CV ·
                      {{
                        x.profileCoverage !== null && x.profileCoverage !== undefined
                          ? x.profileCoverage + '% profil déclaré · '
                          : ''
                      }}{{ x.matched.length }} en commun / {{ x.gaps.length }} à vérifier
                      @if (x.limited) {
                        <span class="job-company">Descriptif manquant</span>
                      }
                    </td>
                    <td><button class="btn small-btn" [jpAct]="() => dialogs.job(x.jobId)">Ouvrir l’offre</button></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div jpEmpty="Pas encore de classement" desc="Exécute Job Analyst ou un cycle complet."></div>
        }
      </section>
      @if (a['mail']; as m) {
        <section jpPanel="Mail Analyst">
          <p>
            {{ m.messages }} message(s) · {{ m.relevant }} lié(s) potentiellement au recrutement ·
            {{ m.unlinked }} association(s) à vérifier · {{ m.alertLinks }} lien(s) d’offres dans les aperçus.
          </p>
          <button class="btn primary" jpNav="mail">Examiner les messages</button>
        </section>
      }
      @if (a['skills']; as s) {
        <section jpPanel="Compétences & certifications">
          <p class="hint">
            Analyse de {{ s.total }} offre(s) pour le CV {{ s.profileLabel }}. Compétences non retrouvées :
            {{ (s.hasProfileData ?? s.hasCv) ? missing().length : 'CV vide' }}.
          </p>
          <div class="chips">
            @for (x of missing().slice(0, 8); track x['skill']) {
              <span class="pill amber">{{ x['skill'] }} · {{ x['count'] }}</span>
            }
          </div>
          @for (c of s.certifications.slice(0, 4); track c.name) {
            <div
              [jpRow]="c.name"
              [detail]="c.directCount + ' mention(s) · ' + c.relatedCount + ' offre(s) liées'"
            ></div>
          }
          <button class="btn primary" jpNav="certifications">Ouvrir le centre de certifications</button>
        </section>
      }
      @if (a['performance']; as p) {
        <section jpPanel="Résultats enregistrés">
          <div class="grid-cards">
            <article jpMetric="Candidatures" [value]="p.applied ?? '—'" note="Dépôts enregistrés" icon="↗"></article>
            <article jpMetric="Réponses" [value]="p.responded ?? '—'" note="Statuts actuels" icon="✉"></article>
            <article
              jpMetric="Taux de réponse"
              [value]="p.responseRate === null ? '—' : p.responseRate + ' %'"
              note="Indicateur descriptif"
              icon="◫"
            ></article>
            <article jpMetric="Relances dues" [value]="p.due ?? '—'" note="À vérifier" icon="◷"></article>
          </div>
          <ul>
            @for (x of p.suggestions; track $index) {
              <li>{{ x }}</li>
            }
          </ul>
          <p class="hint">{{ p.method }}</p>
        </section>
      }
      <section jpPanel="Journal d’exécution" [flush]="true">
        @if (a['logs'].length) {
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Agent</th>
                  <th>Déclencheur</th>
                  <th>Début</th>
                  <th>État</th>
                  <th>Détail</th>
                </tr>
              </thead>
              <tbody>
                @for (l of a['logs']; track $index) {
                  <tr>
                    <td>{{ nameOf(l.kind) }}</td>
                    <td>{{ l.trigger }}</td>
                    <td>{{ l.started | moment }}</td>
                    <td>
                      <span class="pill" [class]="tones[l.status]">{{ l.status }}</span>
                    </td>
                    <td>{{ l.error || '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div jpEmpty="Journal vide" desc="Les exécutions manuelles et planifiées apparaîtront ici."></div>
        }
      </section>
      <section jpPanel="Dialogue sécurisé">
        <label class="field"
          >Agent reporting<input maxlength="240" placeholder="Ex. combien de candidatures" [(ngModel)]="question"
        /></label>
        <div class="actions">
          @for (q of questions; track q) {
            <button class="btn small-btn" type="button" (click)="question.set(q)">{{ q }}</button>
          }
        </div>
        <button class="btn primary" [jpAct]="ask">Demander</button>
        <pre class="wrap" aria-live="polite">{{ answer() }}</pre>
      </section>
      <section jpPanel="Autres agents">
        <div class="actions">
          <button class="btn primary" jpNav="interviews">Préparer un entretien</button>
          <button class="btn primary" jpNav="negotiation">Comparer mes propositions</button>
          <button class="btn primary" jpNav="queue">Ouvrir la file des agents</button>
        </div>
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Agents {
  protected readonly roles = ROLES;
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly router = inject(Router);
  protected readonly store = inject(Store);
  protected readonly dialogs = inject(Dialogs);
  protected readonly tones = TONES;
  protected readonly questions = [
    'rapport',
    'offres trouvées',
    'nombre de candidatures',
    'nombre d’entretiens',
    'nombre de mails',
    'état des agents',
  ];
  protected readonly page = live(() => this.api.get('/api/agents/status'));
  protected readonly question = signal('');
  protected readonly answer = signal('');

  protected readonly busy = computed(() => !this.page.value() || !!this.page.value()!['running']);
  protected readonly watch = computed((): Payload => this.store.data()['watch']);
  protected readonly presets = computed(() =>
    (this.watch()['presets'] ?? []).map(
      (p: Payload) => [p['id'], p['label'] + (p['auto'] ? ' · planifiée' : '')] as const,
    ),
  );
  protected readonly preset = linkedSignal<string>(() => this.watch()['id'] ?? '');
  protected readonly agents = computed((): Payload[] =>
    (this.page.value()?.['agents'] ?? []).filter((x: Payload) => !x['external'] && x['id'] !== 'daily'),
  );
  protected readonly missing = computed((): Payload[] =>
    (this.page.value()?.['skills']?.skills ?? []).filter((s: Payload) => s['present'] === false),
  );
  protected readonly form = editable(() => {
    const s: Payload = this.page.value()?.['settings'] ?? {};
    return {
      auto: !!s['auto'],
      intervalHours: s['intervalHours'] as number,
      maxDrafts: s['maxDrafts'] as number,
      minScore: s['minScore'] as number,
      targetCoverage: (s['targetCoverage'] ?? 90) as number,
      cloudReview: !!s['cloudReview'],
      cloudDailyLimit: (s['cloudDailyLimit'] || 1) as number,
    };
  });
  protected nameOf(kind: string): string {
    return this.page.value()?.['agents'].find((x: Payload) => x['id'] === kind)?.name ?? kind;
  }

  protected readonly reload = async (): Promise<void> => {
    await this.store.refresh();
    await this.page.reload();
  };
  protected async run(agent: string): Promise<void> {
    const hunter = agent === 'hunter';
    const question =
      'Lancer les sources configurées et importer les nouvelles annonces ? Seuls les critères de recherche sont communiqués.';
    if (hunter && !this.ui.confirm(question)) return;
    const d = await this.api.post('/api/queue/tasks', {
      agent,
      presetId: hunter ? this.preset() : undefined,
      confirm: hunter,
    });
    await this.router.navigate(['queue']);
    this.ui.toast(d['duplicate'] ? 'Tâche déjà présente dans la file.' : 'Tâche enregistrée dans la file.');
  }
  protected readonly save = async (): Promise<void> => {
    const f = this.form();
    const before = this.page.value()!['settings'];
    const more = f.cloudReview && (!before.cloudReview || f.cloudDailyLimit > before.cloudDailyLimit);
    const question =
      'Autoriser les reformulations automatiques par OpenAI avec ce plafond quotidien ? Le CV source et l’offre seront transmis au fournisseur et les appels peuvent être facturés.';
    if (more && !this.ui.confirm(question)) return;
    await this.form.save((v) => this.api.post('/api/agents/config', { ...v, cloudConsent: v.cloudReview }));
    await this.page.reload();
    this.ui.toast('Planification enregistrée.');
  };
  protected readonly ask = async (): Promise<void> => {
    if (!this.question().trim()) throw new Error('Saisis une commande Reporting.');
    const d = await this.api.post('/api/agents/message', { role: 'reporting', message: this.question().trim() });
    const result = d['result'];
    this.answer.set(
      !d['accepted'] ? d['message'] : typeof result === 'string' ? result : JSON.stringify(result, null, 2),
    );
  };
}
