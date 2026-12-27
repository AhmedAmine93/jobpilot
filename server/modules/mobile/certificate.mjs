import { X509Certificate } from "node:crypto";
import os from "node:os";
import { createAuthority, issueServer, privateName } from "../../../lib/private-ca.mjs";
import { privateBind } from "../../../lib/mobile-server.mjs";
import { fail } from "../../http/respond.mjs";

const DAY = 86400000,
  RENEW = 30 * DAY;
/** Adresses privées de ce PC, ou null si le système refuse de les donner (bac à sable, conteneur restreint). */
function readAddresses() {
  let cards;
  try {
    cards = os.networkInterfaces();
  } catch {
    return null;
  }
  const usable = Object.values(cards)
    .flat()
    .filter((i) => i.family === "IPv4" && !i.internal && privateBind(i.address));
  return [...new Set(usable.map((i) => i.address))];
}
const addresses = () => readAddresses() ?? [];

// Certificat du compagnon : créé ici, gardé chiffré, renouvelé sans rien refaire sur le téléphone.
export function mobileCertificate({ secrets, storeSecret, audit, clock = Date.now }) {
  const saved = () => secrets("mobileTls");
  const expires = (pem) => Date.parse(new X509Certificate(pem).validTo);
  function create({ confirm, host, name = "", port = 4376 } = {}) {
    if (confirm !== true) fail("Confirme la création du certificat.");
    const label = String(name || host).toLowerCase();
    if (!privateBind(host)) fail("Choisis l’adresse privée de ce PC.");
    if (!privateName(label)) fail("Nom refusé : adresse privée, ou nom en .local, .home.arpa ou .ts.net.");
    if (!Number.isInteger(port) || port < 1024 || port > 65535) fail("Port invalide.");
    if (/^[\d.]+$/.test(label) && label !== host) fail("Le nom et l’adresse ne correspondent pas.");
    const authority = createAuthority(label, { clock });
    storeSecret("mobileTls", { host, port, authority, server: issueServer(authority, { clock }) });
    audit?.act("mobile.certificate.created");
    return view();
  }
  /** Nouveau certificat serveur avec la même autorité, trente jours avant la fin. */
  function renew({ force = false } = {}) {
    const tls = saved();
    if (!tls || (!force && expires(tls.server.cert) - clock() > RENEW)) return false;
    if (expires(tls.authority.cert) - clock() < DAY) return false;
    storeSecret("mobileTls", { ...tls, server: issueServer(tls.authority, { clock }) });
    audit?.act("mobile.certificate.renewed");
    return true;
  }
  function config() {
    const tls = saved();
    return tls && { host: tls.host, port: tls.port, name: tls.authority.host, ...tls.server };
  }
  function view() {
    const tls = saved();
    if (!tls) return null;
    const root = new X509Certificate(tls.authority.cert),
      here = readAddresses();
    return {
      host: tls.host,
      origin: "https://" + tls.authority.host + ":" + tls.port,
      expiresAt: new Date(expires(tls.server.cert)).toISOString(),
      authority: root.subject.replace(/^CN=/, ""),
      authorityExpiresAt: new Date(expires(tls.authority.cert)).toISOString(),
      fingerprint: root.fingerprint256,
      // L'adresse a changé (autre réseau, box redémarrée) : le certificat ne correspond plus. Illisible : on n'en sait rien.
      moved: !tls.host.startsWith("127.") && here !== null && !here.includes(tls.host),
    };
  }
  return { create, renew, config, view, addresses, authority: () => saved()?.authority.cert || null };
}
