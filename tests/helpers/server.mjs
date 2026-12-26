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

/** Lit la base d'un dossier de données, en clair ou chiffrée. */
export const openData = (dir) =>
  isSealed(dir)
    ? new SealedDatabase(dir, useKey(loadMaster(dir), "base"), { readOnly: true })
    : new DatabaseSync(path.join(dir, "jobpilot.sqlite"), { readOnly: true });

/** `JOBPILOT_DATA` dans `env` : redémarre sur un dossier existant, qui est alors conservé à l'arrêt. */
export async function startServer(env = {}) {
  const dir = env.JOBPILOT_DATA || fs.mkdtempSync(path.join(os.tmpdir(), "jp-recette-"));
  const probe = net.createServer();
  probe.listen(0, "localhost");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("../..", import.meta.url),
    env: { ...process.env, PORT: String(port), JOBPILOT_DATA: dir, JOBPILOT_MOBILE: "0", JOBPILOT_PUSH: "0", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (output += chunk));
  await Promise.race([once(child.stdout, "data"), once(child, "exit").then(() => Promise.reject(Error(output)))]);
  const origin = "http://localhost:" + port;
  let csrf = "";
  const call = (method, url, { headers = {}, body, raw } = {}) =>
    new Promise((resolve, reject) => {
      const payload = raw ?? (body === undefined ? undefined : JSON.stringify(body));
      const request = http.request(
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
      request.on("error", reject);
      request.end(payload);
    });
  // Un arrêt au démarrage écrit aussi une ligne : c'est elle qui explique l'échec.
  const boot = await call("GET", "/api/bootstrap").catch(async (e) => {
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
      await exited;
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
