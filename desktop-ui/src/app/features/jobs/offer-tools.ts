import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { chosen, extension } from '../../core/files';
import { Job, Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';
import { parseCsv } from '../../shared/csv';
import { checkAvailability } from './offer-parts';

@Component({
  selector: 'jp-import-offers',
  imports: [KIT],
  template: `
    <div jpDialogHead="Importer des offres" desc="Stockage uniquement sur ton ordinateur."></div>
    <div class="dialog-body stack">
      <p>
        Choisis un JSON contenant une liste d’offres ou un objet avec une propriété jobs, ou un CSV séparé par des
        points-virgules ou des virgules. Les colonnes title et company sont obligatoires. Les doublons sont ignorés et
        les statuts commencent à « À étudier ».
      </p>
      <input type="file" accept=".json,.csv" aria-label="Fichier d’offres" (change)="file.set(chosen($event))" />
      <button class="btn primary" [jpAct]="run">Importer les offres</button>
    </div>
  `,
})
export class ImportOffers {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  private readonly dialogs = inject(Dialogs);
  private readonly router = inject(Router);
  protected readonly chosen = chosen;
  protected readonly file = signal<File | null>(null);

  protected readonly run = async (): Promise<void> => {
    const file = this.file();
    if (!file) throw new Error('Sélectionne un fichier JSON ou CSV.');
    if (file.size > 5_000_000) throw new Error('Fichier de plus de 5 Mo.');
    const text = await file.text();
    const data = extension(file) === 'csv' ? parseCsv(text) : JSON.parse(text);
    const jobs = Array.isArray(data) ? data : data.jobs;
    if (!Array.isArray(jobs)) throw new Error('Format JSON invalide.');
    const r = await this.api.post('/api/jobs/import', { jobs });
    this.ui.close();
    await this.store.refresh();
    await this.router.navigate(['jobs']);
    this.ui.toast(
      `${r['added']} ajoutées, ${r['duplicates']} doublons, ${r['invalid']} invalides, ${r['conflicts'] || 0} conflit(s) à vérifier.`,
    );
    await this.dialogs.conflicts(r);
  };
}

const PORTALS = [
  ['France Travail', 'francetravail.fr'],
  ['HelloWork', 'hellowork.com'],
  ['LinkedIn', 'linkedin.com/jobs'],
  ['Welcome to the Jungle', 'welcometothejungle.com'],
  ['Indeed', 'indeed.fr'],
  ['APEC', 'apec.fr'],
  ['Meteojob', 'meteojob.com'],
  ['Jobijoba', 'jobijoba.com'],
  ['Choisir le service public', 'choisirleservicepublic.gouv.fr'],
] as const;

@Component({
  selector: 'jp-portals',
  imports: [KIT],
  template: `
    <div jpDialogHead="Rechercher de nouvelles offres" desc="Les portails s’ouvrent dans un nouvel onglet."></div>
    <div class="dialog-body stack">
      <label class="field">Mots-clés<input [(ngModel)]="query" /></label>
      <div class="actions">
        @for (portal of portals; track portal[1]) {
          <a class="btn" target="_blank" rel="noopener noreferrer" [href]="search(portal[1])">{{ portal[0] }}</a>
        }
      </div>
      <p class="hint">Recherche externe : ajoute ensuite les offres pertinentes à ta base.</p>
    </div>
  `,
})
export class Portals {
  private readonly store = inject(Store);
  protected readonly portals = PORTALS;
  protected readonly query = linkedSignal(() => {
    const w = this.store.data()['watch'];
    return [w.keywords, w.location].filter(Boolean).join(' ');
  });
  protected search(site: string): string {
    return 'https://www.google.com/search?q=' + encodeURIComponent('site:' + site + ' ' + this.query());
  }
}

@Component({
  selector: 'jp-check-offers',
  imports: [KIT],
  template: `
    @if (results(); as rows) {
      <div jpDialogHead="Résultats de vérification" desc="Le statut de candidature reste inchangé."></div>
      <div class="dialog-body stack">
        @for (r of rows; track r['title']) {
          <div [jpRow]="r['title']" [detail]="r['skipped'] ? r['reason'] : r['availability']">
            @for (c of r['report']?.checks ?? []; track $index) {
              <small>{{ c.source }} · {{ c.reason }}</small>
            }
          </div>
        }
      </div>
    } @else {
      <div jpDialogHead="Vérifier des annonces" desc="Sélectionne jusqu’à 5 annonces de la page actuelle."></div>
      <div class="dialog-body stack">
        @for (job of offers(); track job.id) {
          <label class="check task-card">
            <input type="checkbox" [(ngModel)]="picked[job.id]" />
            <span>{{ job.title }} · {{ job.company }} · {{ job.availability || 'À revérifier' }}</span>
          </label>
        } @empty {
          <div jpNotice>Aucune annonce à vérifier.</div>
        }
        <p class="hint">
          Seules les références des API configurées seront consultées. Aucun lien importé ne sera ouvert, et aucun
          statut de candidature modifié.
        </p>
        @if (offers().length) {
          <button class="btn primary" [jpAct]="run">Lancer la vérification</button>
        }
      </div>
    }
  `,
})
export class CheckOffers {
  readonly offers = input.required<Job[]>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly picked: Record<string, boolean> = {};
  protected readonly results = signal<Payload[] | null>(null);

  protected readonly run = async (): Promise<void> => {
    if (!this.ui.confirm('Vérifier ces références API ? Aucun dépôt ni envoi.')) return;
    const results = await checkAvailability(
      this.api,
      Object.keys(this.picked).filter((id) => this.picked[id]),
    );
    await this.store.refresh();
    this.results.set(results);
  };
}
