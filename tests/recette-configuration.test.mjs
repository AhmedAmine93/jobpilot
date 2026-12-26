import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { settingHistory, TRACKED } from "../server/storage/setting-history.mjs";
import { startServer } from "./helpers/server.mjs";

test("JP-340 : seuls les vrais changements sont gardés, jamais un secret ni un état technique", () => {
  const db = new DatabaseSync(":memory:"),
    values = new Map();
  const history = settingHistory(db, { get: (k) => values.get(k) ?? null, set: (k, v) => values.set(k, v) });
  history.set("resourcePolicy", { cloudCalls: 1 });
  history.set("resourcePolicy", { cloudCalls: 1 });
  history.set("watchPresets", [{ id: "a", keywords: "SQL", lastRun: "1" }]);
  history.set("watchPresets", [{ id: "a", keywords: "SQL", lastRun: "2", lastResult: { found: 3 } }]);
  for (const secret of ["ai", "outlookConfig", "watchCredentials", "gmailAccount"])
    history.set(secret, "SECRET-FICTIF");
  assert.deepEqual(
    history.list().map((c) => c.key),
    ["watchPresets", "resourcePolicy"],
  );
  assert.equal(values.get("ai"), "SECRET-FICTIF", "le réglage lui-même est bien écrit");
  assert.doesNotMatch(JSON.stringify(db.prepare("SELECT * FROM setting_changes").all()), /SECRET-FICTIF/);
  for (const key of Object.keys(TRACKED)) assert.doesNotMatch(key, /secret|token|credential|password|^ai$/i);
  for (let i = 0; i < 520; i++) history.set("privacyRetentionDays", i + 30);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM setting_changes").get().n, 500, "historique borné");
  db.close();
});

test(
  "JP-340 : vue complète, diagnostic, retour en arrière validé et budget payant protégé",
  { timeout: 40000 },
  async (t) => {
    const server = await startServer();
    t.after(server.stop);
    const { call } = server;
    const view = async () => (await call("GET", "/api/configuration")).data;
    const first = await view();
    assert.deepEqual(
      first.sections.map((s) => s.label),
      ["Quotas et seuils", "Agents", "Modèle et matériel", "Horaires", "Comptes", "Notifications", "Sécurité"],
    );
    assert.ok(!first.checks.some((c) => c.level === "bloquant"));
    // Ollama n'existe pas ici : choisir un modèle local doit être signalé.
    await call("POST", "/api/inference/config", { body: { mode: "local", model: "petit", localLimit: 3 } });
    assert.ok((await view()).checks.some((c) => c.level === "bloquant" && /petit/.test(c.text)));
    const change = (await view()).history.find((h) => h.key === "inference");
    assert.equal(change.after.mode, "local");
    assert.equal((await call("POST", "/api/configuration/restore", { body: { id: change.id } })).status, 400);
    const restored = await call("POST", "/api/configuration/restore", { body: { id: change.id, confirm: true } });
    assert.equal(restored.status, 200);
    assert.match(JSON.stringify(restored.data.sections), /"Moteur","Règles"/);
    assert.equal(restored.data.history[0].key, "inference", "le retour est lui-même tracé");

    // Baisser le budget, puis vouloir revenir au budget plus haut : accord à part.
    const lowered = await call("POST", "/api/workshop/resources", { body: { cloudCalls: 0, confirm: true } });
    assert.equal(lowered.status, 200, JSON.stringify(lowered.data));
    const budget = (await view()).history.find((h) => h.key === "resourcePolicy");
    assert.equal(budget.opensSpending, true);
    const restore = (body) =>
      call("POST", "/api/configuration/restore", { body: { id: budget.id, confirm: true, ...body } });
    assert.equal((await restore({})).status, 403);
    assert.equal((await restore({ paidConsent: true })).status, 200);
    assert.equal(
      (await call("POST", "/api/configuration/restore", { body: { id: 99999, confirm: true } })).status,
      404,
    );
    await call("PATCH", "/api/queue/config", { body: { paused: true } });
    assert.ok((await view()).checks.some((c) => /pause/.test(c.text)));
  },
);
