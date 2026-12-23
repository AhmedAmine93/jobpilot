// Portable syntax check for all tracked JS sources (including tests and extension).
import {execFileSync, spawnSync} from "node:child_process";
const files = execFileSync("git", ["ls-files", "-z", "--", "*.js", "*.mjs", "*.cjs"], {encoding:"utf8"}).split("\0").filter(Boolean);
let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ["--check", file], {stdio:"inherit"});
  if (result.status !== 0) { console.error("Syntaxe invalide :", file); failed++; }
}
console.log(files.length + " fichiers JavaScript contrôlés, " + failed + " erreur(s).");
process.exitCode = failed ? 1 : 0;
