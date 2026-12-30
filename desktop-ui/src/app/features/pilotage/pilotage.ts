import { Component, computed, inject } from '@angular/core';
import { trackingCsv } from '../../../../../public/tracking-export.mjs';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { editable } from '../../core/editable';
import { Files } from '../../core/files';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { CODES } from '../../shared/agent-labels';
import { KIT } from '../../shared/kit';

const totals = (x: Payload): string =>
  `${x['submitted']} envois · ${x['interviews']} entretiens (${x['interviewRate'] ?? '—'} %) · ${x['offers']} offres (${x['offerRate'] ?? '—'} %)${
    x['smallSample'] ? ' · Échantillon faible' : ''
  } · délai médian ${x['medianDays'] ?? '—'} j (n=${x['delaySample']})`;

@Component({
  selector: 'jp-pilotage',
  imports: [KIT],
  template: `
    <div jpHead="Centre de pilotage" desc="Prise en main, suivi, alertes et capacité de ta machine.">
      <button class="btn" [jpAct]="page.reload">Actualiser</button>
    </div>
    @if (page.value(); as r) {
      <section class="aurora-report-grid" aria-label="Indicateurs du suivi filtré">
        @for (kpi of kpis(); track kpi[0]) {
          <article [jpKpi]="kpi[0]" [value]="kpi[1]"></article>
        }
      </section>
      <div class="aurora-actions report-links">
        <button class="btn small-btn" jpNav="agents">Dialogue Reporting</button>
        <button class="btn small-btn" jpNav="room">Salle des agents</button>
        <button class="btn small-btn" jpNav="notifications">Notifications</button>
        <button class="btn small-btn" jpNav="queue">File des tâches</button>
      </div>
      <section [jpPanel]="r['onboarded'] ? 'Configuration initiale enregistrée' : 'Démarrer JobPilot'">
        <div jpNotice>
          Le mode règles ne nécessite aucun GPU, aucune clé ni aucun abonnement IA. Les connexions aux sites et aux
          mails restent séparées.
        </div>
        <div class="split">
          <label class="field">Nom<input [(ngModel)]="start().name" /></label>
          <label class="field">Nom du premier profil<input [(ngModel)]="start().label" /></label>
          <label class="field">Métier<input [(ngModel)]="start().headline" /></label>
          <label class="field">Zone<input [(ngModel)]="start().location" /></label>
        </div>
        <label class="field">Moteur<select [jpSelect]="modes" [(value)]="start().mode"></select></label>
        <jp-conflict [form]="start" />
        <button class="btn primary" [jpAct]="onboard">Enregistrer et commencer</button>
        <h3>Checklist</h3>
        <div class="stack">
          @for (item of checklist(); track item.screen) {
            <p>
              {{ item.done ? '✓' : '○' }} {{ item.text }}
              <button class="btn small-btn" [jpNav]="item.screen">{{ item.label }}</button>
            </p>
          }
        </div>
      </section>
      <section jpPanel="Alertes emploi reçues">
        <div jpNotice>
          Uniquement les liens reconnus dans les aperçus des messages déjà synchronisés. Aucun clic, import ou dépôt
          automatique. Qualifié signifie contrôlé par toi.
        </div>
        <button class="btn small-btn" jpNav="mail">Messagerie</button>
        @for (alert of r['alerts']; track alert.id) {
          <div class="task-card">
            <div>
              <a [href]="alert.url | safe" target="_blank" rel="noopener noreferrer">{{ alert.url }}</a>
              <p class="small">
                {{ alert.provider }} · {{ alert.received }} · {{ alert.occurrences }} occurrence(s) ·
                {{ alertStates[alert.status] }}
              </p>
            </div>
            <div class="actions">
              <button class="btn small-btn" [jpAct]="() => qualify(alert.id, 'qualified')">Qualifier</button>
              <button class="btn small-btn" [jpAct]="() => qualify(alert.id, 'ignored')">Ignorer</button>
              <button class="btn small-btn" [jpAct]="() => qualify(alert.id, 'pending')">Réouvrir</button>
            </div>
          </div>
        } @empty {
          <p>Aucun lien reconnu dans les alertes synchronisées.</p>
        }
      </section>
      <section jpPanel="Suivi et performance">
        <div jpNotice>{{ r['tracking'].notes }}</div>
        <div class="split">
          @for (f of filterFields; track f[0]) {
            <label class="field"
              >{{ f[1]
              }}<select [jpSelect]="r['tracking'].options[f[0]]" blank="Tous" [(value)]="filters[f[0]]"></select
            ></label>
          }
          <label class="field">Du<input type="date" [(ngModel)]="filters['from']" /></label>
          <label class="field">Au<input type="date" [(ngModel)]="filters['to']" /></label>
        </div>
        <div class="actions">
          <button class="btn primary" [jpAct]="page.reload">Filtrer</button>
          <button class="btn" [jpAct]="exportCsv">Exporter les résultats CSV</button>
        </div>
        <h3>{{ r['tracking'].totals.total }} dossiers / offres</h3>
        <p>{{ totals(r['tracking'].totals) }}</p>
        @for (group of groups(); track group.title) {
          <h3>{{ group.title }}</h3>
          @for (line of group.rows; track line.label) {
            <p>
              <strong>{{ line.label }}</strong> — {{ totals(line) }}
            </p>
          }
        }
        <h3>Motifs de refus déclarés</h3>
        @for (reason of r['tracking'].reasons; track reason.label) {
          <p>{{ reason.label }} : {{ reason.count }}</p>
        } @empty {
          <p>Non renseignés.</p>
        }
        <h3>Résultats</h3>
        @for (line of r['tracking'].rows; track line.id) {
          <div
            [jpRow]="line.title"
            [detail]="line.company + ' · ' + line.status + ' · ' + (line.date || 'Date inconnue')"
          >
            <div class="actions">
              <button class="btn small-btn" [jpAct]="() => dialogs.job(line.id)">Ouvrir</button>
              <button class="btn small-btn" [jpAct]="() => declareOutcome(line.id)">Canal / motif</button>
            </div>
          </div>
        }
      </section>
      <section jpPanel="Diagnostic et benchmark local">
        @let h = r['hardware'];
        @let b = r['benchmark'];
        <p>
          {{ h.platform }} / {{ h.arch }} · {{ h.cores }} cœurs · {{ h.availableGiB }} / {{ h.totalGiB }} Gio RAM ·
          disque {{ h.diskFreeGiB ?? 'inconnu' }} Gio
        </p>
        <p>
          GPU : {{ h.gpu }} · Node {{ h.runtime.node }} · SQLite intégré · Playwright
          {{ h.runtime.browser ? 'installé' : 'non installé' }}
        </p>
        <p>
          Préréglage conseillé : <strong>{{ h.presets[h.suggested]?.label }}</strong> (CPU / RAM, benchmark règles si
          terminé).
        </p>
        <button class="btn small-btn" jpNav="agents">Choisir un préréglage</button>
        <div jpNotice>
          Test facultatif du moteur de règles sur données fictives. Aucun téléchargement, aucun coût, aucun modèle ni
          test GPU.
        </div>
        <p>
          État : {{ codes[b.state] ?? b.state }} · {{ b.completed ?? 0 }} / {{ b.count ?? 0 }}
          @if (b.elapsedMs !== null && b.elapsedMs !== undefined) {
            · {{ b.elapsedMs }} ms · {{ b.msPerAnalysis ?? '—' }} ms/analyse · RSS max {{ b.peakRssMiB }} Mio
          }
        </p>
        <div class="actions">
          <button class="btn primary" [disabled]="b.state === 'running'" [jpAct]="benchmark">
            Lancer le benchmark
          </button>
          <button class="btn" [disabled]="b.state !== 'running'" [jpAct]="stopBenchmark">Arrêter</button>
          <button class="btn" [jpAct]="page.reload">Actualiser</button>
        </div>
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Pilotage {
  protected readonly codes = CODES;
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly files = inject(Files);
  private readonly store = inject(Store);
  protected readonly dialogs = inject(Dialogs);
  protected readonly totals = totals;

  protected readonly filters: Record<string, string> = {
    category: '',
    company: '',
    channel: '',
    profile: '',
    version: '',
    status: '',
    from: '',
    to: '',
  };
  protected readonly page = live(() => this.api.post('/api/pilotage', this.filters));
  protected readonly start = editable(() => {
    const p = this.store.profile();
    return {
      name: p.name,
      label: p.label,
      headline: p['headline'] || '',
      location: p['location'] || '',
      mode: 'rules',
    };
  });
  protected readonly modes = [
    ['rules', 'Règles locales (sans coût IA)'],
    ['keep', 'Conserver le moteur configuré / choisir Ollama dans Agents'],
  ] as const;
  protected readonly alertStates: Record<string, string> = {
    pending: 'À qualifier',
    qualified: 'Qualifié',
    ignored: 'Ignoré',
  };
  protected readonly filterFields = [
    ['category', 'Métier'],
    ['company', 'Entreprise'],
    ['channel', 'Canal'],
    ['profile', 'Profil (ID)'],
    ['version', 'Version CV'],
    ['status', 'Statut'],
  ] as const;

  protected readonly kpis = computed((): [string, string | number | null][] => {
    const t = this.page.value()!['tracking'].totals;
    return [
      ['Dossiers / offres', t.total],
      ['Envois', t.submitted],
      ['Entretiens', t.interviews],
      ['Offres reçues', t.offers],
      ['Taux d’entretien', t.interviewRate === null ? null : t.interviewRate + ' %'],
      ['Délai médian', t.medianDays === null ? null : t.medianDays + ' j'],
    ];
  });
  protected readonly groups = computed(() => {
    const t = this.page.value()!['tracking'];
    return [
      { title: 'Par canal', rows: t.byChannel },
      { title: 'Par profil', rows: t.byProfile },
      { title: 'Tendance par mois', rows: t.byMonth },
    ];
  });
  protected readonly checklist = computed(() => {
    const p = this.store.profile();
    return [
      { done: !!p.cv?.trim(), text: 'Ajouter un CV', label: 'CV', screen: 'cv' },
      {
        done: !!p['candidate']?.skills?.length,
        text: 'Définir compétences et critères',
        label: 'Profil',
        screen: 'candidate',
      },
      { done: false, text: 'Lancer une recherche', label: 'Veille', screen: 'watch' },
      { done: false, text: 'Configurer une messagerie si souhaité', label: 'Paramètres', screen: 'settings' },
      { done: false, text: 'Suivre et valider les actions', label: 'Candidatures', screen: 'pipeline' },
    ];
  });

  protected readonly onboard = async (): Promise<void> => {
    const p = this.store.profile();
    await this.start.save((f) =>
      this.api.post('/api/onboarding', { confirm: true, profileId: p.id, expectedVersion: p.version, ...f }),
    );
    await this.store.refresh();
    await this.page.reload();
    this.ui.toast('Configuration enregistrée.');
  };
  protected async qualify(id: string, status: string): Promise<void> {
    await this.api.post('/api/watch/alerts', { id, status });
    await this.page.reload();
  }
  protected readonly exportCsv = (): void =>
    this.files.save(
      'jobpilot-suivi.csv',
      '\ufeff' + trackingCsv(this.page.value()!['tracking'].rows),
      'text/csv;charset=utf-8',
    );
  protected async declareOutcome(id: string): Promise<void> {
    const job = this.store.job(id);
    const channel = this.ui.prompt(
      'Canal de candidature déclaré (ex. portail, mail, réseau) :',
      job?.['applicationChannel'] || '',
    );
    if (channel === null) return;
    const reason = this.ui.prompt('Motif de refus déclaré, si connu :', job?.['outcomeReason'] || '');
    if (reason === null) return;
    await this.store.updateJob(id, { applicationChannel: channel, outcomeReason: reason });
    await this.page.reload();
  }
  protected readonly benchmark = async (): Promise<void> => {
    if (!this.ui.confirm('Lancer le test synthétique local sans frais ?')) return;
    await this.api.post('/api/hardware/benchmark', { confirm: true, count: 2000 });
    await this.page.reload();
  };
  protected readonly stopBenchmark = async (): Promise<void> => {
    await this.api.delete('/api/hardware/benchmark');
    await this.page.reload();
  };
}
