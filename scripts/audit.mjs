// Contrôle et export du journal d'audit, réservés au compte qui possède les données.
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { auditLog } from "../lib/audit.mjs";

const [command, target] = process.argv.slice(2);
const root = path.resolve(process.env.JOBPILOT_DATA || "runtime");
try {
  if (!["verify", "export"].includes(command) || (command === "export" && !target))
    throw Error("Commandes : verify / export <fichier>.");
  const db = new DatabaseSync(path.join(root, "jobpilot.sqlite"), { readOnly: true });
  const audit = auditLog(db, { readOnly: true });
  const result = audit.verify();
  if (command === "export")
    fs.writeFileSync(target, JSON.stringify({ integrity: result, entries: audit.rows() }, null, 1), {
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
