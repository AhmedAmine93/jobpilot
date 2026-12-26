import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const server = path.join(root, "server");
const files = fs
  .readdirSync(server, { recursive: true })
  .filter((f) => f.endsWith(".mjs"))
  .map((f) => f.replaceAll(path.sep, "/"));
const read = (f) => fs.readFileSync(path.join(server, f), "utf8");

test("architecture : le point d'entrée ne fait qu'assembler et démarrer", () => {
  const entry = fs.readFileSync(path.join(root, "server.mjs"), "utf8");
  assert.ok(entry.split("\n").length <= 30);
  assert.doesNotMatch(entry, /\/api\//);
});

test("architecture : un module n'importe jamais un autre module", () => {
  for (const file of files.filter((f) => f.startsWith("modules/"))) {
    const own = path.posix.dirname(file);
    for (const [, target] of read(file).matchAll(/from "(\.[^"]+)"/g)) {
      const resolved = path.posix.join(own, target);
      assert.ok(!resolved.startsWith("modules/") || path.posix.dirname(resolved) === own, file + " importe " + target);
    }
  }
});

test("architecture : chaque dépendance déclarée est fournie et chaque module est branché", () => {
  const wanted = files.flatMap((file) =>
    [...read(file).matchAll(/const\s*\{([^}]+)\}\s*=\s*deps;/g)].flatMap((m) =>
      m[1]
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean)
        .map((name) => [file, name]),
    ),
  );
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-arch-"));
  try {
    const code = `const {compose}=await import("./server/composition.mjs");const app=await compose({isListening:()=>false});
   console.log(JSON.stringify({provided:Object.keys(app),routes:app.routes.map(r=>r.name)}));app.stopOps();app.db.close();app.unlockRuntime();process.exit(0);`;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", code], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, JOBPILOT_DATA: dir, JOBPILOT_MOBILE: "0" },
      stdio: ["ignore", "pipe", "ignore"],
    });
    const { provided, routes } = JSON.parse(out.trim().split("\n").at(-1));
    assert.deepEqual(
      wanted.filter(([, name]) => !provided.includes(name)),
      [],
    );
    const modules = files.filter((f) => f.endsWith("/routes.mjs")).map((f) => f.split("/")[1] + "Routes");
    assert.deepEqual([...routes].sort(), modules.sort());
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
