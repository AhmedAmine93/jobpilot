// CR-03 de la contre-revue de la PR 39 (JP-157, JP-161) : la matrice des permissions dit ce que chaque outil lit et
// écrit vraiment. Le serveur est observé pendant que chaque outil tourne ; une table non déclarée fait échouer l'essai.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CONTRACTS } from "../lib/agent-contracts.mjs";
import { COMMON, RESOURCES, ruleFor, TOOLS } from "../lib/agent-permissions.mjs";
import { bench, twoProfiles } from "./helpers/temoins.mjs";

const schema = JSON.parse(fs.readFileSync(new URL("../docs/contrats/schema.json", import.meta.url), "utf8"));
const tablesOf = (labels) => labels.flatMap((label) => RESOURCES[label]);

test("matrice : chaque donnée nommée existe, et chaque table n'a qu'un nom", () => {
  const all = Object.values(RESOURCES).flat();
  assert.equal(new Set(all).size, all.length, "table rangée deux fois");
  const known = Object.keys(schema.tables);
  for (const table of [...all, ...COMMON.reads, ...COMMON.writes]) assert.ok(known.includes(table), table);
  for (const [name, rule] of Object.entries(TOOLS))
    for (const label of [...rule.reads, ...rule.writes]) assert.ok(label in RESOURCES, name + " : " + label);
});

test("CR-03 : aucun outil ne lit ni n'écrit une donnée absente de la matrice", { timeout: 120000 }, async (t) => {
  const b = bench(t);
  const log = path.join(b.box, "tables.tsv");
  b.env.NODE_OPTIONS += " --import=" + new URL("./fixtures/tables-lues.mjs", import.meta.url).href;
  b.set({
    reponse: { openai: '{"familyId":0,"draftLimit":2,"ids":[1]}' },
    pages: {
      "boards-api.greenhouse.io": {
        jobs: [
          {
            id: 7,
            title: "Support SQL",
            absolute_url: "https://boards.greenhouse.io/fictif/jobs/7",
            location: { name: "Paris" },
            content: "SQL et Oracle exigés pour ce poste fictif.",
            updated_at: new Date().toISOString(),
          },
        ],
        meta: { total: 1 },
      },
    },
  });
  const s = await twoProfiles(t, b, { JOBPILOT_TEST_TABLES: log });
  /** Un refus ou une source injoignable convient : l'outil a tourné et ses lectures sont notées. */
  const use = async (method, url, body) => (await s.server.call(method, url, { body })).data;
  const me = "profileId=" + s.a;
  const run = (agent) => use("POST", "/api/agents/run", { agent });

  // Une offre trouvée appelle aussitôt les agents suivants. Ici chaque outil est appelé à son tour, un par un.
  for (const role of ["antifraud", "analyst", "predictive", "cv", "application", "quality"])
    await s.ok("PATCH", "/api/team/agents/" + role, { enabled: false });
  await s.ok("POST", "/api/agents/config", { cloudReview: true, cloudDailyLimit: 5, cloudConsent: true, minScore: 20 });
  for (const agent of ["analyst", "cv", "mail", "skills", "performance", "watcher"]) await run(agent);
  // Moteur local, puis avis stratégique : deux réglages que la reformulation payante exclut.
  await s.ok("POST", "/api/agents/config", { cloudReview: false });
  await use("POST", "/api/inference/config", { mode: "hybrid", model: "fictif:1b", strategy: true, confirm: true });
  await s.ok("POST", "/api/jobs", {
    title: "DBA Oracle fictif",
    company: "Autre société fictive",
    category: "Bases de données",
    description: "SQL et Oracle exigés.",
    url: "https://boards.greenhouse.io/fictif/jobs/1",
  });
  const model = (await s.ok("GET", "/api/inference/engine")).components.find((c) => c.id === "model:fictif:1b");
  await s.ok("POST", "/api/components/approve", { id: model.id, digest: model.digest, confirm: true });
  await run("daily");
  await s.ok("POST", "/api/watch/boards", { boards: "greenhouse:fictif:Société Fictive" });
  const watch = await s.ok("POST", "/api/watch/config", { create: true, label: "Recherche fictive", keywords: "SQL" });
  const found = await use("POST", "/api/agents/run", {
    agent: "hunter",
    presetId: watch.presets.find((p) => p.label === "Recherche fictive").id,
    confirm: true,
  });
  assert.equal(found.result?.found, 1, JSON.stringify(found).slice(0, 300));
  const { profile, jobs } = await s.ok("GET", "/api/bootstrap");
  const who = { profileId: s.a, expectedProfileVersion: profile.version };

  await use("POST", "/api/jobs/availability/check", { ids: jobs.map((j) => j.id), confirm: true });
  await use("GET", `/api/predictive?${me}&jobId=${s.job.id}`);
  const dossier = await use("POST", "/api/applications", { ...who, jobId: s.job.id, versionId: null });
  await use("GET", "/api/applications/plan?" + me);
  await use("GET", "/api/quality?dossierId=" + dossier.id);
  await use("GET", "/api/quality/risk?jobId=" + s.job.id);
  const session = await use("POST", "/api/interviews", { ...who, jobId: s.job.id, mode: "mixte", count: 2 });
  const question = session.questions[0];
  await use("POST", `/api/interviews/${session.id}/answer?${me}`, {
    expectedRevision: session.revision,
    questionId: question.id,
    value: question.kind === "quiz" ? 0 : "Réponse fictive, avec un exemple chiffré.",
  });
  const terms = { title: "Poste fictif", company: "Société fictive", contract: "CDI", period: "annual", amount: 36000 };
  const proposal = await use("POST", "/api/negotiation/offers", { ...who, jobId: s.job.id, terms });
  await use("GET", "/api/negotiation?" + me);
  await use("POST", `/api/negotiation/offers/${proposal.id}/draft?${me}`, {
    expectedRevision: proposal.revision,
    expectedPreferencesRevision: proposal.preferencesRevision,
    expectedProfileVersion: profile.version,
    confirm: true,
  });
  const plan = { ...who, budgetEur: 100, hoursPerWeek: 4, weeks: 4, family: "", focus: "SQL" };
  const preview = await use("POST", "/api/learning/preview", plan);
  await use("POST", "/api/learning", {
    ...plan,
    expectedRevision: preview.planRevision,
    digest: preview.digest,
    confirm: true,
  });
  await use("POST", "/api/calendar/check", { start: "2027-01-04T10:00:00Z", end: "2027-01-04T10:30:00Z" });
  await use("POST", "/api/calendar/sync", { provider: "google", confirm: true });
  await use("POST", "/api/replies", { mailId: s.mail.id });
  for (const name of ["maintenance", "diagnostic", "security"]) await s.ok("GET", "/api/support/" + name);
  await use("POST", "/api/support/ask", { question: "Comment faire une sauvegarde ?" });
  // Une question à Reporting, posée au modèle local simulé.
  const chat = await s.ok("POST", "/api/assistant/conversations", {});
  await s.server.call("POST", "/api/assistant/conversations/" + chat.id + "/messages", {
    body: { text: "où en est-on ?" },
  });
  // Les agents d'équipe : le tour de l'orchestrateur, le point de Reporting et les cycles qui n'ont pas d'écran.
  for (const role of ["daily", "reporting", "application", "antifraud", "predictive", "quality", "security"]) {
    await s.ok("POST", "/api/team/agents/" + role + "/run", { confirm: true });
    for (let i = 0; i < 100; i++) {
      const { task } = (await s.ok("GET", "/api/team")).agents.find((a) => a.role === role);
      if (!["queued", "running"].includes(task?.state)) break;
      await new Promise((r) => setTimeout(r, 50));
    }
  }

  const seen = {},
    undeclared = [];
  for (const line of fs.readFileSync(log, "utf8").trim().split("\n")) {
    const [who, way, table] = line.split("\t"),
      [role, name] = who.split(".");
    if (table.startsWith("pragma_") || !(table in schema.tables)) continue;
    const rule = ruleFor(role, name);
    (seen[rule.owner + "." + name] ??= []).push(way + " " + table);
    const allowed =
      way === "écrit"
        ? [...tablesOf(rule.writes), ...COMMON.writes]
        : [...tablesOf(rule.reads), ...tablesOf(rule.writes), ...COMMON.reads, ...COMMON.writes];
    if (!allowed.includes(table)) undeclared.push([rule.owner + "." + name, way, table].join(" "));
  }
  assert.deepEqual([...new Set(undeclared)].sort(), [], "à déclarer dans lib/agent-permissions.mjs");

  const every = [
    ...new Set(
      Object.entries(CONTRACTS).flatMap(([role, names]) => names.map((n) => ruleFor(role, n).owner + "." + n)),
    ),
  ];
  const unseen = every.filter((name) => !seen[name]);
  t.diagnostic(
    `${every.length - unseen.length} outils observés sur ${every.length} ; sans table : ${unseen.join(", ") || "aucun"}`,
  );
  // Dans l'autre sens : une donnée déclarée mais jamais touchée serait un droit de trop.
  const idle = Object.entries(seen).flatMap(([full, lines]) => {
    const [role, name] = full.split("."),
      { reads, writes } = ruleFor(role, name),
      touched = (label, way) => RESOURCES[label].some((x) => lines.includes(way + " " + x));
    return [
      ...reads.filter((x) => !touched(x, "lit")).map((x) => full + " lit " + x),
      ...writes.filter((x) => !touched(x, "écrit")).map((x) => full + " écrit " + x),
    ];
  });
  assert.deepEqual(idle.sort(), [
    // Aucun quota atteint et aucune anomalie de sécurité ici : voir recette-equipe-pauses et recette-securite.
    "availability.checkAvailability écrit pauses des sources",
    // Aucun compte d'agenda ni publication réelle dans cet essai.
    "calendar.sync lit disponibilités",
    "calendar.sync écrit disponibilités",
    // Aucune page ouverte dans cet essai : voir scripts/test-navigateur.mjs.
    "hunter.hunt écrit fenêtres du navigateur",
    "hunter.hunt écrit pauses des sources",
    // Reçu de la route, déjà lu.
    "predictive.score lit profil actif",
    "security.watchAudit écrit alertes de sécurité",
    "watcher.scanPublications écrit fenêtres du navigateur",
    "watcher.scanPublications écrit offres",
    "watcher.scanPublications écrit publications",
  ]);
  // Elle lit des fichiers livrés avec JobPilot, pas la base.
  assert.deepEqual(unseen, ["documentation.searchDocs"]);
  assert.ok(
    seen["skills.skillsReport"].includes("lit certifications"),
    "la lecture de la contre-revue est bien observée",
  );
});
