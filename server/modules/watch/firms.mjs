import { createHash } from "node:crypto";
import { fail } from "../../http/respond.mjs";
import { normalize } from "../../../public/core.mjs";

// Cabinets, chasseurs et agences, depuis l'annuaire public des entreprises (État, accès libre, sans compte).
// On garde l'organisation. Les dirigeants renvoyés par l'annuaire ne sont ni lus ni enregistrés.
export const FIRM_KINDS = Object.freeze({
  "78.10Z": "Cabinet de recrutement ou chasseur de têtes",
  "78.20Z": "Agence d’intérim",
  "78.30Z": "Mise à disposition de personnel",
});
export const PROFESSIONAL_ROLES = [
  "Chargé de recrutement",
  "Chasseur de têtes",
  "Responsable RH",
  "Manager qui recrute",
  "Standard du cabinet",
];
const API = "https://recherche-entreprises.api.gouv.fr/search";
const DEMO_RESULTS = {
  results: [
    {
      siren: "000000001",
      nom_complet: "CABINET FICTIF RECRUT",
      activite_principale: "78.10Z",
      etat_administratif: "A",
      statut_diffusion: "O",
      tranche_effectif_salarie: "11",
      siege: { code_postal: "93400", libelle_commune: "SAINT-OUEN-SUR-SEINE" },
      complements: { est_entrepreneur_individuel: false },
    },
  ],
};
const clip = (v, n) => (typeof v === "string" ? v.trim().slice(0, n) : "");
export function readFirm(row) {
  // Entreprise individuelle : son nom est celui d'une personne. Diffusion partielle : elle refuse la réutilisation.
  if (row?.complements?.est_entrepreneur_individuel !== false || row.statut_diffusion !== "O") return null;
  if (row.etat_administratif !== "A" || !/^\d{9}$/.test(row.siren) || !FIRM_KINDS[row.activite_principale]) return null;
  const name = clip(row.nom_complet || row.nom_raison_sociale, 200);
  if (!name) return null;
  return {
    siren: row.siren,
    name,
    kind: FIRM_KINDS[row.activite_principale],
    city: clip(row.siege?.libelle_commune, 100),
    postal: clip(row.siege?.code_postal, 10),
    source: "https://annuaire-entreprises.data.gouv.fr/entreprise/" + row.siren,
  };
}

export function firmWatch(db, { watcher, demo, fetcher = fetch, clock = Date.now }) {
  db.exec(`CREATE TABLE IF NOT EXISTS watch_firms(profile_id TEXT NOT NULL,siren TEXT NOT NULL,payload TEXT NOT NULL,
    opposed INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL,PRIMARY KEY(profile_id,siren))`);
  let last = 0;
  const seen = new Map();
  const key = (name) => createHash("sha256").update(normalize(name)).digest("hex");

  async function search({ departement, query = "", kind = "" }) {
    if (!/^(?:\d{2,3}|2[AB])$/.test(departement || "")) fail("Département invalide (exemple : 93).");
    if (typeof query !== "string" || query.length > 100 || (kind && !FIRM_KINDS[kind])) fail("Recherche invalide.");
    const params = new URLSearchParams({
      activite_principale: kind || Object.keys(FIRM_KINDS).join(","),
      departement,
      etat_administratif: "A",
      per_page: "25",
      page: "1",
    });
    if (query.trim()) params.set("q", query.trim());
    let data;
    if (demo) data = DEMO_RESULTS;
    else {
      if (clock() - last < 2000) fail("Attends deux secondes entre deux recherches.", 429);
      last = clock();
      try {
        const r = await fetcher(API + "?" + params, {
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: { Accept: "application/json" },
        });
        if (!r.ok) throw Error();
        data = await r.json();
      } catch {
        fail("L’annuaire public ne répond pas. Réessaie plus tard.", 502);
      }
    }
    const firms = (Array.isArray(data?.results) ? data.results : []).slice(0, 25).map(readFirm).filter(Boolean);
    for (const firm of firms) seen.set(firm.siren, firm);
    while (seen.size > 200) seen.delete(seen.keys().next().value);
    return { firms, source: "Annuaire public des entreprises", demo };
  }
  const rows = (profileId) =>
    db
      .prepare("SELECT * FROM watch_firms WHERE profile_id=? ORDER BY created DESC")
      .all(profileId)
      .map((r) => ({ ...JSON.parse(r.payload), opposed: !!r.opposed, followedSince: r.created }));
  function list(profileId) {
    const { publications, contacts } = watcher.list(profileId);
    return rows(profileId).map((firm) => ({
      ...firm,
      publications: publications.filter((p) => key(p.company) === key(firm.name)).length,
      contacts: contacts.filter((c) => key(c.company) === key(firm.name)).length,
    }));
  }
  function follow(profileId, siren) {
    // Seule une fiche lue dans l'annuaire peut être suivie : rien n'est inventé ni recopié du navigateur.
    const firm = seen.get(siren);
    if (!firm) fail("Relance la recherche avant de suivre ce cabinet.", 409);
    if (rows(profileId).length >= 100) fail("Maximum cent cabinets suivis.", 429);
    db.prepare("INSERT OR IGNORE INTO watch_firms(profile_id,siren,payload,created) VALUES(?,?,?,?)").run(
      profileId,
      siren,
      JSON.stringify(firm),
      new Date(clock()).toISOString(),
    );
    return { firms: list(profileId) };
  }
  const required = (profileId, siren) =>
    rows(profileId).find((f) => f.siren === siren) || fail("Cabinet non suivi.", 404);
  function oppose(profileId, siren, b) {
    if (b.confirm !== true) fail("Confirme que ce cabinet ne doit plus être contacté.");
    const firm = required(profileId, siren);
    db.prepare("UPDATE watch_firms SET opposed=1 WHERE profile_id=? AND siren=?").run(profileId, siren);
    for (const c of watcher.list(profileId).contacts)
      if (!c.blocked && key(c.company) === key(firm.name)) watcher.block(profileId, c.id, { confirm: true });
    return { firms: list(profileId) };
  }
  function forget(profileId, siren, b) {
    if (b.confirm !== true) fail("Confirme le retrait.");
    if (required(profileId, siren).opposed) fail("L’opposition est conservée pour ne plus contacter ce cabinet.", 409);
    db.prepare("DELETE FROM watch_firms WHERE profile_id=? AND siren=?").run(profileId, siren);
    return { firms: list(profileId) };
  }
  const opposed = (profileId, company) => rows(profileId).some((f) => f.opposed && key(f.name) === key(company));
  return { search, list, follow, oppose, forget, opposed };
}
