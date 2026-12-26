// Recette JP-155 : le profil actif change entre le contrôle d'une demande et son écriture.
import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { openData, startServer } from "./helpers/server.mjs";

const until = async (check, what) => {
  for (let i = 0; i < 400; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw Error("Jamais arrivé : " + what);
};
/** Demande brute : le corps peut partir plus tard que les en-têtes. */
const raw = (server, url, body, profile) => {
  const text = JSON.stringify(body);
  const head = [
    "POST " + url + " HTTP/1.1",
    "Host: localhost:" + server.port,
    "Origin: " + server.origin,
    "X-Jobpilot-CSRF: " + server.csrf,
    ...(profile ? ["X-Jobpilot-Profile: " + profile] : []),
    "Content-Type: application/json",
    "Content-Length: " + Buffer.byteLength(text),
  ].join("\r\n");
  return [head + "\r\n\r\n", text];
};
async function twoProfiles(t, env) {
  const server = await startServer(env);
  t.after(server.stop);
  const { data: second } = await server.call("POST", "/api/profiles", {
    body: { label: "Profil fictif B", activate: false },
  });
  const activate = (id) => server.call("POST", "/api/profiles/activate", { body: { id } });
  return { server, first: server.profile.id, second, activate };
}

test("JP-155 : une demande reste sur le profil contrôlé, même si un autre l'active au même instant", async (t) => {
  const { server, first, second, activate } = await twoProfiles(t);
  // Les deux demandes arrivent dans le même paquet : le serveur les traite entrelacées, l'activation passe devant.
  const accepted = [];
  for (let i = 0; i < 12; i++) {
    const job = await server.call("POST", "/api/jobs", {
      body: { title: "Poste " + i, company: "Fictif " + i, category: "Support / SI", description: "SQL" },
    });
    await activate(first);
    const socket = net.connect(server.port, "localhost");
    await once(socket, "connect");
    let answer = "";
    socket.on("data", (chunk) => (answer += chunk));
    const incident = { jobId: job.data.id, kind: "other", reason: "Motif fictif assez long", confirm: true };
    socket.write(
      [
        ...raw(server, "/api/incidents", incident, first),
        ...raw(server, "/api/profiles/activate", { id: second.id }),
      ].join(""),
    );
    while (answer.split("HTTP/1.1 ").length < 3) await new Promise((resolve) => setTimeout(resolve, 5));
    socket.destroy();
    accepted.push(answer.slice(9, 12));
  }
  const db = openData(server.dir);
  t.after(() => db.close());
  const rows = db.prepare("SELECT profile_id FROM career_incidents").all();
  assert.ok(
    accepted.every((status) => ["201", "409"].includes(status)),
    accepted.join(),
  );
  assert.equal(rows.length, accepted.filter((status) => status === "201").length);
  assert.ok(rows.length > 0);
  assert.deepEqual(
    rows.filter((row) => row.profile_id !== first),
    [],
    "écrit chez le second profil après un contrôle passé pour le premier",
  );
});

test("JP-155 : profil changé pendant que le corps arrive, refus net ou écriture attribuée au bon profil", async (t) => {
  const { server, first, second, activate } = await twoProfiles(t);
  const late = async (profile, note) => {
    await activate(first);
    const socket = net.connect(server.port, "localhost");
    await once(socket, "connect");
    let answer = "";
    socket.on("data", (chunk) => (answer += chunk));
    const [head, text] = raw(server, "/api/workshop/note", { kind: "profile", note }, profile);
    socket.write(head + text.slice(0, 10));
    await new Promise((resolve) => setTimeout(resolve, 150));
    await activate(second.id);
    socket.write(text.slice(10));
    await until(() => answer.includes("\r\n\r\n"), "réponse");
    socket.destroy();
    return answer.slice(9, 12);
  };
  assert.equal(await late(first, "avec profil annoncé"), "409");
  assert.equal(await late(null, "sans profil annoncé"), "200");
  await until(
    async () => (await server.call("GET", "/api/support/audit?action=workshop/note")).data.entries.length === 2,
    "audit écrit",
  );
  const db = openData(server.dir);
  const notes = db.prepare("SELECT profile_id FROM workspace_notes").all();
  const trail = db
    .prepare("SELECT profile_id,state FROM audit_log WHERE action LIKE '%workshop/note' ORDER BY seq")
    .all();
  db.close();
  assert.deepEqual(
    notes.map((n) => n.profile_id),
    [second.id],
  );
  assert.deepEqual(
    trail.map((r) => [r.state, r.profile_id]),
    [
      ["refused", second.id],
      ["accepted", second.id],
    ],
    "l'audit nomme le profil réellement modifié",
  );
});

test("JP-155/126 : une recherche en cours garde son profil, qui ne peut pas être supprimé sous elle", async (t) => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "jp-concurrent-"));
  t.after(() => fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const stub = pathToFileURL(path.join(import.meta.dirname, "fixtures/portails-fictifs.mjs")).href;
  const { server, first, second, activate } = await twoProfiles(t, {
    NODE_OPTIONS: "--import=" + stub,
    JOBPILOT_TEST_PORTALS: path.join(work, "portails.txt"),
    JOBPILOT_TEST_PORTAL_DELAY: "2500",
  });
  const send = async (url, body) => {
    const r = await server.call("POST", url, { body });
    assert.ok(r.status < 300, url + " : " + r.text);
    return r.data;
  };
  await send("/api/watch/browser", { sites: [], includeApis: true });
  await send("/api/watch/boards", { boards: "lever:exemple-fictif:Exemple Fictif Un" });
  await send("/api/watch/config", { id: "principale", keywords: "SQL", location: "", days: 14 });
  await server.call("GET", "/api/backup"); // Choisit le mot de passe local avant la course.
  await activate(second.id);
  const search = server.call("POST", "/api/watch/search", { body: { id: "principale", import: true } });
  await new Promise((resolve) => setTimeout(resolve, 200));
  await activate(first);
  const { data: preview } = await server.call("GET", "/api/privacy/profile?id=" + second.id);
  const remove = () =>
    server.call("DELETE", "/api/privacy/profile", {
      body: { profileId: second.id, label: preview.label, expectedVersion: preview.version, confirm: true },
    });
  const early = await remove();
  assert.equal(early.status, 409, early.text);
  assert.match(early.data.error, /Attends la fin/);
  assert.equal((await search).status, 200);
  const db = openData(server.dir);
  const found = db.prepare("SELECT DISTINCT profile_id FROM career_activity WHERE event_type LIKE 'search.%'").all();
  db.close();
  assert.deepEqual(
    found.map((r) => r.profile_id),
    [second.id],
    "les résultats restent à celui qui a cherché",
  );
  assert.equal((await remove()).status, 200);
});
