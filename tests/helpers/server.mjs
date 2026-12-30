// Démarre un vrai serveur JobPilot sur un dossier temporaire, avec des données fictives.
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { loadMaster, useKey } from "../../lib/keys.mjs";
import { isSealed, SealedDatabase } from "../../server/storage/sealed-database.mjs";

/** Mot de passe local fictif, choisi seulement si un essai déclenche une action sensible. */
export const PASSWORD = "phrase locale des essais";
/** Lit la base d'un dossier de données, en clair ou chiffrée. */
export const openData = (dir) =>
  isSealed(dir)
    ? new SealedDatabase(dir, useKey(loadMaster(dir), "base"), { readOnly: true })
    : new DatabaseSync(path.join(dir, "jobpilot.sqlite"), { readOnly: true });

const CALM = " --import=" + new URL("../fixtures/calm-load.mjs", import.meta.url).href;
const TAKEN = /"process\.crash"[^\n]*EADDRINUSE/;
async function freePort() {
  const probe = net.createServer();
  probe.listen(0, "localhost");
  await once(probe, "listening");
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}
/** `JOBPILOT_DATA` dans `env` : redémarre sur un dossier existant, qui est alors conservé à l'arrêt. */
export async function startServer({ realLoad = false, ...env } = {}) {
  const dir = env.JOBPILOT_DATA || fs.mkdtempSync(path.join(os.tmpdir(), "jp-recette-"));
  const launch = () => {
    const started = spawn(process.execPath, ["server.mjs"], {
      cwd: new URL("../..", import.meta.url),
      env: {
        ...process.env,
        PORT: String(port),
        JOBPILOT_DATA: dir,
        JOBPILOT_MOBILE: "0",
        JOBPILOT_PUSH: "0",
        JOBPILOT_ANTIVIRUS: "0",
        ...env,
        // Une machine d'essai surchargée ferait attendre les agents : la charge a ses propres essais. L'endurance la garde.
        ...(realLoad ? {} : { NODE_OPTIONS: ((env.NODE_OPTIONS ?? process.env.NODE_OPTIONS ?? "") + CALM).trim() }),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    for (const stream of [started.stdout, started.stderr]) stream.on("data", (chunk) => (output += chunk));
    return started;
  };
  let child, port, output;
  // Le port libre trouvé peut être pris par un essai voisin avant que le serveur ne l'ouvre : on en demande un autre.
  for (let attempt = 1; ; attempt++) {
    port = await freePort();
    output = "";
    child = launch();
    try {
      await Promise.race([once(child.stdout, "data"), once(child, "exit").then(() => Promise.reject(Error(output)))]);
      if (!TAKEN.test(output)) break;
      throw Error(output);
    } catch (error) {
      if (attempt === 4 || env.PORT || !TAKEN.test(output)) throw error;
    }
  }
  const origin = "http://localhost:" + port;
  let csrf = "";
  let unlock = "";
  /**
   * Comme l'interface : quand une action sensible réclame le mot de passe local, il est choisi ou donné, puis la même
   * demande repart. `password: false` rend le refus tel quel.
   */
  const call = async (method, url, { password = true, ...options } = {}) => {
    const send = () =>
      request(method, url, {
        ...options,
        headers: { ...(unlock ? { "X-Jobpilot-Unlock": unlock } : {}), ...options.headers },
      });
    const first = await send();
    const asked = ["password-to-create", "password-required"].includes(first.data?.code);
    if (!password || !asked || options.headers?.["X-Jobpilot-Unlock"] !== undefined) return first;
    const secret = { body: { password: PASSWORD } };
    if (first.data.code === "password-to-create") await request("POST", "/api/protection/password", secret);
    const opened = await request("POST", "/api/protection/unlock", secret);
    if (opened.status !== 200) return first;
    unlock = opened.data.token;
    return send();
  };
  const request = (method, url, { headers = {}, body, raw } = {}) =>
    new Promise((resolve, reject) => {
      const payload = raw ?? (body === undefined ? undefined : JSON.stringify(body));
      const outgoing = http.request(
        {
          host: "localhost",
          port,
          method,
          path: url,
          agent: false,
          headers: {
            Host: "localhost:" + port,
            ...(method === "GET" || method === "HEAD"
              ? {}
              : { Origin: origin, "X-Jobpilot-CSRF": csrf, "Content-Type": "application/json" }),
            ...(payload === undefined ? {} : { "Content-Length": Buffer.byteLength(payload) }),
            ...headers,
          },
        },
        (res) => {
          let text = "";
          res.on("data", (chunk) => (text += chunk));
          res.on("end", () => {
            let data = null;
            try {
              data = JSON.parse(text);
            } catch {
              // Réponse non JSON.
            }
            resolve({ status: res.statusCode, headers: res.headers, text, data });
          });
        },
      );
      outgoing.on("error", reject);
      outgoing.end(payload);
    });
  // Un arrêt au démarrage écrit aussi une ligne : c'est elle qui explique l'échec.
  // Après une coupure, le journal parle avant que le serveur n'écoute : tant qu'il vit, on redemande.
  const ready = async (until) => {
    try {
      return await call("GET", "/api/bootstrap");
    } catch (e) {
      if (e.code !== "ECONNREFUSED" || child.exitCode !== null || Date.now() > until) throw e;
      await new Promise((r) => setTimeout(r, 25));
      return ready(until);
    }
  };
  const boot = await ready(Date.now() + 15000).catch(async (e) => {
    if (child.exitCode === null) await Promise.race([once(child, "exit"), new Promise((r) => setTimeout(r, 2000))]);
    throw Error(output || e.message);
  });
  // Refusé quand le serveur redémarre en mode support.
  csrf = boot.data.csrf ?? "";
  // Empreinte des données métier, pour prouver qu'un refus n'a rien modifié. Battement et compteurs réseau à part.
  const snapshot = () => {
    const db = openData(dir);
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT IN ('audit_log','sqlite_sequence','service_runs','resource_egress') ORDER BY name",
      )
      .all();
    const result = Object.fromEntries(
      tables.map(({ name }) => [name, JSON.stringify(db.prepare('SELECT * FROM "' + name + '"').all())]),
    );
    db.close();
    return result;
  };
  async function stop() {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      // Vu une fois : Node 24 reste bloqué en quittant, base fermée, sur l'attente d'un de ses propres fils. L'essai le
      // dit et continue, au lieu de retenir toute la suite. L'arrêt lui-même est éprouvé dans recette-service.
      const stuck = setTimeout(() => {
        console.error("Serveur d'essai bloqué à la sortie depuis 30 s, tué : pid " + child.pid);
        child.kill("SIGKILL");
      }, 30000);
      await exited;
      clearTimeout(stuck);
    }
    if (!env.JOBPILOT_DATA) fs.rmSync(dir, { recursive: true, force: true });
  }
  const exited = () => once(child, "exit").then(([code]) => code);
  /** Coupure brutale, comme une panne de courant du processus. */
  const kill = () => {
    const gone = exited();
    child.kill("SIGKILL");
    return gone;
  };
  return {
    call,
    port,
    pid: child.pid,
    origin,
    csrf,
    profile: boot.data.profile,
    dir,
    snapshot,
    stop,
    kill,
    exited,
    output: () => output,
  };
}

/**
 * Dossier temporaire gardé entre plusieurs démarrages. À la fin, les serveurs sont arrêtés puis le dossier effacé :
 * dans l'autre ordre, Windows refuse d'effacer une base ouverte et le serveur oublié bloque toute la suite.
 */
export function workspace(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix)),
    started = [];
  t.after(async () => {
    for (const server of started) await server.stop();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  const start = async (env = {}) => {
    const server = await startServer({ JOBPILOT_DATA: dir, ...env });
    started.push(server);
    return server;
  };
  return { dir, start };
}

/** `fetch` qui choisit puis donne le mot de passe local quand une action sensible le réclame, comme l'interface. */
export function guardedFetch(origin) {
  let token = "";
  return async (url, options = {}) => {
    const send = () =>
      fetch(url, { ...options, headers: { ...options.headers, ...(token ? { "X-Jobpilot-Unlock": token } : {}) } });
    const first = await send();
    const code = first.status === 403 && (await first.clone().json()).code;
    if (!["password-to-create", "password-required"].includes(code)) return first;
    const post = (what) =>
      fetch(origin + "/api/protection/" + what, {
        method: "POST",
        headers: options.headers,
        body: JSON.stringify({ password: PASSWORD }),
      });
    if (code === "password-to-create") await post("password");
    ({ token } = await (await post("unlock")).json());
    return send();
  };
}
