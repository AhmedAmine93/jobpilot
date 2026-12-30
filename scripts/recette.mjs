// Recette complète : lance toutes les suites et écrit un journal exact, réussite ou échec.
// Usage : npm run recette   (interface construite et Playwright installé au préalable)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";

const SUITES = [
  ["Serveur, agents et mobile", "npm test", /^ℹ (tests|pass|fail) (\d+)/gm],
  ["Interface Angular, unités", "npm run desktop:test", /(Tests)\s+(\d+) passed/g],
  ["Qualité du code Angular", "npm run lint --prefix desktop-ui"],
  ["Parcours de la nouvelle interface", "npm run test:desktop"],
  ["Commandement : délai, arrêt, coupure, deux profils", "npm run test:commandement"],
  ["Parcours de l'ancienne interface", "npm run test:parcours"],
  ["Collecte par navigateur, pages fictives", "npm run test:browser"],
  ["Navigateur suivi : pause, reprise, fermeture, arrêt d'urgence", "npm run test:navigateur"],
  ["Équipe, Reporting et appel vocal", "npm run test:reporting"],
  ["Extension navigateur, portails fictifs", "npm run test:extension"],
  ["Compagnon mobile en HTTPS, hors ligne et révocation", "npm run test:mobile"],
  ["Service sous PM2 réel", "node scripts/test-pm2.mjs", null, "JOBPILOT_TEST_PM2"],
  ["Alertes, Prometheus et Alertmanager réels", "node scripts/test-supervision.mjs", null, "JOBPILOT_TEST_PROMETHEUS"],
  ["Redis réel, coupé puis revenu", "node scripts/test-redis.mjs", null, "JOBPILOT_TEST_REDIS"],
  ["Disque plein réel", "node scripts/test-disk-full.mjs", null, "JOBPILOT_TEST_SMALL_DISK"],
  ["Installation neuve depuis l'archive de version", "node scripts/test-installation.mjs"],
  ["Dépendances, licences et alertes", "npm run audit:deps"],
];
// Où chaque domaine demandé par JP-180 est vérifié.
const DOMAINS = [
  ["Web et sécurité", "recette-jp154-*, recette-securite, http-hardening, recette-angular-p0"],
  ["Agents", "agents, recette-jp038-*, control-room, recette-moteur-local, parcours « agents »"],
  ["Profil", "recette-jp155, recette-jp200-profil, parcours « candidate »"],
  ["CV", "compatibility, applications, recette-jp095, parcours « cv »"],
  ["Certifications", "learning, features, parcours « certifications »"],
  ["Entretiens", "interview, parcours « prepare » et « interviews »"],
  ["Négociation", "negotiation, parcours « negotiation »"],
  ["Tableau de bord", "desktop-ui, parcours « dashboard » et « pilotage »"],
  ["Petits écrans et clavier", "parcours « tiennent en largeur », « au clavier » et « accessibilité »"],
];
const clean = (text) => text.replace(/\u001b\[[0-9;]*m/g, "");
const git = (...args) => spawnSync("git", args, { encoding: "utf8" }).stdout.trim();

const started = new Date();
const rows = SUITES.map(([name, command, counts, needs]) => {
  // Un outil absent se voit dans le journal : la suite n'est ni réussie, ni oubliée.
  if (needs && !process.env[needs]) return { name, command, status: null, result: needs + " non défini" };
  const at = Date.now();
  console.log("→ " + name);
  const r = spawnSync(command, { shell: true, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const output = clean(r.stdout + r.stderr);
  const steps = output.match(/^(?:ok {4}|ÉCHEC )/gm);
  const result = steps
    ? steps.filter((s) => s.startsWith("ok")).length +
      " réussis, " +
      steps.filter((s) => !s.startsWith("ok")).length +
      " en échec"
    : counts
      ? [...output.matchAll(counts)].map((m) => m[1] + " " + m[2]).join(", ")
      : "";
  if (r.status) console.log(output.split("\n").slice(-25).join("\n"));
  return { name, command, status: r.status, seconds: Math.round((Date.now() - at) / 1000), result };
});
const failed = rows.filter((r) => r.status);
const skipped = rows.filter((r) => r.status === null);
const text = `# Journal de recette complète

Généré par \`npm run recette\`. Données fictives, aucun envoi réel, aucun appel payant.

- Date : ${started.toISOString()}
- Commit de départ : ${git("rev-parse", "HEAD")}${git("status", "--porcelain") ? " avec modifications non enregistrées" : ""}
- Machine : ${os.platform()} ${os.arch()}, ${os.availableParallelism()} cœurs, Node ${process.version}
- Résultat : ${failed.length ? failed.length + " suite(s) en échec" : skipped.length ? "suites lancées réussies, " + skipped.length + " non exécutée(s)" : "toutes les suites réussissent"}

| Suite | Commande | Sortie | Détail | Durée |
|---|---|---|---|---|
${rows.map((r) => `| ${r.name} | \`${r.command}\` | ${r.status === null ? "**non exécutée**" : r.status ? "échec (" + r.status + ")" : "réussie"} | ${r.result || "—"} | ${r.seconds == null ? "—" : r.seconds + " s"} |`).join("\n")}

## Où chaque domaine est vérifié

| Domaine | Tests et parcours |
|---|---|
${DOMAINS.map((d) => "| " + d.join(" | ") + " |").join("\n")}

## Ce que cette recette ne prouve pas

Vraies messageries, vrais sites, vrai modèle Ollama, OpenAI, caméra, micro, téléphone physique, second PC et lecteur d'écran : à qualifier avec Ahmed.
`;
fs.writeFileSync("docs/RECETTE_COMPLETE.md", text);
console.log(failed.length ? "Échec : " + failed.map((r) => r.name).join(", ") : "Recette complète réussie.");
process.exitCode = failed.length ? 1 : 0;
