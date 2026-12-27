// Antivirus déjà présent sur ce PC, appelé sur chaque document reçu avant de le lire ou de le rendre au candidat.
// Windows : Microsoft Defender. Linux et macOS : ClamAV, si son service tourne. Rien n'est envoyé dehors ni installé.
// `JOBPILOT_ANTIVIRUS` : `0` pour s'en passer, ou le chemin d'un programme compatible avec clamscan.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const exists = (file) => fs.existsSync(file) && fs.statSync(file).isFile();
const onPath = (name) =>
  (process.env.PATH || "")
    .split(path.delimiter)
    .filter(Boolean)
    .map((dir) => path.join(dir, name))
    .find(exists);
const clam = (command, name = "ClamAV") => ({
  name,
  command,
  args: (file) => ["--no-summary", "--infected", file],
  // 0 : sain, 1 : infecté, autre : le contrôle n'a pas eu lieu.
  read: (code) => ({ 0: "clean", 1: "infected" })[code] ?? "failed",
});
function defender() {
  const platform = path.join(process.env.ProgramData || "", "Microsoft", "Windows Defender", "Platform");
  const versions = fs.existsSync(platform) ? fs.readdirSync(platform).sort().reverse() : [];
  const command = [
    ...versions.map((v) => path.join(platform, v, "MpCmdRun.exe")),
    path.join(process.env.ProgramFiles || "", "Windows Defender", "MpCmdRun.exe"),
  ].find(exists);
  return command
    ? {
        name: "Microsoft Defender",
        command,
        args: (file) => ["-Scan", "-ScanType", "3", "-File", file, "-DisableRemediation"],
        // 2 : menace trouvée, ou contrôle impossible. Le texte tranche.
        read: (code, output) => (code === 0 ? "clean" : /\bthreat\s+[:\w]/i.test(output) ? "infected" : "failed"),
      }
    : null;
}
export function antivirus(platform = process.platform) {
  const choice = process.env.JOBPILOT_ANTIVIRUS;
  if (choice === "0") return null;
  if (choice) return exists(choice) ? clam(choice, "Antivirus choisi") : null;
  if (platform === "win32") return defender();
  const command = onPath("clamdscan");
  return command ? { ...clam(command), args: (file) => ["--no-summary", "--infected", "--fdpass", file] } : null;
}

/** Rend `clean`, `failed` ou `absent`. Un document infecté est refusé : il n'est ni lu, ni gardé, ni rendu. */
export async function assertHarmless(bytes, { scanner = antivirus(), timeout = 30000 } = {}) {
  if (!scanner) return "absent";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-controle-")),
    file = path.join(dir, "document.bin");
  let state;
  try {
    fs.writeFileSync(file, bytes, { mode: 0o600 });
    state = await new Promise((resolve) => {
      const child = spawn(scanner.command, scanner.args(file), { shell: false, windowsHide: true, timeout });
      let output = "";
      child.stdout.on("data", (chunk) => (output = (output + chunk).slice(-4000)));
      child.stderr.resume();
      child.on("error", () => resolve("failed"));
      child.on("close", (code) => resolve(scanner.read(code, output)));
    });
    // Une protection en temps réel peut avoir retiré le fichier avant la fin du contrôle.
    if (state !== "infected" && !fs.existsSync(file)) state = "infected";
  } catch {
    state = "infected"; // Écriture ou lecture bloquée par la protection en temps réel.
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
  if (state === "infected")
    throw Object.assign(Error(scanner.name + " signale ce document comme dangereux. Il n’a été ni lu ni gardé."), {
      status: 422,
    });
  return state;
}
