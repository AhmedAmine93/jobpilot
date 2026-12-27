// Test uniquement : note, pour chaque outil d'agent, les tables que le serveur lit et écrit pendant son exécution.
// Le fichier JOBPILOT_TEST_TABLES reçoit une ligne par requête nouvelle : outil, sens et table. Jamais une valeur.
import fs from "node:fs";
import { StatementSync } from "node:sqlite";
import { currentRun } from "../../lib/run-context.mjs";

const file = process.env.JOBPILOT_TEST_TABLES;
if (file) {
  const known = new Set();
  const note = (sql) => {
    const run = currentRun();
    if (!run?.tool) return;
    for (const [, verb, table] of sql.matchAll(/\b(DELETE\s+FROM|FROM|JOIN|INTO|UPDATE)\s+"?([a-z]\w*)/gi)) {
      const way = /^(?:from|join)$/i.test(verb) ? "lit" : "écrit";
      const line = [run.role + "." + run.tool, way, table.toLowerCase()].join("\t");
      if (known.has(line)) continue;
      known.add(line);
      fs.appendFileSync(file, line + "\n");
    }
  };
  for (const method of ["run", "get", "all", "iterate"]) {
    const real = StatementSync.prototype[method];
    StatementSync.prototype[method] = function (...args) {
      note(this.sourceSQL);
      return real.apply(this, args);
    };
  }
}
