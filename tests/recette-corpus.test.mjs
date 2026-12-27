// REL-015, REL-016, REL-017 (JP-023, JP-027, JP-035, JP-216) : corpus fictif versionné, FR et EN.
// Planchers posés sous la mesure du 27/12/2026 : une baisse se voit. Le corpus est petit et suit le vocabulaire de
// JobPilot ; il mesure la non-régression, pas la qualité sur de vraies annonces.
import test from "node:test";
import assert from "node:assert/strict";
import { measure } from "../scripts/benchmark-precision.mjs";
import { CVS, OFFERS } from "./fixtures/corpus-v1.mjs";

test("corpus : annotations complètes, deux langues, aucune donnée réelle", () => {
  for (const lang of ["fr", "en"]) {
    assert.ok(CVS.filter((c) => c.lang === lang).length >= 2, "CV " + lang);
    assert.ok(OFFERS.filter((o) => o.lang === lang).length >= 6, "offres " + lang);
  }
  const ids = new Set(CVS.map((c) => c.id));
  for (const o of OFFERS) assert.ok((o.wanted.length || !o.description) && o.good.every((id) => ids.has(id)), o.id);
  for (const c of CVS)
    assert.ok(
      c.absent.every((s) => !c.held.includes(s)),
      c.id,
    );
  const all = JSON.stringify([CVS, OFFERS]);
  assert.doesNotMatch(all, /@|https?:|\b0[1-9](?:[ .-]?\d{2}){4}\b/, "ni adresse, ni lien, ni téléphone");
});

test("corpus : aucune compétence ajoutée, extraction et classement au niveau mesuré", (t) => {
  const m = measure();
  t.diagnostic(JSON.stringify({ ...m, errors: undefined }));
  assert.deepEqual(m.errors.added, [], m.texts.n + " textes préparés : rien que le CV de départ n'affirme");
  assert.deepEqual(m.errors.moved, [], "années et diplômes inchangés");
  // Limite connue et voulue : une annonce republiée ailleurs, sans identifiant ni adresse commune, reste en double.
  // Deux offres différentes ne sont jamais fondues en une seule.
  assert.equal(m.duplicates.wrongMerge, 0);
  assert.deepEqual(m.errors.duplicates, [["o22", "o01"]], "cas défavorable toujours signalé");
  assert.equal(m.unclear.declared, m.unclear.offers, "une offre sans description est annoncée comme incomplète");
  for (const c of m.errors.cvs) {
    const { absent } = CVS.find((x) => x.id === c.id);
    assert.deepEqual(
      c.extra.filter((s) => absent.includes(s)),
      [],
      c.id + " : souhait ou refus pris pour un acquis",
    );
  }
  assert.ok(m.offers.precision >= 98 && m.offers.recall >= 95, JSON.stringify(m.errors.offers));
  assert.ok(m.cvs.precision >= 95 && m.cvs.recall >= 95, JSON.stringify(m.errors.cvs));
  assert.ok(m.ranking.precisionAt1 === 100 && m.ranking.precisionAt3 >= 90, JSON.stringify(m.errors.ranking));
});
