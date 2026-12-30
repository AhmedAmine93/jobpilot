// Certificat éphémère des essais HTTPS, fait par le code de JobPilot. Avant, il fallait OpenSSL : sans lui, comme sur un
// Windows ordinaire, 7 essais étaient ignorés et 17 sous-essais n'étaient même pas comptés (632 au lieu de 649).
import fs from "node:fs";
import path from "node:path";
import { createAuthority, issueServer } from "../../lib/private-ca.mjs";

/** Écrit le certificat et la clé dans `dir`. `ca` est l'autorité que le client d'essai doit approuver. */
export function testCertificate(dir) {
  const authority = createAuthority("127.0.0.1"),
    { cert, key } = issueServer(authority);
  const files = { cert: path.join(dir, "cert.pem"), key: path.join(dir, "key.pem") };
  fs.writeFileSync(files.cert, cert);
  fs.writeFileSync(files.key, key);
  return { ...files, ca: authority.cert };
}
