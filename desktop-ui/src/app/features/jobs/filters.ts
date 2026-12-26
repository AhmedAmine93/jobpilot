import { Injectable, signal } from '@angular/core';
import { normalize } from '../../../../../public/core.mjs';
import { Job } from '../../core/models';

export const NO_FILTER = {
  text: '',
  category: '',
  status: '',
  contract: '',
  availability: '',
  favorite: false,
  sort: 'score',
  page: 1,
};
export type Filters = typeof NO_FILTER;

/** Filtres de la liste d'offres, conservés tant que l'application reste ouverte. */
@Injectable({ providedIn: 'root' })
export class OfferFilters {
  readonly value = signal<Filters>(NO_FILTER);
  set(patch: Partial<Filters>): void {
    this.value.update((f) => ({ ...f, page: 1, ...patch }));
  }
}

const SORTS: Record<string, (a: Job, b: Job) => number> = {
  score: (a, b) =>
    b.index - a.index || Number(b.availability === 'Consultable') - Number(a.availability === 'Consultable'),
  company: (a, b) => a.company.localeCompare(b.company, 'fr'),
  recent: (a, b) => (b['updatedAt'] || b['imported'] || '').localeCompare(a['updatedAt'] || a['imported'] || ''),
  original: (a, b) => a['originalNo'] - b['originalNo'],
};

export function filterOffers(jobs: Job[], f: Filters): Job[] {
  const words = normalize(f.text).split(' ').filter(Boolean);
  return jobs
    .filter((j) => {
      const text = normalize([j.title, j.company, j.location, j['skills'], j['hint'], j.category].join(' '));
      return (
        words.every((w) => text.includes(w)) &&
        (!f.category || j.category === f.category) &&
        (!f.status || j.status === f.status) &&
        (!f.contract || String(j['contract']).includes(f.contract)) &&
        (!f.availability || j.availability === f.availability) &&
        (!f.favorite || !!j.favorite)
      );
    })
    .sort(SORTS[f.sort]);
}
