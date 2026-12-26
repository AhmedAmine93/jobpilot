// Contrôle le manifeste Android réellement assemblé : bibliothèques comprises, pas seulement app.json.
import fs from 'node:fs';

const ALLOWED = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE',
  'android.permission.CAMERA', // QR d'association, demandée au premier usage
  'android.permission.POST_NOTIFICATIONS', // facultative, demandée au premier usage
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.VIBRATE',
  'android.permission.WAKE_LOCK',
  'com.google.android.c2dm.permission.RECEIVE',
  'android.permission.USE_BIOMETRIC', // déclarée par expo-secure-store, jamais demandée
  'android.permission.USE_FINGERPRINT',
  'local.jobpilot.companion.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION',
];
const xml = fs.readFileSync(process.argv[2], 'utf8');
const found = [...xml.matchAll(/<uses-permission(?:-sdk-23)?[^>]*android:name="([^"]+)"/g)].map((m) => m[1]);
const extra = found.filter((p) => !ALLOWED.includes(p));
const app = xml.match(/<application[^>]*>/)[0];
const checks = {
  'aucune permission imprévue': extra.length === 0,
  'sauvegarde exclue': app.includes('android:allowBackup="false"'),
  'réseau privé configuré': app.includes('android:networkSecurityConfig="@xml/jobpilot_network"'),
  'trafic en clair interdit': app.includes('android:usesCleartextTraffic="false"'),
  'application non débogable': !app.includes('android:debuggable="true"'),
};
console.log('Permissions : ' + found.join(', '));
if (extra.length) console.log('Imprévues : ' + extra.join(', '));
for (const [name, ok] of Object.entries(checks)) console.log((ok ? 'ok    ' : 'ÉCHEC ') + name);
process.exitCode = Object.values(checks).every(Boolean) ? 0 : 1;
