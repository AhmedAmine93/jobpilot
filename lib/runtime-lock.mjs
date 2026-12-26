// Un seul processus écrit dans un dossier de données. Un verrou laissé par une coupure est repris, mais seulement
// quand son propriétaire a disparu de façon certaine : sinon l'ouverture est refusée.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";

const NAME = ".jobpilot.lock",
  SILENT = 20 * 60000; // au-delà de trois battements au réglage le plus lent (5 minutes)

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code !== "ESRCH"; // EPERM : le processus existe, sous un autre compte
  }
}
function owner(file) {
  const text = fs.readFileSync(file, "utf8");
  try {
    const { pid, host } = JSON.parse(text);
    return { pid, host, text };
  } catch {
    return { pid: null, host: null, text };
  }
}
/** Propriétaire disparu : processus absent sur ce PC, ou plus aucun signe de vie depuis une autre machine. */
function abandoned(file) {
  const { pid, host } = owner(file),
    seen = fs.statSync(file).mtimeMs,
    // Dernier signe avant le démarrage du PC : le numéro peut appartenir aujourd'hui à un tout autre programme.
    beforeBoot = seen < Date.now() - os.uptime() * 1000 - 60000;
  // Même numéro que nous : nous venons de démarrer, ce verrou est donc celui d'un ancien processus (conteneur relancé).
  if (host === os.hostname() && Number.isInteger(pid)) return pid === process.pid || beforeBoot || !alive(pid);
  return Date.now() - seen > SILENT;
}
function refusal(file) {
  const { pid, host } = owner(file),
    who = host === os.hostname() ? "processus " + pid : host ? "machine " + host : "verrou d’une ancienne version";
  return Object.assign(
    Error("JobPilot est déjà ouvert sur ces données (" + who + "). Ferme-le d’abord. Fichier : " + file),
    { code: "EEXIST" },
  );
}

export function runtimeLock(directory) {
  const file = path.join(directory, NAME),
    mine = JSON.stringify({ pid: process.pid, host: os.hostname(), id: randomBytes(8).toString("hex") });
  for (let attempt = 0; ; attempt++) {
    try {
      fs.writeFileSync(file, mine, { flag: "wx", mode: 0o600 });
      break;
    } catch (e) {
      if (e.code !== "EEXIST") {
        // Disque plein : un verrou vide, que personne ne tient, bloquerait le prochain démarrage.
        fs.rmSync(file, { force: true });
        throw e;
      }
      let gone;
      try {
        gone = abandoned(file);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        gone = false; // rendu entre-temps : on retente
        if (attempt < 3) continue;
      }
      if (!gone || attempt >= 3) throw refusal(file);
      // Le renommage est atomique : de deux démarrages simultanés, un seul écarte l'ancien verrou.
      const aside = file + "." + process.pid + ".ancien";
      try {
        fs.renameSync(file, aside);
        fs.rmSync(aside, { force: true });
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
  }
  let done = false;
  const release = () => {
    if (done) return;
    done = true;
    try {
      if (fs.readFileSync(file, "utf8") === mine) fs.unlinkSync(file);
    } catch {
      // Déjà rendu.
    }
  };
  /** Signe de vie, à chaque battement. */
  release.touch = () => {
    try {
      const now = new Date();
      if (!done) fs.utimesSync(file, now, now);
    } catch {
      // Le verrou sera seulement considéré comme plus ancien.
    }
  };
  process.once("exit", release);
  return release;
}
