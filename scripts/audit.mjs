// Contrôle et export du journal d'audit, réservés au compte qui possède les données.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { loadMaster, useKey } from "../lib/keys.mjs";
import { isSealed, SealedDatabase } from "../server/storage/sealed-database.mjs";
import { hasData } from "../server/storage/open.mjs";
import { auditLog } from "../lib/audit.mjs";

const [command, target] = process.argv.slice(2);
const root = path.resolve(process.env.JOBPILOT_DATA || "runtime");
try {
  if (!["verify", "export"].includes(command) || (command === "export" && !target))
    throw Error("Commandes : verify / export <fichier>.");
  if (!hasData(root)) throw Error("aucune donnée dans " + root + ". Indique le dossier avec JOBPILOT_DATA.");
  const db = isSealed(root)
    ? new SealedDatabase(root, useKey(loadMaster(root), "base"), { readOnly: true })
    : new DatabaseSync(path.join(root, "jobpilot.sqlite"), { readOnly: true });
  const audit = auditLog(db, { readOnly: true });
  // Une seule lecture : l’intégrité annoncée est celle des lignes exportées.
  const entries = audit.rows();
  const result = audit.verify(entries);
  if (command === "export")
    fs.writeFileSync(target, JSON.stringify({ integrity: result, entries }, null, 1), {
      mode: 0o600,
      flag: "wx",
    });
  console.log(
    result.ok ? "Journal intègre : " + result.count + " entrées." : "Journal altéré à la ligne " + result.brokenAt,
  );
  db.close();
  if (!result.ok) process.exitCode = 1;
} catch (e) {
  console.error("Audit refusé : " + e.message);
  process.exitCode = 1;
}
