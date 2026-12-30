import { Component, computed, inject } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

/** Réglage des sources d'annonces : navigateur local, France Travail, sites carrières et surveillance. */
@Component({
  selector: 'jp-watch-sources',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    @let w = watch();
    <section jpPanel="Agent navigateur local · sans API">
      <p>
        Ouvre les pages publiques autorisées, puis extrait les annonces et les filtre sur ton PC. Aucun compte de
        recrutement, CV ou appel IA.
      </p>
      <div [jpNotice]="browser()['installed'] ? 'green' : 'warn'">
        {{
          browser()['installed']
            ? 'Module Playwright détecté ; navigateur à vérifier au lancement.'
            : 'Installe le module avec npm run setup -- browser. Chrome ou Edge, déjà sur ce PC, est utilisé.'
        }}
      </div>
      @for (s of browser()['catalog']; track s.id) {
        <label class="check"><input type="checkbox" [(ngModel)]="sites().picked[s.id]" /> {{ s.name }}</label>
      }
      <label class="check"
        ><input type="checkbox" [(ngModel)]="authorized" /> Je confirme que les sites choisis autorisent la recherche
        automatisée.</label
      >
      <label class="check"
        ><input type="checkbox" [(ngModel)]="sites().includeApis" /> Utiliser aussi les API déjà configurées
        (facultatif).</label
      >
      <p class="hint">
        Recherche expérimentale : 2 pages et 10 fiches maximum par site, données JobPosting ou champs HTML explicites
        nécessaires. Respect des refus d’accès, aucune connexion automatique ni candidature.
      </p>
      <jp-conflict [form]="sites" />
      <button class="btn primary" [jpAct]="saveBrowser">Enregistrer le mode navigateur</button>
    </section>
    <section jpPanel="Pages carrières d’entreprises">
      <p>
        Le Job Hunter ouvre la page de l’entreprise, puis lit ses annonces une par une. Le fichier robots.txt du site
        est respecté ; un refus, une connexion demandée ou un CAPTCHA arrête la lecture de ce site.
      </p>
      <label class="field"
        >Un site par ligne : Entreprise | adresse
        <textarea
          rows="4"
          placeholder="Exemple SA | https://exemple.fr/carrieres"
          [(ngModel)]="careers().text"
        ></textarea>
      </label>
      <label class="check"
        ><input type="checkbox" [(ngModel)]="careersAllowed" /> Je confirme que ces sites autorisent la lecture
        automatisée de leurs pages publiques.</label
      >
      <jp-conflict [form]="careers" />
      <div class="actions">
        <button class="btn primary" [jpAct]="saveCareers">Enregistrer les sites</button>
        <button class="btn" jpNav="browser">Suivre les lectures</button>
      </div>
      <p class="hint">Dix sites au maximum, huit annonces par site et par passage.</p>
    </section>
    <section jpPanel="France Travail · API Offres d’emploi">
      <p>
        {{
          w['franceTravailConfigured']
            ? 'Identifiants enregistrés (accès API à vérifier lors de la recherche).'
            : 'Source non configurée.'
        }}
        Consulte le
        <a href="https://francetravail.io/" target="_blank" rel="noopener noreferrer">portail France Travail IO</a> et
        demande l’autorisation d’accès à l’API Offres d’emploi pour ton usage.
      </p>
      <div class="split">
        <label class="field"
          >Identifiant client<input type="password" autocomplete="off" [(ngModel)]="ft.clientId"
        /></label>
        <label class="field"
          >Secret client<input type="password" autocomplete="off" [(ngModel)]="ft.clientSecret"
        /></label>
      </div>
      <label class="check"
        ><input type="checkbox" [(ngModel)]="ft.authorized" /> Je dispose d’une autorisation API pour cet usage.</label
      >
      <div class="actions">
        <button class="btn primary" [jpAct]="saveFranceTravail">Enregistrer France Travail</button>
        @if (w['franceTravailConfigured']) {
          <button class="btn danger" [jpAct]="removeFranceTravail">Retirer France Travail</button>
        }
      </div>
      <p class="hint">
        Clés chiffrées sur ce PC ; jeton temporaire uniquement en mémoire. Jusqu’à 50 annonces par page (2 pages
        maximum). Une recherche par ville peut être partielle.
      </p>
    </section>
    <section jpPanel="Tableaux Greenhouse et Lever (sans clé API)">
      <p>
        Ajoute des tableaux publics Greenhouse et Lever repérés sur les sites des entreprises. Ils sont interrogés avec
        les autres sources activées lors de la veille. Maximum 10 tableaux.
      </p>
      <label class="field"
        >Un tableau par ligne : fournisseur:identifiant:nom affiché
        <textarea placeholder="greenhouse:identifiant:Entreprise" [(ngModel)]="boards().text"></textarea>
      </label>
      <jp-conflict [form]="boards" />
      <button class="btn primary" [jpAct]="saveBoards">Enregistrer les sources</button>
      <p class="hint">
        Fournisseurs acceptés : greenhouse, lever, lever-eu. Les autres sites peuvent être ouverts via Portails d’emploi
        ou alimentés par leurs alertes e-mail. Aucun contournement de connexion, CAPTCHA ou restriction.
      </p>
    </section>
    <section jpPanel="Surveillance périodique des annonces">
      <label class="check"
        ><input type="checkbox" [(ngModel)]="schedule().enabled" /> Autoriser les vérifications périodiques des annonces
        à traiter</label
      >
      <div class="split">
        <label class="field"
          >Intervalle (heures)<select
            [jpSelect]="['6', '12', '24', '48', '168']"
            [(value)]="schedule().intervalHours"
          ></select>
        </label>
        <label class="field"
          >Offres par cycle (1 à 5)<input type="number" min="1" max="5" [(ngModel)]="schedule().batchSize"
        /></label>
      </div>
      <p class="hint">
        Sources API configurées uniquement, au plus 8 contrôles distants par cycle. Désactivé par défaut ; file
        suspendue = aucun nouveau contrôle. Aucun appel IA. Le PC doit rester allumé.
      </p>
      <p class="small">
        Dernier cycle : {{ saved()['lastAttemptAt'] ? (saved()['lastAttemptAt'] | moment) : 'Jamais' }}
        @if (saved()['lastResult']; as r) {
          · {{ r.status }} · {{ r.checked }} contrôlée(s)
        }
      </p>
      @if (saved()['nextAttemptAfter']) {
        <p class="small">Prochain cycle au plus tôt : {{ saved()['nextAttemptAfter'] | moment }}</p>
      }
      <jp-conflict [form]="schedule" />
      <button class="btn primary" [jpAct]="saveSchedule">Enregistrer la surveillance</button>
    </section>
  `,
})
export class WatchSources {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly watch = computed((): Payload => this.store.data()['watch']);
  protected readonly browser = computed(
    (): Payload => this.watch()['browser'] ?? { sites: [], includeApis: true, catalog: [], installed: false },
  );
  protected readonly saved = computed(
    (): Payload =>
      this.watch()['availabilitySchedule'] ?? { version: 0, enabled: false, intervalHours: 24, batchSize: 3 },
  );
  protected authorized = false;
  protected careersAllowed = false;
  protected readonly ft = { clientId: '', clientSecret: '', authorized: false };

  protected readonly sites = editable(() => {
    const b = this.browser();
    return {
      picked: Object.fromEntries(b['sites'].map((id: string) => [id, true])),
      includeApis: !!(b['modeSaved'] && b['includeApis']),
    };
  });
  protected readonly boards = editable(() => ({
    text: (this.watch()['boards'] ?? [])
      .map((b: Payload) => [b['provider'], b['slug'], b['company']].join(':'))
      .join('\n') as string,
  }));
  protected readonly careers = editable(() => ({
    text: (this.watch()['careerSites'] ?? []).map((s: Payload) => s['company'] + ' | ' + s['url']).join('\n') as string,
  }));
  protected readonly schedule = editable(() => {
    const s = this.saved();
    return { enabled: !!s['enabled'], intervalHours: String(s['intervalHours']), batchSize: s['batchSize'] as number };
  });

  private post(url: string, body: Payload): Promise<Payload> {
    return this.api.post('/api/watch/' + url, body);
  }
  private async finish(request: Promise<unknown>, message: string): Promise<void> {
    await request;
    await this.store.refresh();
    this.ui.toast(message);
  }
  protected readonly saveBrowser = async (): Promise<void> => {
    const request = this.sites.save(({ picked, includeApis }) => {
      const sites = Object.keys(picked).filter((id) => picked[id]);
      return this.post('browser', { sites, includeApis, authorized: this.authorized });
    });
    await this.finish(request, 'Mode navigateur enregistré.');
    this.authorized = false;
  };
  protected readonly saveFranceTravail = async (): Promise<void> => {
    await this.finish(this.post('france-travail', { ...this.ft }), 'France Travail configuré.');
    Object.assign(this.ft, { clientId: '', clientSecret: '', authorized: false });
  };
  protected readonly removeFranceTravail = async (): Promise<void> => {
    if (this.ui.confirm('Retirer les identifiants France Travail ?'))
      await this.finish(this.post('france-travail', { remove: true }), 'France Travail retiré.');
  };
  protected readonly saveBoards = (): Promise<void> =>
    this.finish(
      this.boards.save((f) => this.post('boards', { boards: f.text })),
      'Sources enregistrées.',
    );
  protected readonly saveCareers = async (): Promise<void> => {
    await this.finish(
      this.careers.save((f) => this.post('sites', { sites: f.text, authorized: this.careersAllowed })),
      'Sites carrières enregistrés.',
    );
    this.careersAllowed = false;
  };
  protected readonly saveSchedule = async (): Promise<void> => {
    const { enabled } = this.schedule();
    const question =
      'Autoriser les contrôles périodiques auprès des seules API configurées ? Aucun envoi de candidature ni appel IA.';
    if (enabled && !this.ui.confirm(question)) return;
    const expectedVersion = this.saved()['version'];
    await this.finish(
      this.schedule.save((f) =>
        this.post('availability', { ...f, expectedVersion, intervalHours: Number(f.intervalHours), confirm: enabled }),
      ),
      enabled ? 'Surveillance activée.' : 'Surveillance désactivée.',
    );
  };
}
