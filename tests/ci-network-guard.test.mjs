import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import "../scripts/ci-network-guard.mjs";

test("CI fetch: bloque les URLs externes et les redirections, autorise les fixtures locales", async () => {
  await assert.rejects(fetch("https://example.invalid"), /fetch externe interdit/);
  const server = createServer((req, res) => {
    if (req.url === "/redirect") { res.writeHead(302, {Location:"https://example.invalid"}); res.end(); }
    else res.end("fixture");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    assert.equal(await (await fetch(base)).text(), "fixture");
    assert.equal((await fetch(base + "/redirect", {redirect:"manual"})).status, 302);
    await assert.rejects(fetch(base + "/redirect"));
  } finally { await new Promise(resolve => server.close(resolve)); }
});
