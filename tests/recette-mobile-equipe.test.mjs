// Lots 03 à 06 sur le canal du téléphone : équipe, navigateur, Reporting et appel, avec des droits séparés.
// Ce canal est éprouvé en vrai HTTPS. Ce n'est pas un iPhone : Safari et son micro restent à essayer à la main.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { rankNetworks } from "../server/modules/mobile/networks.mjs";
import { startServer } from "./helpers/server.mjs";
import { startMobile } from "./helpers/mobile.mjs";

test("Droits : piloter l'équipe et parler à Reporting se demandent à part", { timeout: 60000 }, async (t) => {
  const x = await startMobile();
  t.after(x.stop);
  const old = await x.pair(["activity", "control"]),
    team = await x.pair(["activity", "team"]),
    talk = await x.pair(["activity", "assistant"]);
  const go = (method, url, device, body) => x.phone(method, "/api/v1/" + url, { cookie: device.cookie, body });
  assert.equal((await go("POST", "team/start", old, { confirm: true })).status, 403, "un ancien accord ne s'étend pas");
  assert.equal((await go("POST", "assistant/conversations", team, {})).status, 403);
  assert.equal((await go("GET", "team", talk)).status, 403);

  assert.equal((await go("POST", "team/start", team, {})).status, 400, "confirmation exigée");
  const started = await go("POST", "team/start", team, { confirm: true });
  assert.deepEqual([started.status, started.data.active, started.data.agents.length], [202, true, 22]);
  const set = await go("PATCH", "team/agents/performance", team, { everyMinutes: 60, enabled: false });
  const agent = set.data.agents.find((a) => a.role === "performance");
  assert.deepEqual([agent.enabled, agent.everyMinutes], [false, 60]);
  assert.equal((await go("POST", "team/agents/hunter/run", team, { confirm: true })).status, 409, "aucune source");
  assert.equal((await go("GET", "team", team)).data.active, true);
  let runs;
  for (let i = 0; i < 60 && !runs?.length; i++) {
    runs = (await go("GET", "executions?role=security", team)).data.executions.filter((r) => r.finishedAt);
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal((await go("GET", "executions/" + runs[0].id, team)).data.agent, "Cybersécurité");
  assert.deepEqual((await go("GET", "browser", team)).data.sessions, []);
  assert.equal((await go("POST", "browser/sessions/inconnue/close", team, {})).status, 404);
  assert.equal((await go("POST", "browser/sessions/inconnue/effacer", team, {})).status, 404);
  assert.equal((await go("POST", "team/stop", team, { confirm: true, cancel: true })).data.active, false);

  await x.server.call("DELETE", "/api/mobile/devices/" + team.device.id, { body: { confirm: true } });
  assert.equal((await go("GET", "team", team)).status, 401, "révoqué : plus rien");
});

test("Autre profil actif sur le PC : le téléphone n'agit pas à sa place", { timeout: 60000 }, async (t) => {
  const x = await startMobile();
  t.after(x.stop);
  const device = await x.pair(["activity", "team", "assistant"]);
  const other = await x.server.call("POST", "/api/profiles", {
    body: { label: "Autre", cv: "Autre", activate: false },
  });
  await x.server.call("POST", "/api/profiles/activate", { body: { id: other.data.id } });
  for (const [method, url, body] of [
    ["GET", "team"],
    ["POST", "team/start", { confirm: true }],
    ["GET", "assistant"],
    ["POST", "assistant/conversations", {}],
    ["GET", "voice"],
  ])
    assert.equal((await x.phone(method, "/api/v1/" + url, { cookie: device.cookie, body })).status, 409, url);
});

test(
  "Reporting au téléphone : réponse au fil de l'eau, action prouvée, refus, historique, voix soumise à l'accord",
  { timeout: 60000 },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-tel-")),
      file = path.join(dir, "ollama.json");
    fs.writeFileSync(file, JSON.stringify({ down: true }));
    const x = await startMobile({
      JP_OLLAMA: file,
      NODE_OPTIONS: "--import=" + pathToFileURL(path.resolve("tests/fixtures/ollama-pilote.mjs")).href,
    });
    t.after(async () => {
      await x.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    });
    const device = await x.pair(["activity", "assistant"]);
    const go = (method, url, body) => x.phone(method, "/api/v1/" + url, { cookie: device.cookie, body });
    const { id } = (await go("POST", "assistant/conversations", {})).data;
    const ask = async (text) => {
      const r = await go("POST", "assistant/conversations/" + id + "/messages", { text });
      assert.equal(r.status, 200, r.text);
      return r.text
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l));
    };
    const events = await ask("Lance le Guetteur");
    assert.deepEqual([events[0].type, events.at(-1).type], ["question", "done"]);
    assert.equal(events.at(-1).message.action.ok, true);
    assert.equal((await x.server.call("GET", "/api/executions?role=watcher")).data.executions.length, 1);
    const refused = (await ask("Envoie ma candidature à Alpha")).at(-1).message;
    assert.equal(refused.action, null);
    assert.equal((await go("GET", "assistant/conversations/" + id)).data.messages.length, 4);
    assert.equal((await go("GET", "voice")).data.settings.enabled, false);
    assert.equal((await go("POST", "voice/hear", { audio: "AAAA" })).status, 403, "accord donné sur le PC seulement");
    assert.equal((await go("PATCH", "voice", { enabled: true })).status, 404, "le téléphone ne change pas l'accord");
    assert.equal((await go("POST", "assistant/conversations", { a: "A".repeat(300_000) })).status, 413);
    assert.equal((await go("POST", "voice/hear", { audio: "A".repeat(1_500_000) })).status, 413);
  },
);

test("Canal : ouvert et fermé depuis l'écran, sans redémarrer ni variable", { timeout: 60000 }, async () => {
  const s = await startServer({ JOBPILOT_MOBILE: "" });
  const status = async () => (await s.call("GET", "/api/mobile/status")).data;
  const channel = (enabled) => s.call("POST", "/api/mobile/channel", { body: { confirm: true, enabled } });
  try {
    assert.deepEqual([(await status()).enabled, (await status()).forced], [false, false], "fermé par défaut");
    assert.equal((await channel(true)).status, 409, "certificat d'abord");
    const port = 20000 + Math.floor(Math.random() * 20000);
    await s.call("POST", "/api/mobile/certificate", { body: { confirm: true, host: "127.0.0.1", port } });
    assert.equal((await status()).enabled, false, "un certificat n'ouvre rien");
    assert.equal((await s.call("POST", "/api/mobile/channel", { body: { enabled: true } })).status, 400);
    await channel(true);
    let live;
    for (let i = 0; i < 40 && !live?.enabled; i++) {
      live = await status();
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.deepEqual([live.enabled, live.origin], [true, "https://127.0.0.1:" + port]);
    assert.equal((await channel(false)).data.enabled, false);
  } finally {
    await s.stop();
  }
});

test("Réseaux : la carte qui sert vraiment d'abord, les cartes virtuelles à la fin", () => {
  const v4 = (address) => [{ family: "IPv4", internal: false, address }];
  const cards = {
    "vEthernet (WSL)": v4("172.28.16.1"),
    "VirtualBox Host-Only Network": v4("192.168.56.1"),
    Tailscale: v4("100.101.102.103"),
    "Wi-Fi": v4("192.168.1.23"),
    Ethernet: v4("192.168.1.40"),
    Loopback: [{ family: "IPv4", internal: true, address: "127.0.0.1" }],
    Public: v4("8.8.8.8"),
  };
  const ranked = rankNetworks(cards, "192.168.1.40");
  assert.deepEqual(
    ranked.map((n) => n.name),
    ["Ethernet", "Wi-Fi", "Tailscale", "vEthernet (WSL)", "VirtualBox Host-Only Network"],
  );
  assert.deepEqual(
    ranked.map((n) => n.recommended),
    [true, false, false, false, false],
  );
  assert.equal(
    rankNetworks({ "vEthernet (WSL)": v4("172.28.16.1") })[0].recommended,
    false,
    "jamais une carte virtuelle",
  );
});
