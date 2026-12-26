import { lineChanges } from './changes';

describe('Comparaison de deux versions de CV', () => {
  it('ne montre que les lignes ajoutées et retirées', () => {
    const source = 'Test Fictif\n\n2021 : Oracle\n2020 : SQL\n2020 : SQL';
    const next = 'Test Fictif\nOBJECTIF : DBA\n2020 : SQL\n  2021 : Oracle';
    expect(lineChanges(source, next)).toEqual({ added: ['OBJECTIF : DBA'], removed: ['2020 : SQL'] });
    expect(lineChanges(source, source.replaceAll('\n', '\r\n'))).toEqual({ added: [], removed: [] });
  });
});
