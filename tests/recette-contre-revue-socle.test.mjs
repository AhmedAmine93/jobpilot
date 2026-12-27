// Contre-revue du 27 décembre 2026 : A05 (JP-143), A07 (couplage HTTP) et écriture sans progression (JP-123, JP-166).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { activityRepository } from "../lib/activity.mjs";
import { auditLog } from "../lib/audit.mjs";
import { recruiterWatch } from "../lib/recruiter-watch.mjs";
import { SealedDatabase } from "../server/storage/sealed-database.mjs";
import { writeBase, writeDurably } from "../server/storage/sealed-file.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test("A05 : une prise de contact coupée en plein envoi est tracée une fois, et jamais renvoyée, après deux redémarrages", async () => {
  const db = new DatabaseSync(":memory:"),
    audit = auditLog(db),
    activity = activityRepository(db, { audit });
  let sent = 0;
  const start = () =>
    recruiterWatch(db, {
      seal: JSON.stringify,
      unseal: JSON.parse,
      activity,
      importOffer: () => assert.fail("aucun import"),
      profile: () => ({ id: "p1", name: "Camille Test", version: 1 }),
      accounts: {
        prepare: () => ({ id: "intention", digest: "d" }),
        execute: () => {
          sent++;
          return new Promise(() => {}); // le PC s'arrête pendant l'envoi
        },
      },
    });
  const watcher = start();
  const contact = watcher.addContact("p1", {
    company: "Société Fictive",
    name: "Alex",
    role: "Recrutement",
    sourceUrl: "https://example.com/equipe",
    channel: "email",
    destination: "rh@example.invalid",
    confirmProfessional: true,
  });
  const { id } = watcher.prepareEmail("p1", contact.id, {
    accountId: "a1",
    expectedVersion: 1,
    subject: "Bonjour",
    body: "Texte relu",
    versionId: null,
    confirm: true,
  });
  void watcher.executeEmail("p1", id, { digest: "d", confirm: true });
  const state = () => db.prepare("SELECT state FROM recruiter_outreach WHERE id=?").get(id).state;
  const traced = () => audit.rows().filter((r) => r.action === "watcher.outreach.uncertain");
  assert.deepEqual([state(), sent, traced().length], ["sending", 1, 0]);
  for (const restart of [1, 2]) {
    const again = start();
    assert.equal(state(), "uncertain");
    assert.deepEqual(
      traced().map((r) => [r.target, r.state, r.profile_id]),
      [[id, "uncertain", "p1"]],
      "redémarrage " + restart,
    );
    assert.equal(activity.list({ eventType: "watcher.outreach.uncertain" }).events.length, 1);
    await assert.rejects(again.executeEmail("p1", id, { digest: "d", confirm: true }), { status: 409 });
    assert.throws(() => again.draft("p1", contact.id), { status: 409 }, "pas de second message au même contact");
  }
  assert.equal(sent, 1);
  assert.ok(audit.verify().ok);
  assert.doesNotMatch(fs.readFileSync(path.join(root, "docs/AUDIT.md"), "utf8"), /n'est \*\*pas\*\* audité/);
});

test("A07 : aucun cycle d'import dans le serveur, les bibliothèques et l'interface partagée", () => {
  const graph = new Map(),
    cycles = [];
  const imports = (file) => {
    if (!graph.has(file))
      graph.set(
        file,
        [...fs.readFileSync(file, "utf8").matchAll(/(?:^|[\n;])\s*(?:import|export)\b[^;"']*?["'](\.[^"']+)["']/g)]
          .map(([, target]) => path.resolve(path.dirname(file), target))
          .filter((target) => target.endsWith(".mjs") && fs.existsSync(target)),
      );
    return graph.get(file);
  };
  const done = new Set();
  const visit = (file, trail) => {
    if (trail.includes(file))
      return cycles.push([...trail.slice(trail.indexOf(file)), file].map((f) => path.relative(root, f)).join(" → "));
    if (done.has(file)) return;
    for (const target of imports(file)) visit(target, [...trail, file]);
    done.add(file);
  };
  visit(path.join(root, "server.mjs"), []);
  for (const dir of ["server", "lib", "public", "mobile"])
    for (const name of fs.readdirSync(path.join(root, dir), { recursive: true }))
      if (name.endsWith(".mjs")) visit(path.join(root, dir, name), []);
  assert.ok(graph.size > 150, "graphe réellement parcouru : " + graph.size);
  assert.deepEqual(cycles, []);
});

test("un disque qui n'écrit plus rien sans le dire arrête l'écriture, au lieu de la répéter sans fin", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-zero-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "cv.pdf"),
    old = randomBytes(3000);
  writeDurably(file, [old]);
  const key = randomBytes(32),
    plain = path.join(dir, "modele.sqlite"),
    model = new DatabaseSync(plain);
  model.exec("CREATE TABLE t(v TEXT); INSERT INTO t VALUES('avant')");
  model.close();
  writeBase(path.join(dir, "jobpilot.base"), key, fs.readFileSync(plain));
  const db = new SealedDatabase(dir, key);
  let calls = 0;
  t.mock.method(fs, "writeSync", () => {
    if (++calls > 1000) throw Error("boucle sans fin");
    return 0;
  });
  assert.throws(() => writeDurably(file, [randomBytes(3000)]), { code: "ENOSPC" });
  assert.throws(
    () => db.exec("INSERT INTO t VALUES('perdue')"),
    (e) => !/boucle/.test(e.message),
  );
  assert.ok(calls < 10, calls + " essais");
  t.mock.restoreAll();
  assert.ok(fs.readFileSync(file).equals(old), "l'ancien fichier est intact");
  assert.ok(!fs.existsSync(file + ".new"), "aucun reste");
  db.exec("INSERT INTO t VALUES('après')");
  db.close();
  const again = new SealedDatabase(dir, key);
  assert.deepEqual(
    again
      .prepare("SELECT v FROM t")
      .all()
      .map((r) => r.v),
    ["avant", "après"],
  );
  again.close();
});
