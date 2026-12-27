// Un refus de démarrer ou un service absent dit quoi faire, sans rien révéler du PC ni de l'utilisateur.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { workspace } from "./helpers/server.mjs";

const launch = (env) =>
  spawnSync(process.execPath, ["server.mjs"], {
    cwd: path.join(import.meta.dirname, ".."),
    env: { ...process.env, JOBPILOT_MOBILE: "0", ...env },
    encoding: "utf8",
    timeout: 30000,
  });

test(
  "démarrer deux fois, ou sur un port pris, ou avec un réglage faux : la cause et la suite sont écrites",
  { timeout: 90000 },
  async (t) => {
    const { dir, start } = workspace(t, "jp-messages-"),
      server = await start();
    const twice = launch({ JOBPILOT_DATA: dir, PORT: "0" });
    assert.equal(twice.status, 1);
    assert.match(twice.stderr, /déjà ouvert sur ces données.*Ferme l’autre/s);
    const port = launch({ JOBPILOT_DATA: path.join(dir, "autre"), PORT: String(server.port) });
    assert.equal(port.status, 1);
    assert.match(port.stderr, new RegExp("port " + server.port + ".*http://localhost:" + server.port + "/app/", "s"));
    const setting = launch({ JOBPILOT_DATA: path.join(dir, "autre"), JOBPILOT_API_PER_MINUTE: "5" });
    assert.match(setting.stderr, /JOBPILOT_API_PER_MINUTE : entier de 60/);
    for (const { stdout, stderr } of [twice, port, setting]) {
      assert.match(stdout, /"event":"process\.crash"/, "le journal garde sa ligne");
      assert.ok(!(stdout + stderr).includes(dir), "aucun chemin du PC");
      assert.doesNotMatch(stderr, /\bat .*\.mjs/, "aucune pile");
    }
    assert.equal((await server.call("GET", "/healthz")).status, 200, "l'instance active n'est pas gênée");
  },
);

test(
  "service absent : le message préparé arrive jusqu'à l'écran, une vraie erreur interne reste muette",
  { timeout: 60000 },
  async (t) => {
    const { start } = workspace(t, "jp-absent-"),
      server = await start({ NODE_OPTIONS: "--import=" + new URL("./fixtures/sans-ollama.mjs", import.meta.url).href });
    const models = await server.call("POST", "/api/inference/models", { body: {} });
    assert.deepEqual(
      [models.status, models.data.error],
      [502, "Ollama ne répond pas sur ce PC. Le mode Règles fonctionne sans lui."],
    );
    const { profile } = (await server.call("GET", "/api/bootstrap")).data;
    const draft = await server.call("POST", "/api/watcher/draft", { body: { profileId: profile.id } });
    assert.deepEqual([draft.status, draft.data.error], [404, "Contact introuvable."]);
  },
);
