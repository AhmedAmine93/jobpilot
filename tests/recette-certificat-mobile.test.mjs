// Recette JP-132 : certificat privé créé par JobPilot, confiance limitée à ce PC, renouvellement et refus TLS.
import test from "node:test";
import assert from "node:assert/strict";
import { createPrivateKey, X509Certificate } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createAuthority, issueServer, privateName } from "../lib/private-ca.mjs";
import { mobileCertificate } from "../server/modules/mobile/certificate.mjs";
import { startServer } from "./helpers/server.mjs";

const DAY = 86400000;
/** Une vraie connexion TLS, avec ou sans l'autorité : rend l'erreur ou « ok ». */
async function connect(server, options) {
  const listener = https.createServer(server, (req, res) => res.end("ok"));
  // Une poignée de main refusée n'est pas une connexion HTTP : sous Windows elle resterait ouverte deux minutes.
  const sockets = new Set();
  listener.on("connection", (socket) => sockets.add(socket));
  listener.listen(0, "127.0.0.1");
  await once(listener, "listening");
  const result = await new Promise((resolve) =>
    https
      .get({ host: "127.0.0.1", port: listener.address().port, agent: false, ...options }, (res) => {
        res.resume();
        resolve("ok");
      })
      .on("error", (e) => resolve(e.code + " " + e.message)),
  );
  for (const socket of sockets) socket.destroy();
  await new Promise((resolve) => listener.close(resolve));
  return result;
}
const tls = ({ cert, key }) => ({ cert, key });

test("JP-132 : la racine créée n'est approuvée que pour ce PC", async () => {
  const authority = createAuthority("127.0.0.1"),
    server = issueServer(authority),
    leaf = new X509Certificate(server.cert),
    root = new X509Certificate(authority.cert);
  assert.deepEqual([root.ca, leaf.ca, leaf.checkIssued(root), leaf.verify(root.publicKey)], [true, false, true, true]);
  assert.ok(leaf.checkPrivateKey(createPrivateKey(server.key)));
  assert.ok((Date.parse(leaf.validTo) - Date.parse(leaf.validFrom)) / DAY <= 398, "durée acceptée par les téléphones");
  assert.equal(await connect(tls(server), { ca: authority.cert }), "ok");
  assert.match(await connect(tls(server), {}), /SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_VERIFY_LEAF_SIGNATURE/);
  assert.match(await connect(tls(server), { ca: createAuthority("127.0.0.1").cert }), /UNABLE_TO|SELF_SIGNED/);
  // Clé racine volée : un certificat pour un autre nom ou une autre adresse est refusé.
  for (const host of ["banque.local", "192.168.1.99"]) {
    const forged = issueServer({ ...authority, host });
    const options = { ca: authority.cert, checkServerIdentity: () => undefined };
    assert.match(await connect(tls(forged), options), /(?:permitted|excluded) subtree violation/, host);
  }
  const named = createAuthority("pc-fictif.local");
  assert.equal(
    await connect(tls(issueServer(named)), { ca: named.cert, servername: "pc-fictif.local" }),
    "ok",
    "nom privé",
  );
  assert.match(
    await connect(tls(issueServer(named)), { ca: named.cert, servername: "autre.local" }),
    /ERR_TLS_CERT_ALTNAME_INVALID/,
  );
});

test("JP-132 : certificat expiré refusé, adresses publiques impossibles", async () => {
  const past = () => Date.now() - 500 * DAY,
    old = createAuthority("127.0.0.1", { clock: past });
  assert.match(await connect(tls(issueServer(old, { clock: past })), { ca: old.cert }), /CERT_HAS_EXPIRED/);
  for (const host of [
    "example.org",
    "8.8.8.8",
    "169.254.1.1",
    "0.0.0.0",
    "a..local",
    "-x.local",
    "local",
    "x.local.org",
    null,
  ])
    assert.equal(privateName(host), false, String(host));
  assert.throws(() => createAuthority("example.org"), /réseau privé/);
});

test("JP-132 : renouvellement trente jours avant la fin, avec la même autorité", () => {
  let now = Date.now(),
    kept = null;
  const acts = [];
  const certificate = mobileCertificate({
    secrets: () => kept,
    storeSecret: (_, value) => (kept = structuredClone(value)),
    audit: { act: (a) => acts.push(a) },
    clock: () => now,
  });
  assert.equal(certificate.view(), null);
  for (const wrong of [
    { host: "127.0.0.1" },
    { confirm: true, host: "8.8.8.8" },
    { confirm: true, host: "127.0.0.1", name: "example.org" },
    { confirm: true, host: "127.0.0.1", name: "192.168.1.5" },
    { confirm: true, host: "127.0.0.1", port: 80 },
  ])
    assert.throws(() => certificate.create(wrong), { status: 400 }, JSON.stringify(wrong));
  certificate.create({ confirm: true, host: "127.0.0.1", name: "PC-Fictif.local" });
  const first = structuredClone(kept);
  assert.equal(first.authority.host, "pc-fictif.local");
  assert.ok(!JSON.stringify(certificate.view()).includes("PRIVATE"), "aucune clé privée ne sort du service");
  now += 300 * DAY;
  assert.equal(certificate.renew(), false);
  now += 80 * DAY;
  assert.equal(certificate.renew(), true);
  assert.equal(kept.authority.cert, first.authority.cert, "le téléphone n'a rien à réinstaller");
  assert.notEqual(kept.server.cert, first.server.cert);
  assert.ok(new X509Certificate(kept.server.cert).checkIssued(new X509Certificate(first.authority.cert)));
  now += 1500 * DAY;
  assert.equal(certificate.renew(), false, "autorité expirée : il faut en créer une, avec l'accord de l'utilisateur");
  assert.deepEqual(acts, ["mobile.certificate.created", "mobile.certificate.renewed"]);
});

test("JP-132 : du bouton au canal HTTPS, clés chiffrées et jamais renvoyées", { timeout: 40000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-cert-"));
  let server;
  // Dans cet ordre : Windows refuse d'effacer une base ouverte, et un serveur oublié bloquerait toute la suite.
  t.after(async () => {
    await server?.stop();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  const probe = net.createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  server = await startServer({ JOBPILOT_DATA: dir });
  assert.equal((await server.call("GET", "/api/mobile/authority")).status, 404);
  const made = await server.call("POST", "/api/mobile/certificate", {
    body: { confirm: true, host: "127.0.0.1", port },
  });
  assert.equal(made.status, 201, made.text);
  assert.doesNotMatch(made.text, /PRIVATE/);
  await server.stop();
  for (const name of fs.readdirSync(dir))
    if (fs.statSync(path.join(dir, name)).isFile())
      assert.ok(!fs.readFileSync(path.join(dir, name)).includes("PRIVATE KEY"), name);
  server = await startServer({ JOBPILOT_DATA: dir, JOBPILOT_MOBILE: "1" });
  const authority = await server.call("GET", "/api/mobile/authority");
  assert.match(authority.text, /BEGIN CERTIFICATE/);
  assert.doesNotMatch(authority.text, /PRIVATE/);
  const { enabled, origin, certificate } = (await server.call("GET", "/api/mobile/status")).data;
  assert.deepEqual([enabled, origin], [true, "https://127.0.0.1:" + port]);
  assert.equal(certificate.fingerprint, new X509Certificate(authority.text).fingerprint256);
  const page = (ca) =>
    new Promise((resolve) =>
      https
        .get({ host: "127.0.0.1", port, agent: false, ca }, (res) => resolve(res.resume().statusCode))
        .on("error", (e) => resolve(e.code)),
    );
  assert.equal(await page(authority.text), 200);
  assert.notEqual(await page(undefined), 200, "sans l'autorité, la connexion est refusée");
  // Ancienne version de TLS refusée.
  const old = await new Promise((resolve) =>
    https
      .get(
        { host: "127.0.0.1", port, agent: false, ca: authority.text, maxVersion: "TLSv1.1", minVersion: "TLSv1" },
        () => resolve("ok"),
      )
      .on("error", (e) => resolve(e.code)),
  );
  assert.notEqual(old, "ok");
});
