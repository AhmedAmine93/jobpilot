// Recette JP-300, 302 et 337 : portes de fusion, documentation et chaîne de livraison cohérentes avec le dépôt.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../docs/coop/check-assignments.mjs";
import { COMMANDS, rowsOf } from "../scripts/recette-ci.mjs";

const root = path.dirname(import.meta.dirname);
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const workflows = fs.readdirSync(path.join(root, ".github/workflows")).map((name) => ({
  name,
  text: read(".github/workflows/" + name),
}));
const jobsOf = (text) =>
  [...text.slice(text.search(/^jobs:/m)).matchAll(/^ {2}([\w-]+):\r?\n((?: {4,}.*\r?\n|\r?\n)+)/gm)].map(
    ([, id, body]) => ({
      id,
      name: /^ {4}name: (.*)$/m.exec(body)?.[1].trim() ?? id,
      needs: /^ {4}needs: \[?([^\]\r\n]*)/m.exec(body)?.[1].split(/,\s*/) ?? [],
    }),
  );

test("JP-300 : chaque contrôle exigé avant fusion existe et tourne sur toutes les PR", () => {
  const { rules, bypass_actors, enforcement } = JSON.parse(read(".github/protection/dev-main.json"));
  assert.deepEqual([bypass_actors, enforcement], [[], "active"]);
  const types = rules.map((r) => r.type);
  for (const type of ["deletion", "non_fast_forward", "pull_request", "required_status_checks", "code_scanning"])
    assert.ok(types.includes(type), type);
  const required = rules.find((r) => r.type === "required_status_checks").parameters.required_status_checks;
  assert.ok(required.length >= 2);
  for (const { context } of required) {
    const owner = workflows.find(({ text }) => jobsOf(text).some((job) => job.name === context));
    assert.ok(owner, "aucun job ne s'appelle « " + context + " »");
    const trigger = /^ {2}pull_request:\r?\n((?: {4}.*\r?\n)+)/m.exec(owner.text)[1];
    assert.match(trigger, /branches: \[dev, main/);
    assert.doesNotMatch(trigger, /paths/, context + " : un contrôle exigé ne doit jamais rester absent");
  }
  const ci = jobsOf(workflows.find((w) => w.name === "ci.yml").text);
  const gate = ci.find((job) => job.name === "Quality gate");
  assert.deepEqual(
    gate.needs.toSorted(),
    ci
      .filter((job) => job !== gate)
      .map((job) => job.id)
      .sort(),
  );
});

test("JP-302 : tout document est rangé dans l'index et chaque lien aboutit", () => {
  const index = read("docs/README.md");
  const links = [...index.matchAll(/\]\((?!https?:|#)([^)#]+)/g)].map((m) => path.posix.join("docs", m[1]));
  for (const link of links) assert.ok(fs.existsSync(path.join(root, link)), link);
  const documents = [
    ...fs.readdirSync(root).filter((f) => f.endsWith(".md") && f !== "README.md"),
    ...fs
      .readdirSync(path.join(root, "docs"))
      .filter((f) => /\.(md|csv)$/.test(f) && f !== "README.md")
      .map((f) => "docs/" + f),
  ];
  assert.deepEqual(
    documents.filter((file) => !links.includes(file)),
    [],
    "documents absents de docs/README.md",
  );
  for (const file of ["CI_CD.md", "docs/PROTECTION_BRANCHES.md", "docs/MISES_A_JOUR.md", "docs/JOURNAUX.md"])
    for (const [, target] of read(file).matchAll(/\]\((?!https?:|#)([^)#]+)/g))
      assert.ok(fs.existsSync(path.join(root, path.dirname(file), target)), file + " → " + target);
});

test("JP-302 : chaque résultat de recette porte commit, version, date, commande, système et statut", () => {
  const rows = parseCsv(read("docs/RECETTES.csv"));
  assert.ok(rows.length > 0);
  for (const r of rows) {
    assert.match(r.commit, /^[0-9a-f]{40}$/);
    assert.match(r.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(r.version, /^\d+\.\d+\.\d+/);
    assert.ok(["Linux", "Windows", "macOS"].includes(r.systeme), r.systeme);
    assert.ok(["réussi", "échec", "interrompu", "non exécuté", "neutre"].includes(r.resultat), r.resultat);
    assert.match(r.preuve, /^https:\/\/github\.com\/AhmedAmine93\/jobpilot\/actions\/runs\/\d+/);
    assert.ok(r.commande);
  }
  assert.equal(new Set(rows.map((r) => [r.commit, r.controle, r.systeme].join())).size, rows.length, "doublon");
  // Un job renommé ou ajouté doit déclarer ce qu'il lance. Les workflows manuels ne sont pas relevés.
  for (const { name, text } of workflows.filter((w) => /^ {2}pull_request:/m.test(w.text)))
    for (const job of jobsOf(text))
      assert.ok(COMMANDS[job.name.replace(/ \(\$\{\{.*\}\}\)$/, "")], name + " : " + job.name);
  const check = { app: { slug: "github-actions" }, status: "completed", completed_at: "2026-12-26T10:00:00Z" };
  const checks = [
    { ...check, name: "Tests Node 24 (windows-latest)", conclusion: "failure", html_url: "u1" },
    { ...check, name: "Tests Node 24 (macos-latest)", status: "queued", conclusion: null, html_url: "u2" },
    { ...check, name: "Outil tiers", app: { slug: "autre" }, conclusion: "success", html_url: "u3" },
  ];
  assert.deepEqual(
    rowsOf(checks, { commit: "c", version: "1.0.0" }).map((r) => [r[4], r[6]]),
    [["Windows", "échec"]],
    "un échec reste un échec, une attente n'est pas un résultat",
  );
});

test("JP-337 : la livraison vérifie ses outils, refuse une autre clé et ne publie rien", () => {
  const { text } = workflows.find((w) => w.name === "livraison.yml");
  const downloads = text.match(/https:\/\/github\.com\/\S+\/releases\/download\/\S+/g);
  assert.equal(downloads.length, 3);
  assert.equal(text.match(/\b[0-9a-f]{64}\b/g).length, downloads.length, "une empreinte par téléchargement");
  assert.doesNotMatch(text, /\/latest\/|docker login|ghcr\.io|docker\.io/);
  assert.match(text, /trivy_0\.69\.3_/, "0.69.4 à 0.69.6 ont été compromises");
  assert.match(text, /Une autre clé a été acceptée/);
  for (const [, target] of text.matchAll(/docker push -q "?(\S+?)"?$/gm)) assert.match(target, /^\$image:ci$/);
  assert.match(text, /image=127\.0\.0\.1:5000\//);
  const staging = read("scripts/ci-staging.sh");
  for (const proof of [/rollout restart/, /rollout undo/, /La version cassée ne devrait pas démarrer/])
    assert.match(staging, proof);
});

test("JP-302 : dans toute la documentation, chaque lien interne mène à un fichier", () => {
  const broken = [];
  const visit = (folder) => {
    for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
      const file = path.posix.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!["node_modules", ".git", "runtime", "dist"].includes(entry.name)) visit(file);
      } else if (entry.name.endsWith(".md"))
        for (const [, target] of read(file).matchAll(/\]\((?!https?:|#|mailto:)([^)\s#]+)/g))
          if (!fs.existsSync(path.join(root, path.posix.dirname(file), target))) broken.push(file + " → " + target);
    }
  };
  visit(".");
  assert.deepEqual(broken, []);
});
