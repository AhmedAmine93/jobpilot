// Recette JP-147 (ASVS 5.4.3) : l'antivirus du PC contrôle chaque document reçu, avant toute lecture.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { antivirus, assertHarmless } from "../lib/antivirus.mjs";
import { startServer } from "./helpers/server.mjs";

// Fichier d'essai public des antivirus, sans danger. Assemblé ici pour que le dépôt n'en contienne pas de copie.
const EICAR = ["X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR", "STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"].join("-");
const fake = (script) => ({
  name: "Contrôle fictif",
  command: process.execPath,
  args: (file) => ["-e", script, file],
  read: (code) => ({ 0: "clean", 1: "infected" })[code] ?? "failed",
});
const READ = 'const t=require("fs").readFileSync(process.argv[1],"utf8");process.exit(t.includes("EICAR")?1:0)';
const leftovers = () => fs.readdirSync(os.tmpdir()).filter((name) => name.startsWith("jp-controle-"));

test("JP-147 : document infecté refusé, sain accepté, contrôle impossible signalé, aucun fichier oublié", async () => {
  const before = leftovers().length;
  const scan = (text, script = READ, more = {}) =>
    assertHarmless(Buffer.from(text), { scanner: fake(script), ...more });
  assert.equal(await scan("CV fictif"), "clean");
  await assert.rejects(scan(EICAR), { status: 422, message: /ni lu ni gardé/ });
  assert.equal(await scan("CV fictif", "process.exit(7)"), "failed");
  assert.equal(await scan("CV fictif", "setInterval(()=>{},1000)", { timeout: 300 }), "failed", "contrôle trop long");
  await assert.rejects(scan("retiré", 'require("fs").rmSync(process.argv[1])'), { status: 422 });
  assert.equal(await assertHarmless(Buffer.from(EICAR), { scanner: null }), "absent");
  assert.equal(leftovers().length, before);
});

test(
  "JP-147 : sur le vrai serveur, un document infecté n'est ni importé, ni gardé",
  { skip: process.platform === "win32" && "programme d'essai POSIX" },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-av-")),
      command = path.join(dir, "controle");
    fs.writeFileSync(command, '#!/bin/sh\nfor f; do :; done\nif grep -q EICAR "$f"; then exit 1; fi\nexit 0\n', {
      mode: 0o755,
    });
    const s = await startServer({ JOBPILOT_ANTIVIRUS: command });
    t.after(async () => {
      await s.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    });
    const base64 = Buffer.from("%PDF-1.4\n" + EICAR).toString("base64"),
      { id: profileId } = s.profile;
    for (const [url, body] of [
      ["/api/cv/original", { base64, profileId }],
      ["/api/workshop/document-preview", { base64, profileId, format: "pdf" }],
      ["/api/workshop/import-preview", { base64, format: "csv" }],
    ]) {
      const r = await s.call("POST", url, { body });
      assert.equal(r.status, 422, url + " " + r.text);
    }
    assert.equal((await s.call("GET", "/api/cv/original?profileId=" + profileId)).status, 404);
    const ok = Buffer.from("Poste;Entreprise\nDBA;Fictive").toString("base64");
    const clean = await s.call("POST", "/api/workshop/import-preview", { body: { base64: ok, format: "csv" } });
    assert.equal(clean.data.rows.length, 1);
    assert.equal((await s.call("GET", "/api/protection")).data.documents.antivirus, "Antivirus choisi");
  },
);

test("JP-147 : antivirus réel de ce système", { skip: !antivirus() && "aucun antivirus ici" }, async (t) => {
  const state = await assertHarmless(Buffer.from("CV fictif sans danger"));
  if (state === "failed") return t.skip("antivirus présent mais arrêté");
  assert.equal(state, "clean");
  await assert.rejects(assertHarmless(Buffer.from(EICAR)), { status: 422 });
});
