// JP-132 : transport TLS réel sur loopback, identité VPN fictive. Aucun VPN ni téléphone requis.
import assert from "node:assert/strict";
import test from "node:test";
import tls from "node:tls";
import { once } from "node:events";
import { createAuthority, issueServer, privateName } from "../lib/private-ca.mjs";

const vpnIP = "100.90.10.20";

test("JP-132 : bornes IPv4 CGNAT du VPN", () => {
  for (const host of ["100.64.0.1", vpnIP, "100.127.255.254"]) assert.equal(privateName(host), true, host);
  for (const host of ["100.63.255.254", "100.128.0.1", "8.8.8.8", "example.org"]) assert.equal(privateName(host), false, host);
});

test("JP-132 : négociation TLS, racine approuvée, identité VPN exacte et refus des mauvaises identités", async () => {
  const authority = createAuthority(vpnIP);
  const credentials = issueServer(authority);
  const server = tls.createServer({ ...credentials, minVersion: "TLSv1.2" }, socket => socket.end("ok"));
  server.on("tlsClientError", () => {});
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  const connect = (ip, ca) => new Promise((resolve, reject) => {
    const client = tls.connect({
      host: "127.0.0.1", port, ca, rejectUnauthorized: true, minVersion: "TLSv1.2",
      // La connexion utilise loopback pour le test ; l'identité vérifiée est celle qui figure dans l'URL VPN.
      checkServerIdentity: (_host, cert) => tls.checkServerIdentity(ip, cert),
    }, () => {
      const authorized = client.authorized;
      let body = "";
      client.setEncoding("utf8");
      client.on("data", chunk => body += chunk);
      client.once("end", () => resolve({ authorized, body }));
    });
    client.setTimeout(3000, () => client.destroy(Error("Délai TLS dépassé")));
    client.once("error", reject);
  });
  try {
    assert.deepEqual(await connect(vpnIP, authority.cert), { authorized: true, body: "ok" });
    await assert.rejects(connect("100.90.10.21", authority.cert), { code: "ERR_TLS_CERT_ALTNAME_INVALID" });
    await assert.rejects(connect(vpnIP, createAuthority(vpnIP).cert));
  } finally { await new Promise(resolve => server.close(resolve)); }
});
