import { Component, computed, inject, Injectable, signal } from '@angular/core';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { editable } from '../../core/editable';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';
import { ConflictList } from './conflicts';
import { OfferOrigin } from './offer-parts';
import { Portals } from './offer-tools';
import { WatchSources } from './watch-sources';

/** Résultats de la dernière recherche manuelle, gardés en changeant d'écran. */
@Injectable({ providedIn: 'root' })
export class WatchResults {
  readonly value = signal<Payload | null>(null);
}

const LOSE = 'Perdre les modifications non enregistrées de la recherche ?';
const PAGINATION: Record<string, string> = {
  followed: 'page suivante suivie',
  rejected: 'pagination non sûre ignorée',
  unavailable: 'aucune page suivante explicite',
  budget: 'budget atteint',
  'not-needed': 'sans pagination',
};

@Component({
  selector: 'jp-watch-new',
  imports: [KIT],
  template: `
    <div jpDialogHead="Créer une recherche" desc="Enregistre une recherche indépendante par métier."></div>
    <div class="dialog-body stack">
      <label class="field">Nom de la recherche *<input placeholder="DBA Oracle" [(ngModel)]="form.label" /></label>
      <label class="field">Mots-clés<input placeholder="Oracle DBA SQL" [(ngModel)]="form.keywords" /></label>
      <label class="field">Lieu<input placeholder="Île-de-France" [(ngModel)]="form.location" /></label>
      <button class="btn primary" [jpAct]="create">Créer</button>
    </div>
  `,
})
export class WatchNew {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  private readonly results = inject(WatchResults);
  protected readonly form = { label: '', keywords: '', location: '' };
  protected readonly create = async (): Promise<void> => {
    await this.api.post('/api/watch/config', { create: true, ...this.form, auto: false });
    this.results.value.set(null);
    this.ui.close();
    await this.store.refresh();
    this.ui.toast('Recherche créée.');
  };
}

@Component({
  selector: 'jp-watch',
  imports: [KIT, ConflictList, OfferOrigin, WatchSources],
  template: `
    @let w = watch();
    <div jpHead="Veille & recherche" desc="Recherche des annonces et enregistre celles qui correspondent à ton projet.">
      <button class="btn primary" [jpAct]="create">+ Recherche enregistrée</button>
      <button class="btn" type="button" (click)="ui.open(portals)">Portails d’emploi</button>
      <button class="btn" jpNav="jobs">Voir ma base</button>
    </div>
    <section jpPanel="Mes recherches">
      <div class="preset-grid">
        @for (p of presets(); track p['id']) {
          <div class="preset-card" [class.selected]="p['id'] === w['id']">
            <div class="status-row">
              <strong>{{ p['label'] || 'Recherche principale' }}</strong>
              <span class="pill" [class.green]="p['auto']">{{ p['auto'] ? 'Planifiée' : 'Manuelle' }}</span>
            </div>
            <p class="small">{{ p['keywords'] || 'Mots-clés à définir' }} · {{ p['location'] || 'France' }}</p>
            <p class="hint">
              {{ p['lastRun'] ? 'Dernière exécution : ' + (p['lastRun'] | day) : 'Jamais exécutée' }}
              {{ p['lastResult']?.added !== undefined ? ' · ' + p['lastResult'].added + ' ajoutées' : '' }}
              {{ p['lastError'] ? ' · Erreur enregistrée' : '' }}
            </p>
            <div class="actions">
              @if (p['id'] === w['id']) {
                <span class="pill blue">Sélectionnée</span>
              } @else {
                <button class="btn small-btn" [jpAct]="() => select(p['id'])">Ouvrir</button>
              }
              @if (presets().length > 1) {
                <button class="btn small-btn danger" [jpAct]="() => remove(p['id'])">Supprimer</button>
              }
            </div>
          </div>
        }
      </div>
    </section>
    <div class="grid-cards">
      <article
        jpMetric="Dernière recherche"
        [value]="w['lastRun'] | day"
        [note]="w['lastRun'] ? (w['lastRun'] | moment) : 'Jamais exécutée'"
        icon="⌕"
      ></article>
      <article
        jpMetric="Dernières annonces"
        [value]="w['lastResult']?.found ?? 0"
        note="Résultats de la dernière requête"
        icon="◫"
      ></article>
      <article
        jpMetric="Nouvelles offres"
        [value]="w['lastResult']?.added ?? 0"
        note="Dernier import planifié"
        icon="+"
      ></article>
      <article
        jpMetric="Recherches planifiées"
        [value]="planned()"
        [note]="presets().length + ' recherche(s) enregistrée(s)'"
        icon="◷"
      ></article>
    </div>
    @if (w['lastError']) {
      <div jpNotice="warn">{{ w['lastError'] }}</div>
    }
    @for (p of w['pauses'] ?? []; track p.provider) {
      <div jpNotice="warn">
        @if (p.until) {
          {{ p.name ?? p.provider }} en pause jusqu’au {{ p.until | moment }} : {{ p.reason }} Les autres sources
          continuent.
        } @else {
          {{ p.name ?? p.provider }} : accès refusé le {{ p.since | moment }}. {{ p.reason }} JobPilot ne redemande rien
          tant que tu n’as pas vérifié la clé ou l’accès. Les autres sources continuent.
        }
        @if (p.liftable) {
          <button class="btn small-btn" [jpAct]="() => reopen(p)">J’ai vérifié, réactiver</button>
        }
      </div>
    }
    <section jpPanel="Recherche France Travail, Adzuna & sites carrières">
      <span controls class="pill" [class]="w['configured'] ? 'green' : 'amber'">{{
        w['configured'] ? 'Sources configurées' : 'À configurer'
      }}</span>
      <label class="field">Nom de la recherche<input placeholder="Ex. DBA Oracle" [(ngModel)]="form().label" /></label>
      <label class="field">Mots-clés<input placeholder="Support applicatif SQL" [(ngModel)]="form().keywords" /></label>
      <label class="field"
        >Lieu (facultatif)<input placeholder="Île-de-France, Paris, France" [(ngModel)]="form().location"
      /></label>
      <p class="hint">
        France Travail : région Île-de-France ou lieu libre (ville filtrée dans les résultats renvoyés). Autres sources
        : recherche selon leur couverture.
      </p>
      <div class="split">
        <label class="field"
          >Annonces des derniers jours<select [jpSelect]="['1', '3', '7', '14', '30']" [(value)]="form().days"></select
        ></label>
        <label class="field"
          >Pages par recherche<select
            [jpSelect]="[
              ['1', '1 page'],
              ['2', '2 pages'],
            ]"
            [(value)]="form().pages"
          ></select
        ></label>
        <label class="field"
          >Expérience exigée maximale (ans)<input
            type="number"
            min="0"
            max="50"
            placeholder="Sans limite"
            [(ngModel)]="form().maxExperience"
        /></label>
        <label class="field"
          >Salaire annuel brut minimum (€)<input
            type="number"
            min="0"
            max="500000"
            placeholder="Sans limite"
            [(ngModel)]="form().minSalary"
        /></label>
      </div>
      <label class="field"
        >Contrat souhaité<select [jpSelect]="contracts" blank="Tous contrats" [(value)]="form().contract"></select
      ></label>
      <label class="check"><input type="checkbox" [(ngModel)]="form().remote" /> Télétravail ou hybride</label>
      <label class="check"
        ><input type="checkbox" [(ngModel)]="form().strictUnknown" /> Exclure aussi les offres dont les critères
        demandés ne sont pas vérifiables</label
      >
      <p class="hint">
        Les critères non renseignés restent à vérifier par défaut. Les offres sans date de publication ne sont pas
        garanties récentes. Les résultats de l’API peuvent être des extraits : vérifie le contrat, l’expérience et les
        conditions sur l’annonce.
      </p>
      <label class="check"
        ><input type="checkbox" [(ngModel)]="form().auto" /> Collecter et importer automatiquement les nouvelles offres
        tant que JobPilot fonctionne.</label
      >
      <label class="field"
        >Fréquence (heures, pour cette recherche)<select
          [jpSelect]="['12', '24', '48', '168']"
          [(value)]="form().intervalHours"
        ></select>
      </label>
      <details [open]="!adzuna()">
        <summary>Accès Adzuna {{ adzuna() ? '(enregistré)' : '' }}</summary>
        <p>
          Crée ton accès sur
          <a href="https://developer.adzuna.com/" target="_blank" rel="noopener noreferrer">Adzuna Developer</a>.
          Vérifie les quotas de ton compte.
        </p>
        <div class="split">
          <label class="field"
            >App ID<input
              type="password"
              autocomplete="off"
              [placeholder]="adzuna() ? 'Enregistré (non affiché)' : 'App ID'"
              [(ngModel)]="keys.appId"
          /></label>
          <label class="field"
            >App Key<input
              type="password"
              autocomplete="off"
              [placeholder]="adzuna() ? 'Enregistrée (non affichée)' : 'App Key'"
              [(ngModel)]="keys.appKey"
          /></label>
        </div>
      </details>
      <div class="actions">
        <jp-conflict [form]="form" />
        <button class="btn primary" [jpAct]="search">Rechercher maintenant</button>
        <button class="btn" [jpAct]="save">Enregistrer</button>
        @if (adzuna()) {
          <button class="btn danger" [jpAct]="removeAdzuna">Retirer Adzuna</button>
        }
      </div>
      <p class="hint">
        Les clés sont chiffrées en local. Aucun CV, mail ou identifiant personnel n’est envoyé à Adzuna. Seuls les
        critères de recherche le sont.
      </p>
    </section>
    @if (results.value(); as r) {
      @if (r['conflicts']) {
        <section jpPanel="Conflits d’identification"><jp-conflict-list [rows]="r['conflictDetails'] ?? []" /></section>
      }
      <section jpPanel="Résultats de la recherche">
        @if (rows().length) {
          <p class="hint">
            {{ rows().length }} annonces affichées · {{ r['total'] }} résultat(s) signalé(s) par les sources avant
            filtrage. Doublons de recherche : {{ r['duplicates'] || 0 }} · Exclusions : {{ r['rejected'] || 0 }}. Le
            total des sources peut inclure des doublons.
          </p>
        }
        @for (s of r['sources'] ?? []; track s.name) {
          <div [jpNotice]="s.error || s.partialError ? 'warn' : 'green'">{{ sourceText(s) }}</div>
        }
        @if (rows().length) {
          <div class="actions">
            <button class="btn" type="button" (click)="selectAll()">Tout sélectionner</button>
            <button class="btn primary" [jpAct]="importPicked">Importer la sélection</button>
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Choix</th>
                  <th>Annonce</th>
                  <th>Lieu</th>
                  <th>Publication</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                @for (j of rows(); track $index) {
                  <tr>
                    <td>
                      <input
                        type="checkbox"
                        [attr.aria-label]="'Sélectionner ' + j['title']"
                        [(ngModel)]="picked[$index]"
                      />
                    </td>
                    <td>
                      <a class="job-title" target="_blank" rel="noopener noreferrer" [href]="j['url'] | safe">{{
                        j['title']
                      }}</a>
                      <span class="job-company">{{ j['company'] }} · {{ j['contract'] || 'Contrat à vérifier' }}</span>
                      <span class="small">{{ j['description'].slice(0, 200) }}</span>
                      @if (j['selectionUnknown']?.length) {
                        <span class="job-company">À vérifier : {{ j['selectionUnknown'].join(', ') }}</span>
                      }
                      <jp-offer-origin [offer]="j" />
                    </td>
                    <td>{{ j['location'] }}</td>
                    <td>{{ j['published'] | day }}</td>
                    <td>{{ j['source'] }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div jpEmpty="Aucune annonce trouvée" desc="Essaie d’autres mots-clés ou élargis la période."></div>
        }
      </section>
    } @else {
      <section
        [jpPanel]="w['lastResult']?.sources?.length ? 'Bilan de la dernière recherche' : 'Résultats de la recherche'"
      >
        @for (s of w['lastResult']?.sources ?? []; track s.name) {
          <div [jpNotice]="s.error || s.partialError ? 'warn' : 'green'">{{ sourceText(s) }}</div>
        } @empty {
          <div
            jpEmpty="Prêt pour la veille"
            desc="Sélectionne les sites autorisés ou configure les API facultatives, puis lance ta recherche."
          ></div>
        }
      </section>
    }
    <section jpPanel="Sites à ouvrir toi-même">
      <p>
        Ces sites n’autorisent pas la lecture automatisée. Ta recherche s’ouvre dans ton navigateur ; ajoute ensuite les
        offres utiles avec « Ajouter une offre ».
      </p>
      <div class="actions">
        @for (s of w['assisted'] ?? []; track s.id) {
          <a class="btn" target="_blank" rel="noopener noreferrer" [href]="s.url | safe">{{ s.name }}</a>
        } @empty {
          <p class="hint">Renseigne des mots-clés, puis enregistre la recherche.</p>
        }
      </div>
    </section>
    <jp-watch-sources />
    <section jpPanel="Alertes reçues par mail">
      <p>
        Dans Messagerie, ouvre une alerte d’emploi pour extraire les liens compatibles. Ajoute les offres utiles en
        renseignant leur intitulé et leur entreprise ; aucun lien n’est ouvert automatiquement.
      </p>
      <button class="btn" jpNav="mail">Ouvrir la messagerie</button>
    </section>
  `,
})
export class Watch {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly dialogs = inject(Dialogs);
  protected readonly ui = inject(Ui);
  protected readonly results = inject(WatchResults);
  protected readonly portals = Portals;
  protected readonly contracts = ['CDI', 'CDD', 'Alternance', 'Stage', 'Intérim', 'Freelance'];
  protected readonly keys = { appId: '', appKey: '' };
  protected picked: Record<number, boolean> = {};

  protected readonly watch = computed((): Payload => this.store.data()['watch']);
  protected readonly presets = computed((): Payload[] => this.watch()['presets'] || [this.watch()]);
  protected readonly planned = computed(() => this.presets().filter((p) => p['auto']).length);
  protected readonly adzuna = computed(() => this.watch()['adzunaConfigured'] ?? this.watch()['configured']);
  protected readonly rows = computed((): Payload[] => this.results.value()?.['results'] ?? []);
  protected readonly form = editable(() => {
    const w = this.watch();
    return {
      label: (w['label'] || 'Recherche principale') as string,
      keywords: w['keywords'] as string,
      location: w['location'] as string,
      days: String(w['days']),
      pages: String(w['pages']),
      auto: !!w['auto'],
      intervalHours: String(w['intervalHours']),
      maxExperience: (w['maxExperience'] ?? null) as number | null,
      minSalary: (w['minSalary'] ?? null) as number | null,
      contract: (w['contract'] || '') as string,
      remote: !!w['remote'],
      strictUnknown: !!w['strictUnknown'],
    };
  });

  private mayLeave(): boolean {
    return !(this.form.changed() || this.keys.appId || this.keys.appKey) || this.ui.confirm(LOSE);
  }
  private async saveForm(): Promise<Payload> {
    const saved = await this.form.save((f) =>
      this.api.post('/api/watch/config', {
        ...f,
        ...this.keys,
        id: this.watch()['id'],
        days: Number(f.days),
        pages: Number(f.pages),
        intervalHours: Number(f.intervalHours),
        maxExperience: f.maxExperience ?? '',
        minSalary: f.minSalary ?? '',
      }),
    );
    Object.assign(this.keys, { appId: '', appKey: '' });
    return saved;
  }
  protected readonly create = (): void => {
    if (this.mayLeave()) this.ui.open(WatchNew);
  };
  protected async select(id: string): Promise<void> {
    if (!this.mayLeave()) return;
    await this.api.post('/api/watch/select', { id });
    this.results.value.set(null);
    this.form.reset();
    await this.store.refresh();
  }
  protected async remove(id: string): Promise<void> {
    const question =
      'Supprimer cette recherche enregistrée ? Les offres déjà ajoutées et les candidatures seront conservées.';
    if (!this.ui.confirm(question)) return;
    await this.api.post('/api/watch/delete', { id });
    this.results.value.set(null);
    await this.store.refresh();
    this.ui.toast('Recherche retirée.');
  }
  /** Seul moyen de relire une source refusée. Rien n'est lancé : la prochaine recherche la reprendra. */
  protected async reopen(p: Payload): Promise<void> {
    if (!this.ui.confirm('Tu as vérifié que ' + (p['name'] ?? p['provider']) + ' t’est bien accessible ?')) return;
    await this.api.post('/api/watch/reopen', { source: p['provider'], confirm: true });
    await this.store.refresh();
    this.ui.toast('Source réactivée. Elle sera lue à la prochaine recherche.');
  }
  protected readonly save = async (): Promise<void> => {
    await this.saveForm();
    await this.store.refresh();
    this.ui.toast('Veille enregistrée.');
  };
  protected readonly removeAdzuna = async (): Promise<void> => {
    if (
      !this.ui.confirm(
        'Retirer les identifiants Adzuna ? La planification continue si une autre source est configurée.',
      )
    )
      return;
    await this.api.post('/api/watch/config', { remove: true });
    await this.store.refresh();
    this.ui.toast('Identifiants retirés.');
  };
  protected readonly search = async (): Promise<void> => {
    this.picked = {};
    try {
      const saved = await this.saveForm();
      const found = await this.api.post('/api/watch/search', { id: saved['id'] });
      this.results.value.set(found);
      this.ui.toast(found['results'].length + ' résultat(s).');
    } catch (error) {
      this.results.value.set(null);
      throw error;
    } finally {
      await this.store.refresh();
    }
  };
  protected selectAll(): void {
    this.picked = Object.fromEntries(this.rows().map((_, i) => [i, true]));
  }
  protected readonly importPicked = async (): Promise<void> => {
    const jobs = this.rows().filter((_, i) => this.picked[i]);
    if (!jobs.length) throw new Error('Sélectionne les offres à importer.');
    const r = await this.api.post('/api/jobs/import', { jobs });
    await this.store.refresh();
    this.ui.toast(
      `${r['added']} ajoutée(s), ${r['duplicates']} doublon(s), ${r['conflicts'] || 0} conflit(s) à vérifier.`,
    );
    await this.dialogs.conflicts(r);
  };
  protected sourceText(s: Payload): string {
    const back = s['resumeAt'] ? ' · reprise ' + new Date(s['resumeAt']).toLocaleString('fr-FR') : '';
    const text = `${s['name']} : ${s['error'] || s['found'] + ' résultat(s)'}${s['limited'] ? ' (limité)' : ''}${s['partialError'] ? ' · ' + s['partialError'] : ''}${back}`;
    const d = s['diagnostics'];
    if (!d) return text;
    const n = (value: unknown): number => (Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : 0);
    return `${text} · ${n(d.pages)} page(s), ${n(d.links)} lien(s), ${n(d.details)} fiche(s) ouvertes, ${n(d.parsed)} récupérée(s), ${n(d.skipped)} écartée(s) · ${PAGINATION[d.pagination] ?? 'pagination non vérifiée'}`;
  }
}
