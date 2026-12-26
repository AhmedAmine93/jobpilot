// Recette du dossier candidat : import relu, faits justifiés, exigences, exports et lettres. Personne et offres fictives.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { createCvPdf } from "../lib/cv-pdf.mjs";
import { extractPdfText, previewDocument } from "../lib/documents.mjs";
import { readPdf } from "../lib/pdf-reader.mjs";
import { createDocx } from "../lib/office-docs.mjs";
import { factualDraft, requirements, skillReference } from "../lib/recruitment-tools.mjs";
import { startServer } from "./helpers/server.mjs";

const cv = [
  "Élodie Témoin-Fictive",
  "Paris · elodie@exemple-fictif.fr",
  "",
  "EXPÉRIENCES",
  "01/2021 – 06/2024 : Administratrice PostgreSQL chez Société Exemple, sauvegardes et reprise",
  "2018 – 2020 : Support applicatif, tickets Jira et requêtes SQL quotidiennes",
  "",
  "FORMATION",
  "Licence informatique, obtenue en 2018",
].join("\n");
const offer = {
  title: "Administratrice de bases",
  company: "Novalys Fictif",
  category: "Bases de données",
  description:
    "PostgreSQL obligatoire. Kubernetes exigé. Docker souhaité. Python non requis. Redis n’est pas obligatoire. " +
    "Une première expérience de Jira.",
};
const count = (text) => (text.match(/\S+/g) || []).length;

test("JP-027 : exigé, souhaité, non exigé et non précisé sont distingués ; un écart n'est jamais compté acquis", () => {
  const { skills, requiredGaps } = requirements(offer, { cv }),
    of = (name) => skills.find((s) => s.skill === name);
  assert.equal(of("PostgreSQL").importance, "obligatoire déclaré");
  assert.equal(of("PostgreSQL").state, "reconnu dans le CV");
  assert.match(of("PostgreSQL").cvEvidence[0], /Administratrice PostgreSQL/);
  assert.equal(of("Docker").importance, "souhaité");
  for (const name of ["Python", "Redis", "Jira"]) assert.equal(of(name).importance, "non précisé", name);
  assert.deepEqual(
    requiredGaps.map((s) => s.skill),
    ["Kubernetes"],
  );
  assert.equal(of("Kubernetes").cvEvidence.length, 0);
  // Équivalences d'écriture : même compétence, plusieurs graphies.
  const same = requirements({ ...offer, description: "Postgres requis" }, { cv }).skills[0];
  assert.deepEqual([same.skill, same.state], ["PostgreSQL", "reconnu dans le CV"]);
});

test("JP-028 : chaque fait proposé vient d'une ligne du CV, le reste est signalé à confirmer", () => {
  const draft = factualDraft(offer, { cv, version: 3 });
  assert.ok(draft.facts.length);
  for (const { claim } of draft.facts) assert.ok(cv.includes(claim), claim);
  assert.ok(draft.unconfirmed.includes("Kubernetes"));
  assert.equal(draft.profileVersion, 3);
  for (const line of cv.split("\n").filter(Boolean)) assert.ok(draft.draft.includes(line), "ligne gardée : " + line);
});

test("JP-029 : PDF ATS : une ou deux pages selon la longueur et le modèle, texte relu mot à mot, dates et accents", async () => {
  const long =
    cv + "\n" + Array.from({ length: 45 }, (_, i) => "Mission n° " + (i + 1) + " : œuvre et suivi").join("\n");
  for (const [text, layout, pages] of [
    [cv, "standard", 1],
    [cv, "compact", 1],
    [long, "standard", 2],
    [long, "compact", 1],
  ]) {
    const file = createCvPdf(text, { layout }),
      read = await extractPdfText(file);
    assert.ok(read.ok, read.error);
    assert.equal(readPdf(file).pages, pages, layout);
    const flat = read.text.replace(/\s+/g, " ");
    for (const line of text.split("\n").filter(Boolean)) assert.ok(flat.includes(line.replace(/\s+/g, " ")), line);
  }
  // Un caractère non géré est refusé : jamais retiré en silence.
  assert.throws(() => createCvPdf("Nom 李 Fictif"), /ne prend pas en charge/);
});

test("JP-025/030 : DOCX exporté puis réimporté à l'identique ; CV à deux colonnes lu en entier et à relire", async () => {
  for (const layout of ["standard", "compact"]) {
    const { text } = await previewDocument(createDocx(cv, layout), "docx");
    for (const line of cv.split("\n").filter(Boolean)) assert.ok(text.includes(line), layout + " : " + line);
  }
  const words = ["Compétences", "PostgreSQL", "Linux", "Langues", "Anglais"],
    right = ["Administratrice", "de", "2021", "à", "2024"];
  const at = (x, y, s) =>
    "BT /F1 11 Tf 1 0 0 1 " + x + " " + y + " Tm (" + Buffer.from(s, "latin1").toString("latin1") + ") Tj ET";
  const body = words.map((w, i) => at(50, 760 - i * 16, w) + "\n" + at(300, 760 - i * 16, right[i])).join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Length " + body.length + " >>\nstream\n" + body + "\nendstream",
  ];
  let out = "%PDF-1.4\n";
  const offsets = objects.map((o, i) => {
    const at = out.length;
    out += i + 1 + " 0 obj\n" + o + "\nendobj\n";
    return at;
  });
  const start = out.length;
  out += "xref\n0 6\n0000000000 65535 f \n" + offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF";
  const columns = await previewDocument(Buffer.from(out, "latin1"), "pdf");
  assert.ok(columns.ok, columns.error);
  for (const word of [...words, ...right]) assert.ok(columns.text.includes(word), word);
  assert.match(columns.warning, /colonnes/, "la mise en ordre est signalée à relire");
});

test("JP-025/026/092 : import relu avant remplacement, faits corrigés et justifiés, version contrôlée", async (t) => {
  const s = await startServer();
  t.after(s.stop);
  const { id: profileId } = s.profile;
  const upload = { profileId, format: "docx", base64: createDocx(cv).toString("base64") };
  const preview = await s.call("POST", "/api/workshop/document-preview", { body: upload });
  assert.equal(preview.status, 200, preview.text);
  const before = (await s.call("GET", "/api/bootstrap")).data.profile;
  assert.equal(before.cv, "", "l'aperçu ne change rien");
  const text = preview.data.text.replace("Licence informatique", "Licence d’informatique");
  const confirm = { profileId, text, expectedVersion: preview.data.profileVersion };
  assert.equal((await s.call("POST", "/api/workshop/document-confirm", { body: confirm })).status, 409);
  const ok = await s.call("POST", "/api/workshop/document-confirm", { body: { ...confirm, confirm: true } });
  assert.equal(ok.status, 200, ok.text);
  assert.match((await s.call("GET", "/api/bootstrap")).data.profile.cv, /Licence d’informatique/);
  const late = await s.call("POST", "/api/workshop/document-confirm", { body: { ...confirm, confirm: true } });
  assert.equal(late.status, 409, "version déjà dépassée");

  const { data } = await s.call("GET", "/api/candidate?profileId=" + profileId);
  const candidate = {
    ...data.candidate,
    skills: [
      { id: "pg", name: "PostgreSQL", level: 4 },
      { id: "k8s", name: "Kubernetes", level: null },
      { id: "cobol", name: "Cobol", level: 0 },
      { id: "maraichage", name: "Taille des oliviers", level: 2 },
    ],
    experiences: [
      {
        id: "e1",
        title: "DBA",
        organization: "Société Exemple",
        start: "2021-01-01",
        end: "2024-06-30",
        description: "",
        skillIds: ["pg"],
      },
    ],
  };
  const save = (value, expectedVersion = data.version) =>
    s.call("PATCH", "/api/candidate", { body: { profileId, expectedVersion, candidate: value } });
  const wrong = { ...candidate, experiences: [{ ...candidate.experiences[0], end: "2020-01-01" }] };
  assert.equal((await save(wrong)).status, 400, "fin avant début");
  const saved = await save(candidate);
  assert.equal(saved.status, 200, saved.text);
  const kept = saved.data.candidate.skills;
  assert.deepEqual(
    kept.map((k) => k.level),
    [4, null, 0, 2],
    "inconnu, aucune pratique et compétence libre sont trois choses différentes",
  );
});

test("JP-090 : référentiel multi-métiers : familles, alias et recherche sans accent", () => {
  const all = skillReference();
  assert.ok(new Set(all.map((s) => s.family)).size >= 9);
  assert.ok(skillReference("hygiene").length === 0 || skillReference("haccp").length);
  assert.equal(skillReference("controle de gestion")[0]?.name, "Contrôle de gestion");
  assert.equal(new Set(all.map((s) => s.name)).size, all.length, "aucun doublon");
});

test("JP-033/035/046 : dossier complet après accord, lettre fidèle, relance seulement à l'échéance", async (t) => {
  const s = await startServer();
  t.after(s.stop);
  const { id: profileId } = s.profile;
  const ok = async (method, url, body) => {
    const r = await s.call(method, url, body && { body });
    assert.ok(r.status < 300, url + " " + r.text);
    return r;
  };
  await ok("PATCH", "/api/profile", { id: profileId, cv, name: "Élodie Témoin-Fictive" });
  const { id: jobId } = (await ok("POST", "/api/jobs", offer)).data;
  const analysis = (await ok("GET", "/api/analysis/" + jobId + "?profileId=" + profileId)).data;
  assert.match(analysis.letter.body, /Novalys Fictif/);
  assert.doesNotMatch(analysis.letter.body, /Kubernetes/, "une compétence absente du CV n'est pas revendiquée");

  const { version } = (await ok("GET", "/api/candidate?profileId=" + profileId)).data;
  let dossier = (await ok("POST", "/api/applications", { jobId, profileId, expectedProfileVersion: version })).data;
  const exact = () => ({ expectedRevision: dossier.revision, digest: dossier.digest });
  const links = ["https://portfolio.exemple-fictif.fr/elodie", "javascript:alert(1)", "http://non-securise.fr"];
  const zip = (body) => s.call("POST", "/api/workshop/dossier-zip", { body: { id: dossier.id, links, ...body } });
  assert.equal((await zip({ ...exact(), confirm: true })).status, 409, "dossier non validé");
  const approve = { ...exact(), confirm: true, factsReviewed: true };
  dossier = (await ok("POST", "/api/applications/" + dossier.id + "/approve", approve)).data;
  assert.equal((await zip(exact())).status, 409, "export sans confirmation");
  const { headers, text: archive } = await zip({ ...exact(), confirm: true });
  assert.equal(headers["content-type"], "application/zip");
  for (const part of ["CV-approuve.pdf", "lettre.txt", "reponses.json", "portfolio-liens.txt", "manifest.json"])
    assert.ok(archive.includes(part), part);
  assert.ok(archive.includes(links[0]));
  assert.ok(!archive.includes("javascript:") && !archive.includes("http://non-securise"));

  // Relance : refusée avant l'échéance ou sans candidature, brouillon seul ensuite.
  const relance = (expected = version) =>
    s.call("POST", "/api/workshop/followup", { body: { jobId, confirm: true, expectedVersion: expected } });
  assert.equal((await relance()).status, 409, "aucune candidature");
  const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString("en-CA");
  const job = (body) => ok("PATCH", "/api/jobs/" + jobId, body);
  await job({ status: "Candidature envoyée", appliedAt: day(-10), nextAction: day(3) });
  assert.equal((await relance()).status, 409, "pas encore due");
  await job({ nextAction: day(0) });
  const drafts = (await relance()).data.followupDrafts;
  assert.equal(drafts.length, 1);
  assert.match(drafts[0].payload.note, /Brouillon uniquement/);
  assert.equal((await relance()).data.followupDrafts.length, 1, "une seule relance par échéance");
  await job({ status: "Refus" });
  assert.equal((await relance()).status, 409, "pas de relance après un refus");
});

test("JP-030 : les PDF produits par l'application sont lus par un outil indépendant", (t) => {
  // Git pour Windows fournit un autre pdftotext, sans lecture de l'entrée standard.
  const version = spawnSync("pdftotext", ["-v"], { encoding: "utf8" });
  if (!/poppler/i.test(version.stdout + version.stderr)) return t.skip("Poppler absent");
  const run = spawnSync("pdftotext", ["-layout", "-", "-"], { input: createCvPdf(cv) });
  const text = run.stdout.toString("utf8");
  assert.match(text, /Élodie Témoin-Fictive/);
  assert.match(text, /01\/2021 – 06\/2024/);
  assert.ok(count(text) >= count(cv));
});
