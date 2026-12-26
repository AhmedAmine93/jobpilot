// Autorité privée du compagnon : un certificat racine limité à l'adresse de ce PC, et un certificat serveur.
// Écrit en DER avec node:crypto, sans OpenSSL à installer sous Windows.
import { createHash, createPrivateKey, generateKeyPairSync, randomBytes, sign, X509Certificate } from "node:crypto";
import { isIP } from "node:net";

const DAY = 86400000,
  CA_DAYS = 1825,
  SERVER_DAYS = 397; // au-delà de 398 jours, plusieurs téléphones refusent un certificat serveur

function der(tag, ...parts) {
  const body = Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p, "hex") : p)));
  if (body.length < 128) return Buffer.concat([Buffer.from([tag, body.length]), body]);
  const size = Buffer.from(body.length.toString(16).padStart(body.length > 0xff ? 4 : 2, "0"), "hex");
  return Buffer.concat([Buffer.from([tag, 0x80 | size.length]), size, body]);
}
const seq = (...parts) => der(0x30, ...parts),
  octets = (bytes) => der(0x04, bytes),
  bits = (bytes) => der(0x03, "00", bytes),
  yes = "0101ff";
function oid(text) {
  const [a, b, ...rest] = text.split(".").map(Number);
  const out = [a * 40 + b];
  for (const n of rest) {
    const digits = [n & 0x7f];
    for (let v = n >>> 7; v; v >>>= 7) digits.unshift((v & 0x7f) | 0x80);
    out.push(...digits);
  }
  return der(0x06, Buffer.from(out));
}
const ECDSA_SHA256 = seq(oid("1.2.840.10045.4.3.2"));
const name = (text) => seq(der(0x31, seq(oid("2.5.4.3"), der(0x0c, Buffer.from(text, "utf8")))));
const time = (ms) => {
  const text = new Date(ms).toISOString().replace(/[-:T]/g, "").slice(0, 14) + "Z";
  return Number(text.slice(0, 4)) < 2050 ? der(0x17, Buffer.from(text.slice(2))) : der(0x18, Buffer.from(text));
};
const extension = (id, value, critical = false) => seq(oid(id), critical ? yes : "", octets(value));
const ipBytes = (host) => Buffer.from(host.split(".").map(Number));
// Nom alternatif : [7] adresse IP, [2] nom DNS.
const altName = (host, mask = Buffer.alloc(0)) =>
  isIP(host) ? der(0x87, ipBytes(host), mask) : der(0x82, Buffer.from(host, "ascii"));

function certificate({ subject, issuer, spki, from, to, extensions, signer }) {
  const serial = randomBytes(16);
  serial[0] = (serial[0] & 0x7f) | 0x40; // positif, sans zéro de tête
  const tbs = seq(
    der(0xa0, "020102"),
    der(0x02, serial),
    ECDSA_SHA256,
    name(issuer),
    seq(time(from), time(to)),
    name(subject),
    spki,
    der(0xa3, seq(...extensions)),
  );
  const raw = seq(tbs, ECDSA_SHA256, bits(sign("sha256", tbs, signer)));
  return (
    "-----BEGIN CERTIFICATE-----\n" +
    raw
      .toString("base64")
      .replace(/(.{64})/g, "$1\n")
      .trimEnd() +
    "\n-----END CERTIFICATE-----\n"
  );
}
const newKey = () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  return { spki: publicKey.export({ type: "spki", format: "der" }), privateKey };
};
const keyId = (spki) => createHash("sha256").update(spki).digest().subarray(0, 20);
const pem = (key) => key.export({ type: "pkcs8", format: "pem" });

/** Nom ou adresse acceptés : ceux d'un réseau privé, jamais un domaine public. */
export function privateName(host) {
  if (typeof host !== "string") return false;
  if (isIP(host) === 4) {
    const [a, b] = host.split(".").map(Number);
    return (
      a === 10 ||
      a === 127 ||
      (a === 192 && b === 168) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  return host.length <= 100 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:local|home\.arpa|ts\.net)$/.test(host);
}

/**
 * La racine ne peut signer que pour `host` (contrainte de nom critique) : volée, elle ne permet pas de se faire
 * passer pour un autre site auprès du téléphone qui l'a installée.
 */
export function createAuthority(host, { clock = Date.now } = {}) {
  if (!privateName(host)) throw Error("Adresse ou nom de réseau privé attendu.");
  const { spki, privateKey } = newKey(),
    subject = "JobPilot " + host + " " + randomBytes(3).toString("hex"),
    from = clock() - DAY;
  const allowed = altName(host, isIP(host) ? Buffer.alloc(4, 255) : undefined);
  // Une racine limitée à un nom DNS ne doit signer aucune adresse IP, et inversement.
  const denied = isIP(host) ? [der(0x82, "")] : [der(0x87, Buffer.alloc(8)), der(0x87, Buffer.alloc(32))];
  const cert = certificate({
    subject,
    issuer: subject,
    spki,
    from,
    to: from + CA_DAYS * DAY,
    signer: privateKey,
    extensions: [
      extension("2.5.29.19", seq(yes, "020100"), true),
      extension("2.5.29.15", der(0x03, "0106"), true),
      extension("2.5.29.30", seq(der(0xa0, seq(allowed)), der(0xa1, ...denied.map((d) => seq(d)))), true),
      extension("2.5.29.14", octets(keyId(spki))),
    ],
  });
  return { host, subject, cert, key: pem(privateKey) };
}

export function issueServer(authority, { clock = Date.now } = {}) {
  const ca = new X509Certificate(authority.cert),
    signer = createPrivateKey(authority.key),
    { spki, privateKey } = newKey(),
    from = clock() - DAY,
    to = Math.min(from + SERVER_DAYS * DAY, Date.parse(ca.validTo));
  const cert = certificate({
    subject: "JobPilot " + authority.host,
    issuer: authority.subject,
    spki,
    from,
    to,
    signer,
    extensions: [
      extension("2.5.29.19", seq(), true),
      extension("2.5.29.15", der(0x03, "0780"), true),
      extension("2.5.29.37", seq(oid("1.3.6.1.5.5.7.3.1"))),
      extension("2.5.29.17", seq(altName(authority.host))),
      extension("2.5.29.14", octets(keyId(spki))),
      extension("2.5.29.35", seq(der(0x80, keyId(ca.publicKey.export({ type: "spki", format: "der" }))))),
    ],
  });
  return { cert, key: pem(privateKey) };
}
