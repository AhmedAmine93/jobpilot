import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { openData, startServer } from "./helpers/server.mjs";

const contact = {
  company: "Société Fictive",
  name: "Camille Exemple",
  role: "Responsable recrutement",
  sourceUrl: "https://recrutement.exemple-fictif.fr/equipe",
  channel: "email",
  destination: "camille@exemple-fictif.fr",
  confirmProfessional: true,
};
const corrected = { company: "Société Fictive", name: "Camille E.", role: "DRH", sourceUrl: contact.sourceUrl };

test("JP-319 : carnet du profil : ajout sourcé, doublon reconnu, correction, export et effacement", async (t) => {
  const s = await startServer();
  t.after(s.stop);
  const { id: profileId } = s.profile;
  const watcher = (operation, body) => s.call("POST", "/api/watcher/" + operation, { body: { ...body, profileId } });
  const contacts = async () => (await s.call("GET", "/api/watcher")).data.contacts;

  const refused = await watcher("contact", { ...contact, confirmProfessional: false });
  assert.equal(refused.status, 403, "sans confirmation du caractère professionnel, rien n'est gardé");
  assert.equal((await watcher("contact", { ...contact, sourceUrl: "http://192.168.1.4/x" })).status, 400);
  const { id } = (await watcher("contact", contact)).data;
  const again = await watcher("contact", { ...contact, destination: "CAMILLE@exemple-fictif.fr" });
  assert.deepEqual([again.data.id, again.data.duplicate], [id, true], "même canal, même contact");
  const [saved] = await contacts();
  for (const key of ["company", "role", "channel", "sourceUrl", "verified"]) assert.ok(saved[key], key);

  assert.equal((await watcher("edit-contact/" + id, corrected)).status, 403, "correction sans confirmation");
  const other = { ...corrected, confirmProfessional: true, destination: "autre@exemple-fictif.fr" };
  assert.equal((await watcher("edit-contact/" + id, other)).status, 400, "le canal ne se remplace pas");
  assert.equal((await watcher("edit-contact/" + id, { ...corrected, confirmProfessional: true })).status, 200);
  assert.equal((await contacts())[0].role, "DRH");

  // L'export du profil est lisible sans la clé de ce PC.
  const file = await s.call("POST", "/api/privacy/profile/export", { body: { profileId, confirm: true } });
  assert.equal(file.data.rows.recruiter_contacts[0].payload.destination, contact.destination);

  assert.equal((await watcher("delete-contact/" + id, {})).status, 400, "effacement sans confirmation");
  assert.deepEqual((await watcher("delete-contact/" + id, { confirm: true })).data, { removed: true, kept: null });
  assert.deepEqual(await contacts(), []);
  assert.equal((await watcher("edit-contact/" + id, { ...corrected, confirmProfessional: true })).status, 404);
});

test("JP-319/320 : une personne opposée puis effacée ne peut pas être recontactée, et n'est plus lisible", async (t) => {
  const s = await startServer({ JOBPILOT_ENCRYPT: "0" });
  t.after(s.stop);
  const { id: profileId } = s.profile;
  const watcher = (operation, body) => s.call("POST", "/api/watcher/" + operation, { body: { ...body, profileId } });
  const { id } = (await watcher("contact", contact)).data;
  await watcher("block/" + id, { confirm: true });
  const erased = await watcher("delete-contact/" + id, { confirm: true });
  assert.equal(erased.data.kept, "opposition");
  const file = await s.call("POST", "/api/privacy/profile/export", { body: { profileId, confirm: true } });
  assert.doesNotMatch(JSON.stringify(file.data.rows.recruiter_contacts), /camille|exemple-fictif|DRH/i);
  const back = await watcher("contact", contact);
  assert.equal(back.data.duplicate, true);
  assert.equal(back.data.blocked, 1, "l'opposition a survécu à l'effacement");
  assert.equal((await watcher("draft/" + id, {})).status, 404);

  // Prise de contact déclarée puis effacement : le délai de sept jours tient toujours.
  const second = (await watcher("contact", { ...contact, destination: "alex@exemple-fictif.fr" })).data.id;
  assert.equal((await watcher("record/" + second, { confirm: true })).status, 201);
  assert.equal((await watcher("delete-contact/" + second, { confirm: true })).data.kept, "historique");
  const returned = await watcher("contact", { ...contact, destination: "alex@exemple-fictif.fr" });
  assert.equal(returned.data.id, second);
  assert.equal((await watcher("draft/" + second, {})).status, 409, "contacté il y a moins de sept jours");
  assert.equal((await s.call("GET", "/api/watcher/replies")).status, 200);
});

test("JP-012/096/331 : supprimer un profil vide toutes ses tables, y compris les plus récentes, et aucune autre", async (t) => {
  const s = await startServer();
  t.after(s.stop);
  const { data: other } = await s.call("POST", "/api/profiles", { body: { label: "Profil jetable", cv: "CV fictif" } });
  await s.call("POST", "/api/profiles/activate", { body: { id: other.id } });
  const source = { platform: "careers", url: "https://emploi.exemple-fictif.fr/jobs", company: "Fictive", auto: false };
  for (const [operation, body] of [
    ["source", { ...source, authorized: true }],
    ["contact", contact],
    ["config", { keywords: "data", location: "Paris" }],
  ]) {
    const r = await s.call("POST", "/api/watcher/" + operation, { body: { ...body, profileId: other.id } });
    assert.ok(r.status < 300, operation + " " + r.text);
  }
  await s.call("POST", "/api/workshop/note", { body: { kind: "profile", note: "Note jetable" } });
  await s.call("POST", "/api/profiles/activate", { body: { id: s.profile.id } });
  await s.call("POST", "/api/watcher/contact", { body: { ...contact, profileId: s.profile.id } });

  const rows = () => {
    const db = openData(s.dir),
      found = {};
    for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
      const columns = db.prepare("PRAGMA table_info(" + name + ")").all();
      if (!columns.some((c) => c.name === "profile_id")) continue;
      for (const { profile_id: p } of db.prepare("SELECT profile_id FROM " + name).all())
        (found[p] ||= new Set()).add(name);
    }
    db.close();
    return found;
  };
  const before = rows();
  for (const table of [
    "watch_publication_sources",
    "recruiter_contacts",
    "recruiter_watch_settings",
    "workspace_notes",
  ])
    assert.ok(before[other.id].has(table), table);
  const { version } = (await s.call("GET", "/api/candidate?profileId=" + other.id)).data;
  const gone = await s.call("DELETE", "/api/privacy/profile", {
    body: { profileId: other.id, label: "Profil jetable", expectedVersion: version, confirm: true },
  });
  assert.equal(gone.status, 200, gone.text);
  const after = rows();
  // Le journal d'audit est la preuve de la suppression : il reste, sans donnée du profil.
  assert.deepEqual([...(after[other.id] || [])], ["audit_log"]);
  assert.ok(after[s.profile.id].has("recruiter_contacts"), "l'autre profil est intact");
});

test("JP-123 : version de Node trop ancienne ou chiffrement impossible, l'application refuse au lieu d'écrire en clair", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-clair-"));
  const probe = path.join(dir, "essai.mjs"),
    data = path.join(dir, "donnees");
  fs.mkdirSync(data);
  const open = new URL("../server/storage/open.mjs", import.meta.url),
    guard = new URL("../lib/crash-guard.mjs", import.meta.url);
  const env = { ...process.env };
  delete env.JOBPILOT_ENCRYPT;
  const run = () => spawnSync(process.execPath, [probe], { encoding: "utf8", env });
  try {
    fs.writeFileSync(
      probe,
      `import { DatabaseSync } from "node:sqlite";
       DatabaseSync.prototype.serialize = () => { throw Error("absent"); };
       const { openStorage } = await import(${JSON.stringify(open.href)});
       openStorage(${JSON.stringify(data)}, { sealNew: true });`,
    );
    const failed = run();
    assert.notEqual(failed.status, 0);
    assert.match(failed.stderr, /aucune donnée n’a été créée/);
    assert.deepEqual(
      fs.readdirSync(data).filter((f) => f.includes("jobpilot")),
      [],
    );
    fs.writeFileSync(
      probe,
      `Object.defineProperty(process.versions, "node", { value: "22.24.0" });
       await import(${JSON.stringify(guard.href)}); console.log("démarré");`,
    );
    const old = run();
    assert.equal(old.status, 1);
    assert.match(old.stderr, /Node\.js 24 ou plus récent/);
    assert.doesNotMatch(old.stdout, /démarré/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
