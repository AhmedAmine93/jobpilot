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
function dead({ pid, host, guard: held }, seen, guard) {
  // Dernier signe avant le démarrage du PC : le numéro peut appartenir aujourd'hui à un tout autre programme.
  const beforeBoot = seen < Date.now() - os.uptime() * 1000 - 60000;
  // Nous tenons la garde qu'il tenait : il est mort, quel que soit le programme qui porte aujourd'hui son numéro.
  if (host === os.hostname() && guard && held === guard.id) return true;
  // Même numéro que nous : nous venons de démarrer, ce verrou est donc celui d'un ancien processus (conteneur relancé).
  if (host === os.hostname() && Number.isInteger(pid)) return pid === process.pid || beforeBoot || !alive(pid);
  return Date.now() - seen > SILENT;
}
/** Restes de la pose d'un verrou, à côté de lui. */
function remains(file) {
  const folder = path.dirname(file);
  return fs
    .readdirSync(folder)
    .filter((name) => name.startsWith(NAME + ".") && /\.(?:nouveau|ancien)$/.test(name))
    .map((name) => path.join(folder, name));
}
/**
 * Verrou à moitié écrit : seul, il ne dit pas à qui il est, et il est refusé. Sa préparation, toujours complète avant
 * qu'il existe, le dit. Il est abandonné si tous ceux qui préparaient un verrou qui commence ainsi ont disparu ; un
 * seul vivant, et il est refusé.
 */
function unfinished(file, text, guard) {
  const drafts = remains(file)
    .filter((name) => name.endsWith(".nouveau"))
    .map((name) => ({ ...owner(name), seen: fs.statSync(name).mtimeMs }))
    .filter((draft) => draft.host && draft.text.startsWith(text));
  if (!drafts.length || !drafts.every((draft) => dead(draft, draft.seen, guard))) return false;
  // Un vivant remplit le verrou avant d'effacer sa préparation : relu ici, il a donc changé.
  return fs.readFileSync(file, "utf8") === text;
}
function abandoned(file, guard) {
  const held = owner(file);
  return dead(held, fs.statSync(file).mtimeMs, guard) || (!held.host && unfinished(file, held.text, guard));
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
    // `flush` : après une panne de courant non plus, le fichier n'est pas vide.
    fs.writeFileSync(file, text, { flag: "wx", mode: 0o600, flush: true });
  } catch (e) {
    // Disque plein : un verrou vide, que personne ne tient, bloquerait le prochain démarrage.
    if (e.code !== "EEXIST") fs.rmSync(file, { force: true });
    throw e;
  }
}
/**
 * Pose le verrou d'un seul coup, déjà rempli : préparé à côté, puis lié. Sur un disque sans liens, une clé USB par
 * exemple, il est créé puis écrit ; la préparation reste à côté jusqu'au bout, pour dire à qui il était si
 * l'application est coupée entre les deux.
 */
function place(file, text) {
  const draft = file + "." + randomBytes(6).toString("hex") + ".nouveau";
  try {
    create(draft, text);
    try {
      fs.linkSync(draft, file); // refusé si le verrou existe
    } catch (e) {
      if (e.code === "EEXIST") throw e;
      create(file, text);
    }
  } finally {
    sweep([draft]);
  }
}
/** Un reste qu'on ne peut pas effacer n'empêche pas de démarrer : le prochain démarrage réessaie. */
function sweep(files) {
  for (const file of files)
    try {
      fs.rmSync(file, { force: true, maxRetries: 5, retryDelay: 50 });
    } catch {
      // Tenu par un antivirus, par exemple.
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
      place(file, mine);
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
  sweep(remains(file)); // le verrou est à nous : ces restes viennent de coupures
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
