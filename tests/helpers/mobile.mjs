// Compagnon HTTPS réel avec un certificat éphémère de test ; la connexion vérifie ce certificat.
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import https from "node:https";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { checkServerIdentity } from "node:tls";
import { startServer } from "./server.mjs";

export const hasOpenssl = spawnSync("openssl", ["version"], { stdio: "ignore" }).status === 0;

/** `env` : réglages en plus pour le serveur, par exemple une messagerie fictive ou un dossier de données gardé. */
export async function startMobile(env = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-tls-"));
  const cert = path.join(dir, "cert.pem");
  const key = path.join(dir, "key.pem");
  const made = spawnSync(
    "openssl",
    "req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=fixture -addext subjectAltName=IP:127.0.0.1"
      .split(" ")
      .concat("-keyout", key, "-out", cert),
    { stdio: "ignore" },
  );
  if (made.status !== 0) throw Error("Certificat de test impossible.");
  const probe = net.createServer();
  probe.listen(0, "127.0.0.1");
  await once(probe, "listening");
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  const origin = "https://127.0.0.1:" + port;
  const server = await startServer({
    JOBPILOT_MOBILE: "1",
    JOBPILOT_MOBILE_HOST: "127.0.0.1",
    JOBPILOT_MOBILE_PORT: String(port),
    JOBPILOT_MOBILE_ORIGIN: origin,
    JOBPILOT_MOBILE_CERT: cert,
    JOBPILOT_MOBILE_KEY: key,
    ...env,
  });
  const ca = fs.readFileSync(cert);
  const phone = (method, url, { cookie, body, headers = {} } = {}) =>
    new Promise((resolve, reject) => {
      const raw = method === "GET" ? undefined : JSON.stringify(body ?? {});
      const req = https.request(
        origin + url,
        {
          method,
          ca,
          agent: false,
          checkServerIdentity: (_, c) => checkServerIdentity("127.0.0.1", c),
          headers: {
            ...(cookie ? { Cookie: cookie } : {}),
            ...(raw === undefined
              ? {}
              : {
                  "Content-Type": "application/json",
                  "Content-Length": Buffer.byteLength(raw),
                  Origin: origin,
                  "X-Jobpilot-Mobile": "1",
                }),
            ...headers,
          },
        },
        (res) => {
          let text = "";
          res.on("data", (chunk) => (text += chunk));
          res.on("end", () => {
            let data = null;
            try {
              data = JSON.parse(text);
            } catch {
              // Réponse non JSON.
            }
            resolve({
              status: res.statusCode,
              data,
              text,
              headers: res.headers,
              cookie: res.headers["set-cookie"]?.[0]?.split(";")[0] || null,
            });
          });
        },
      );
      req.on("error", reject);
      req.end(raw);
    });
  for (let i = 0; i < 50; i++) {
    if ((await server.call("GET", "/api/mobile/status")).data.enabled) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  // Association complète : invitation, demande, confirmation sur le PC, retrait de la session.
  async function pair(scopes, profileId = "principal") {
    // CR-04 : une invitation se crée depuis le profil qu'elle ouvre.
    const activate = (id) => server.call("POST", "/api/profiles/activate", { body: { id } });
    const back = (await server.call("GET", "/api/bootstrap")).data.profile.id;
    if (profileId !== back) await activate(profileId);
    const invite = await server.call("POST", "/api/mobile/invite", { body: { confirm: true, profileId, scopes } });
    if (profileId !== back) await activate(back);
    const request = await phone("POST", "/api/v1/pair/request", {
      body: { secret: invite.data.secret, deviceLabel: "Téléphone fictif" },
    });
    const { requestId, claim, comparison } = request.data;
    const confirmed = await server.call("POST", "/api/mobile/confirm", {
      body: { confirm: true, id: requestId, comparison },
    });
    if (confirmed.status !== 200) throw Error("Association refusée : " + confirmed.text);
    const claimed = await phone("POST", "/api/v1/pair/claim", { body: { requestId, claim } });
    return { cookie: claimed.cookie, device: claimed.data.device, requestId, claim, secret: invite.data.secret };
  }
  return {
    server,
    phone,
    pair,
    origin,
    stop: async () => {
      await server.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}
