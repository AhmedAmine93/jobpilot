import { Component, computed, effect, ElementRef, inject, input, viewChild } from '@angular/core';
import { CATEGORIES, STATUSES } from '../../../../../public/core.mjs';
import { Files } from '../../core/files';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';
import { toCsv } from '../../shared/csv';
import { filterOffers, NO_FILTER, OfferFilters } from './filters';
import { OfferTable } from './offer-table';
import { CheckOffers, ImportOffers, Portals } from './offer-tools';

const PAGE = 20;
const COLUMNS = [
  'id',
  'title',
  'company',
  'category',
  'location',
  'contract',
  'experience',
  'salary',
  'status',
  'index',
  'availability',
  'source',
  'linkType',
  'url',
  'appliedAt',
  'nextAction',
  'interview',
  'contact',
  'notes',
];

@Component({
  selector: 'jp-jobs',
  imports: [KIT, OfferTable],
  template: `
    <div jpHead="Offres d’emploi" desc="Centralise, trie et filtre tes offres depuis une base privée.">
      <button class="btn" type="button" (click)="importOffers()">Importer JSON / CSV</button>
      <button class="btn" [jpAct]="exportCsv">Exporter CSV</button>
      <button class="btn" type="button" (click)="checkOffers()">Vérifier des annonces</button>
      <button class="btn primary" jpNav="watch">Recherche automatique</button>
      <button class="btn" type="button" (click)="portals()">Portails</button>
    </div>
    <div jpNotice>
      Profil CV actif : {{ store.profile().label || 'CV principal' }}. L’indice CV/offre mesure des mots-clés partagés,
      pas les chances d’être recruté. Vérifie l’annonce avant tout envoi. Les liens sont ceux saisis ou importés ;
      vérifie leur validité.
    </div>
    <section class="panel">
      <div class="toolbar">
        <div class="search-wrap">
          <input
            #search
            type="search"
            placeholder="Poste, entreprise, compétence, ville…"
            aria-label="Rechercher"
            [ngModel]="f().text"
            (ngModelChange)="filters.set({ text: $event })"
          />
        </div>
        <select
          aria-label="Famille"
          [jpSelect]="categories"
          blank="Toutes les familles"
          [value]="f().category"
          (valueChange)="filters.set({ category: $event })"
        ></select>
        <select
          aria-label="Statut"
          [jpSelect]="statuses"
          blank="Tous les statuts"
          [value]="f().status"
          (valueChange)="filters.set({ status: $event })"
        ></select>
        <select
          aria-label="Contrat"
          [jpSelect]="contracts"
          blank="Tous les contrats"
          [value]="f().contract"
          (valueChange)="filters.set({ contract: $event })"
        ></select>
      </div>
      <div class="filter-secondary">
        <span>Tri</span>
        <select
          aria-label="Tri"
          [jpSelect]="sorts"
          [value]="f().sort"
          (valueChange)="filters.set({ sort: $event })"
        ></select>
        <select
          aria-label="Disponibilité"
          [jpSelect]="availabilities"
          blank="Toutes les sources"
          [value]="f().availability"
          (valueChange)="filters.set({ availability: $event })"
        ></select>
        <label class="check"
          ><input type="checkbox" [ngModel]="f().favorite" (ngModelChange)="filters.set({ favorite: $event })" />
          Favoris seulement</label
        >
        <button class="btn ghost" type="button" (click)="filters.set(none)">Réinitialiser</button>
      </div>
      <jp-offer-table [offers]="visible()" />
      <div class="pagination">
        <span>{{ all().length ? start() + 1 : 0 }}–{{ start() + visible().length }} sur {{ all().length }} offres</span>
        <div>
          <button
            class="btn small-btn"
            type="button"
            [disabled]="page() === 1"
            (click)="filters.set({ page: page() - 1 })"
          >
            Précédent
          </button>
          <span class="pill">{{ page() }} / {{ pages() }}</span>
          <button
            class="btn small-btn"
            type="button"
            [disabled]="page() === pages()"
            (click)="filters.set({ page: page() + 1 })"
          >
            Suivant
          </button>
        </div>
      </div>
    </section>
  `,
})
export class Jobs {
  /** Présent dans l'adresse quand Ctrl+K demande la recherche. */
  readonly focus = input<string>();
  private readonly box = viewChild.required<ElementRef<HTMLInputElement>>('search');
  private readonly ui = inject(Ui);
  private readonly files = inject(Files);
  protected readonly store = inject(Store);
  protected readonly filters = inject(OfferFilters);
  protected readonly f = this.filters.value;
  protected readonly none = NO_FILTER;
  protected readonly categories = CATEGORIES;
  protected readonly statuses = STATUSES;
  protected readonly contracts = ['CDI', 'CDD', 'Freelance', 'Intérim', 'Alternance'];
  protected readonly availabilities = [
    'Consultable',
    'Non confirmée',
    'À revérifier',
    'Retirée présumée',
    'Date limite dépassée',
  ];
  protected readonly sorts = [
    ['score', 'Compatibilité'],
    ['recent', 'Activité récente'],
    ['company', 'Entreprise A–Z'],
    ['original', 'Ordre source'],
  ] as const;

  protected readonly all = computed(() => filterOffers(this.store.jobs(), this.f()));
  protected readonly pages = computed(() => Math.max(1, Math.ceil(this.all().length / PAGE)));
  protected readonly page = computed(() => Math.min(this.f().page, this.pages()));
  protected readonly start = computed(() => (this.page() - 1) * PAGE);
  protected readonly visible = computed(() => this.all().slice(this.start(), this.start() + PAGE));

  constructor() {
    effect(() => {
      if (this.focus()) this.box().nativeElement.focus();
    });
  }
  protected importOffers(): void {
    this.ui.open(ImportOffers);
  }
  protected checkOffers(): void {
    this.ui.open(CheckOffers, { offers: this.visible() });
  }
  protected portals(): void {
    this.ui.open(Portals);
  }
  protected readonly exportCsv = (): void => {
    this.files.save('JobPilot_offres.csv', toCsv(COLUMNS, this.all()), 'text/csv;charset=utf-8');
    this.ui.toast('Export des offres filtrées.');
  };
}
