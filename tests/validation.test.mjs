import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

test("validation : une entrée mal formée est refusée en 4xx, jamais en 500", async () => {
  const port = 4600 + Math.floor(Math.random() * 300);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-validation-"));
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: root,
    env: { ...process.env, PORT: String(port), JOBPILOT_DATA: dir, JOBPILOT_MOBILE: "0" },
    stdio: ["ignore", "pipe", "ignore"],
  });
  try {
    await new Promise((resolve, reject) => {
      child.stdout.once("data", resolve);
      child.once("exit", () => reject(Error("serveur arrêté")));
    });
    const base = "http://localhost:" + port;
    const { csrf } = await (await fetch(base + "/api/bootstrap")).json();
    const status = async (method, url, payload) => {
      const response = await fetch(base + url, {
        method,
        headers: { origin: base, "x-jobpilot-csrf": csrf, "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      await response.arrayBuffer();
      return response.status;
    };
    const identified = [
      ["POST", "/api/versions", "jobId"],
      ["POST", "/api/workers/revoke", "id"],
      ["POST", "/api/workers/cancel", "id"],
      ["POST", "/api/workshop/followup", "jobId"],
      ["DELETE", "/api/workshop/note", "id"],
      ["PATCH", "/api/workshop/deadline", "id"],
    ];
    for (const [method, url, field] of identified)
      for (const value of [undefined, { a: 1 }, [null], true, 12])
        assert.equal(await status(method, url, { confirm: true, done: true, [field]: value }), 400, method + " " + url);
    const trap = { toString: 1, valueOf: 1 };
    for (const url of ["/api/jobs", "/api/profiles", "/api/mail/import", "/api/certifications"])
      assert.equal(await status("POST", url, { title: trap, label: trap, profileId: "principal" }), 400, url);
  } finally {
    const stopped = new Promise((resolve) => child.once("exit", resolve));
    child.kill();
    await stopped;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
