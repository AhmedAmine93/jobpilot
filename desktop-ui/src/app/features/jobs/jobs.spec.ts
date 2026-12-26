import { Job } from '../../core/models';
import { utcSlot } from './calendar';
import { parseCsv, toCsv } from '../../shared/csv';
import { filterOffers, NO_FILTER } from './filters';

const job = (patch: Partial<Job>): Job => ({
  id: 'x',
  title: '',
  company: '',
  category: '',
  location: '',
  status: 'À étudier',
  index: 0,
  ...patch,
});

describe('CSV des offres', () => {
  it('lit guillemets, séparateur, retours à la ligne et BOM', () => {
    const rows = parseCsv('\uFEFFtitle;company\r\n"DBA ; ""SQL""";"Société\nA"\r\n\r\nQA;B');
    expect(rows).toEqual([
      { title: 'DBA ; "SQL"', company: 'Société\nA' },
      { title: 'QA', company: 'B' },
    ]);
  });
  it('refuse un fichier incomplet ou tronqué', () => {
    expect(() => parseCsv('titre;societe\nA;B')).toThrow('title et company');
    expect(() => parseCsv('title;company\n"A;B')).toThrow('guillemets');
  });
  it('neutralise les formules à l’export', () => {
    expect(toCsv(['title'], [{ title: '=HYPERLINK("x")' }])).toBe('\ufefftitle\r\n"\'=HYPERLINK(""x"")"');
  });
});

describe('filtre des offres', () => {
  const jobs = [
    job({ id: 'a', title: 'DBA Oracle', location: 'Créteil', index: 50, availability: 'Consultable' }),
    job({ id: 'b', title: 'Support SQL', index: 80, favorite: true, contract: 'CDI' }),
    job({ id: 'c', title: 'DBA SQL', index: 50 }),
  ];
  const ids = (patch: object): string[] => filterOffers(jobs, { ...NO_FILTER, ...patch }).map((j) => j.id);
  it('cherche tous les mots, sans accents ni ordre', () => {
    expect(ids({ text: 'oracle CRETEIL' })).toEqual(['a']);
    expect(ids({ text: 'sql' })).toEqual(['b', 'c']);
  });
  it('trie par indice puis par disponibilité, sans modifier la liste reçue', () => {
    expect(ids({})).toEqual(['b', 'a', 'c']);
    expect(jobs.map((j) => j.id)).toEqual(['a', 'b', 'c']);
  });
  it('combine les critères', () => {
    expect(ids({ favorite: true, contract: 'CDI' })).toEqual(['b']);
    expect(ids({ favorite: true, contract: 'CDD' })).toEqual([]);
  });
});

describe('créneau', () => {
  it('refuse un intervalle vide ou inversé', () => {
    expect(() => utcSlot({ start: '', end: '2030-01-01T10:00' })).toThrow('début et la fin');
    expect(() => utcSlot({ start: '2030-01-01T11:00', end: '2030-01-01T10:00' })).toThrow('Intervalle invalide');
  });
});
