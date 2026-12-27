// Un seul processus écrit dans un dossier de données. Un verrou laissé par une coupure est repris, mais seulement
// quand son propriétaire a disparu de façon certaine : sinon l'ouverture est refusée.
//
// Deux fichiers. `.jobpilot.lock` dit qui tient le dossier ; `.jobpilot.garde` le prouve : le système y pose un verrou
// lié au processus et le rend dès que celui-ci meurt, même tué net. Un numéro de processus, lui, est réattribué.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const NAME = ".jobpilot.lock",
  GUARD = ".jobpilot.garde",
  SILENT = 20 * 60000; // au-delà de trois battements au réglage le plus lent (5 minutes)

/**
 * Garde du système : `{ id, close }` si elle est libre, `false` si un processus vivant la tient, `null` si ce disque ne
 * sait pas verrouiller. SQLite pose le même verrou sous Windows, macOS et Linux. Le fichier reste vide et n'est jamais
 * effacé, ni lu ailleurs dans ce processus : sous Linux et macOS, le refermer rendrait le verrou.
 */
function systemGuard(directory) {
  const file = path.join(directory, GUARD);
  let db;
  try {
    db = new DatabaseSync(file);
    fs.chmodSync(file, 0o600);
    db.exec("PRAGMA journal_mode=OFF"); // rien n'est jamais écrit : aucun journal à laisser derrière soi
    db.exec("BEGIN EXCLUSIVE");
    // Une garde recréée ou recopiée n'est plus celle que le verrou cite.
    return { id: String(fs.statSync(file, { bigint: true }).ino), close: () => db.close() };
  } catch (e) {
    db?.close();
    return (e.errcode & 255) === 5 ? false : null; // 5 : SQLITE_BUSY
  }
}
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
    const { pid, host, guard } = JSON.parse(text);
    return { pid, host, guard, text };
  } catch {
    return { pid: null, host: null, text };
  }
}
/** Propriétaire disparu : garde libre ou processus absent sur ce PC, ou plus aucun signe de vie d'une autre machine. */
function abandoned(file, guard) {
  const { pid, host, guard: held } = owner(file),
    seen = fs.statSync(file).mtimeMs,
    // Dernier signe avant le démarrage du PC : le numéro peut appartenir aujourd'hui à un tout autre programme.
    beforeBoot = seen < Date.now() - os.uptime() * 1000 - 60000;
  // Nous tenons la garde qu'il tenait : il est mort, quel que soit le programme qui porte aujourd'hui son numéro.
  if (host === os.hostname() && guard && held === guard.id) return true;
  // Même numéro que nous : nous venons de démarrer, ce verrou est donc celui d'un ancien processus (conteneur relancé).
  if (host === os.hostname() && Number.isInteger(pid)) return pid === process.pid || beforeBoot || !alive(pid);
  return Date.now() - seen > SILENT;
}
function refusal(file) {
  let who = "fichier de verrou effacé, mais JobPilot tourne encore";
  try {
    const { pid, host } = owner(file);
    who = host === os.hostname() ? "processus " + pid : host ? "machine " + host : "verrou d’une ancienne version";
  } catch {
    // Effacé à la main : la garde, elle, est toujours tenue.
  }
  return Object.assign(
    Error("JobPilot est déjà ouvert sur ces données (" + who + "). Ferme-le d’abord. Fichier : " + file),
    {
      code: "EEXIST",
      advice: "JobPilot est déjà ouvert sur ces données. Ferme l’autre fenêtre ou l’autre service, puis relance.",
    },
  );
}

export function runtimeLock(directory, { guard: takeGuard = systemGuard } = {}) {
  const file = path.join(directory, NAME),
    guard = takeGuard(directory);
  // Un processus vivant tient la garde : ni l'horloge, ni un numéro, ni un fichier effacé n'y changent rien.
  if (guard === false) throw refusal(file);
  try {
    return hold(file, guard);
  } catch (e) {
    guard?.close();
    throw e;
  }
}
function create(file, text) {
  try {
    fs.writeFileSync(file, text, { flag: "wx", mode: 0o600 });
  } catch (e) {
    // Disque plein : un verrou vide, que personne ne tient, bloquerait le prochain démarrage.
    if (e.code !== "EEXIST") fs.rmSync(file, { force: true });
    throw e;
  }
}
/**
 * Pose le verrou d'un seul coup, déjà rempli. Créé puis écrit, il restait vide si l'application était coupée entre les
 * deux, et un verrou vide ne dit pas à qui il est : le démarrage suivant était refusé pendant vingt minutes.
 */
function place(file, text, guard) {
  if (!guard) return create(file, text); // rien ne prouve que nous sommes seuls à préparer un verrou
  const draft = file + ".nouveau";
  fs.rmSync(draft, { force: true }); // reste d'une coupure
  try {
    create(draft, text);
    try {
      fs.linkSync(draft, file); // refusé si le verrou existe
    } catch (e) {
      if (e.code === "EEXIST") throw e;
      create(file, text); // disque sans liens, une clé USB par exemple
    }
  } finally {
    fs.rmSync(draft, { force: true, maxRetries: 5, retryDelay: 50 });
  }
}
function hold(file, guard) {
  const mine = JSON.stringify({
    pid: process.pid,
    host: os.hostname(),
    id: randomBytes(8).toString("hex"),
    ...(guard ? { guard: guard.id } : {}),
  });
  for (let attempt = 0; ; attempt++) {
    try {
      place(file, mine, guard);
      break;
    } catch (e) {
      if (e.code !== "EEXIST") throw e;
      let gone;
      try {
        gone = abandoned(file, guard);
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
    guard?.close(); // en dernier : le fichier a disparu quand le suivant peut entrer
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
