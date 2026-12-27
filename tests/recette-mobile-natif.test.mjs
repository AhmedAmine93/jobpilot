// Recette JP-150 : ce que l'application native garde, demande et refuse. Le vrai client, un coffre simulé.
// Aucun téléphone ici : l'essai sur appareil réel reste ouvert.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerHooks } from "node:module";

const vault = (globalThis.jobpilotVault = { kept: new Map(), options: [] });
const stub = `const v=globalThis.jobpilotVault;
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY="this-device";
export const getItemAsync=async(k,o)=>{v.options.push(o);return v.kept.get(k)??null;};
export const setItemAsync=async(k,x,o)=>{v.options.push(o);v.kept.set(k,x);};
export const deleteItemAsync=async(k,o)=>{v.options.push(o);v.kept.delete(k);};`;
registerHooks({
  resolve: (name, context, next) =>
    name === "expo-secure-store"
      ? { url: "data:text/javascript," + encodeURIComponent(stub), format: "module", shortCircuit: true }
      : next(name, context),
});
const client = await import("../native-app/src/client.ts");
const origin = "https://192.168.1.50:4376",
  session = "jeton-fictif";
const answer = (t, status, body = {}) =>
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify(body), { status }));

test("JP-150 : seuls l'adresse, le jeton et un curseur sont gardés, liés à ce téléphone déverrouillé", async () => {
  vault.options.length = 0;
  await client.remember({ origin, session });
  await client.saveCursor(12, { origin, session });
  assert.deepEqual(await client.restore(), { origin, session });
  assert.equal(await client.cursor({ origin, session }), 12);
  assert.deepEqual([...vault.kept.keys()], ["jobpilot.connection.v1", "jobpilot.cursor.v1"]);
  assert.ok(vault.options.length >= 5 && vault.options.every((o) => o?.keychainAccessible === "this-device"));
  await client.forget();
  assert.equal(vault.kept.size, 0);
});

test("JP-150 : une valeur gardée illisible ou détournée est effacée, jamais utilisée", async () => {
  for (const bad of ["{", JSON.stringify({ origin: "https://pirate.example", session }), JSON.stringify({ origin })]) {
    vault.kept.set("jobpilot.connection.v1", bad);
    assert.equal(await client.restore(), null, bad);
    assert.equal(vault.kept.size, 0);
  }
});

test("JP-150/151 : session révoquée, tout est effacé et l'écran prévenu ; une panne n'efface rien", async (t) => {
  let ended = 0;
  const off = client.onSessionEnded(() => ended++);
  await client.remember({ origin, session });
  answer(t, 500);
  await assert.rejects(client.call(origin, "/api/v1/career", session), { status: 500 });
  t.mock.method(globalThis, "fetch", async () => {
    throw TypeError("Network request failed");
  });
  await assert.rejects(client.call(origin, "/api/v1/career", session), /Network/);
  assert.deepEqual([ended, vault.kept.size], [0, 1]);
  answer(t, 401);
  await assert.rejects(client.call(origin, "/api/v1/career", session), /expirée ou révoquée/);
  assert.deepEqual([ended, vault.kept.size], [1, 0]);
  // Un code d'association refusé n'a pas de session à effacer.
  await assert.rejects(client.call(origin, "/api/v1/pair/claim", undefined, "POST", {}), { status: 401 });
  assert.equal(ended, 1);
  off();
});

test("JP-150 : le jeton ne part que vers une adresse privée en HTTPS, sans suivre de redirection", async (t) => {
  const fetched = answer(t, 200, { ok: true });
  for (const bad of [
    "http://192.168.1.50:4376",
    "https://example.org",
    "https://8.8.8.8",
    "https://u:p@192.168.1.5",
    "https://192.168.1.5/x",
  ])
    await assert.rejects(client.call(bad, "/api/v1/session", session), bad);
  await assert.rejects(client.call(origin, "/api/v1/../session", session), /Route/);
  assert.equal(fetched.mock.callCount(), 0);
  await client.call(origin, "/api/v1/session", session);
  const [url, options] = fetched.mock.calls[0].arguments;
  assert.equal(url, origin + "/api/v1/session");
  assert.deepEqual([options.redirect, options.headers.Authorization], ["error", "Bearer " + session]);
});

test("JP-150 : permissions minimales, sauvegarde du téléphone exclue, trafic en clair interdit", () => {
  const { expo } = JSON.parse(fs.readFileSync("native-app/app.json", "utf8"));
  assert.deepEqual(expo.android.permissions, ["android.permission.INTERNET", "android.permission.CAMERA"]);
  assert.equal(expo.android.allowBackup, false);
  for (const name of ["RECORD_AUDIO", "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE", "SYSTEM_ALERT_WINDOW"])
    assert.ok(expo.android.blockedPermissions.includes("android.permission." + name), name);
  const options = Object.fromEntries(expo.plugins.filter(Array.isArray));
  assert.deepEqual(
    [options["expo-camera"].microphonePermission, options["expo-camera"].recordAudioAndroid],
    [false, false],
  );
  assert.equal(expo.ios.infoPlist.NSAppTransportSecurity.NSAllowsArbitraryLoads, false);
  const network = fs.readFileSync("native-app/plugins/private-network.js", "utf8");
  assert.match(network, /<base-config cleartextTrafficPermitted="false">/);
  // Rien d'autre n'est écrit sur le téléphone.
  const code = ["App.tsx", "src/client.ts", "src/RoomScreen.tsx", "src/WatcherScreen.tsx"]
    .map((f) => fs.readFileSync("native-app/" + f, "utf8"))
    .join("\n");
  assert.doesNotMatch(code, /AsyncStorage|FileSystem|SQLite|console\.(?:log|warn|error)|MMKV/);
});

test("QR : adresse VPN privée, code exact et URL entière vérifiée avant association", () => {
  const secret = "A".repeat(43);
  const h = "https://100.90.10.20:4376";
  assert.deepEqual(client.pairFromQR(h + "/#pair=" + secret), { origin: h, secret });
  for (const bad of [
    "http://100.90.10.20:4376/#pair=" + secret,
    "https://example.org/#pair=" + secret,
    "https://u:p@100.90.10.20:4376/#pair=" + secret,
    h + "/autre#pair=" + secret,
    h + "/?q=1#pair=" + secret,
    h + "/#pair=" + secret + "&pair=" + secret,
    h + "/#pair=abc",
    "https://100.128.1.2/#pair=" + secret,
  ]) assert.throws(() => client.pairFromQR(bad));
});

test("JP-150 : un 401 tardif de l'ancienne connexion ne révoque pas la nouvelle", async (t) => {
  const old = { origin, session: "ancien-jeton-fictif" };
  const current = { origin: "https://100.90.10.20:4376", session: "nouveau-jeton-fictif" };
  await client.remember(old);
  let release;
  t.mock.method(globalThis, "fetch", () => new Promise(resolve => { release = resolve; }));
  let ended = 0;
  const off = client.onSessionEnded(() => ended++);
  try {
    const request = client.call(old.origin, "/api/v1/session", old.session);
    await client.remember(current);
    await client.saveCursor(42, current);
    release(new Response("{}", { status: 401 }));
    await assert.rejects(request, { status: 401 });
    assert.deepEqual(await client.restore(), current);
    assert.equal(await client.cursor(current), 42);
    assert.equal(ended, 0);
  } finally { off(); await client.forget(); }
});

test("JP-150/151 : une ancienne synchronisation ne peut pas réécrire le curseur d'une autre session", async () => {
  const old = { origin, session: "ancien-jeton-fictif" };
  const current = { origin, session: "nouveau-jeton-fictif" };
  await client.remember(old);
  await client.remember(current);
  await client.saveCursor(4, current);
  await client.saveCursor(999, old);
  assert.equal(await client.cursor(current), 4);
  await client.forget();
  await client.saveCursor(10, current);
  assert.equal(await client.cursor(current), null);
  assert.equal(vault.kept.size, 0);
});

test("JP-151 : un curseur invalide est ignoré ; zéro est un curseur valide", async () => {
  const current = { origin, session };
  await client.remember(current);
  try {
    for (const bad of ["NaN", "Infinity", "-1", "3.5", "9007199254740992", "", "  "]) {
      vault.kept.set("jobpilot.cursor.v1", bad);
      assert.equal(await client.cursor(current), null, JSON.stringify(bad));
    }
    await client.saveCursor(0, current);
    assert.equal(await client.cursor(current), 0);
  } finally { await client.forget(); }
});

test("JP-151 : une écriture native interrompue signale un résultat inconnu et n'est pas rejouée", async (t) => {
  const current={origin,session};
  await client.remember(current);
  const fetched=t.mock.method(globalThis,"fetch",async()=>{throw TypeError("Network request failed");});
  try {
    await assert.rejects(client.call(origin,"/api/v1/events/read",session,"POST",{through:5}),/Résultat inconnu/);
    assert.equal(fetched.mock.callCount(),1);
    assert.deepEqual(await client.restore(),current);
  } finally { await client.forget(); }
});

test("JP-151 : une réponse HTTP 429 reste distincte d'une coupure ou révocation", async (t) => {
  const current={origin,session};
  await client.remember(current);
  const fetched=answer(t,429);
  try {
    await assert.rejects(client.call(origin,"/api/v1/session",session),{status:429});
    assert.equal(fetched.mock.callCount(),1);
    assert.deepEqual(await client.restore(),current);
  } finally { await client.forget(); }
});

test("JP-116 : renouveler le jeton natif conserve le curseur et remplace le secret", async (t) => {
  const c = { origin, session };
  await client.remember(c);
  await client.saveCursor(42, c);
  const next = { origin, session: "nouveau-jeton" };
  const fetcher = t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, origin + "/api/v1/session/rotate");
    assert.equal(opts.method, "POST");
    assert.equal(opts.headers.Authorization, "Bearer " + session);
    return Response.json({ session: next.session });
  });
  assert.deepEqual(await client.rotateSession(c), next);
  assert.deepEqual(await client.restore(), next);
  assert.equal(await client.cursor(next), 42);
  await assert.rejects(client.rotateSession(c));
  assert.equal(fetcher.mock.callCount(), 1);
  await client.forget();
});

test("JP-116 : une rotation tardive ne remplace jamais une nouvelle association", async (t) => {
  const c = { origin, session };
  await client.remember(c);
  const other = { origin, session: "autre-association" };
  t.mock.method(globalThis, "fetch", async () => {
    await client.remember(other);
    return Response.json({ session: "trop-tard" });
  });
  await assert.rejects(client.rotateSession(c));
  assert.deepEqual(await client.restore(), other);
  await client.forget();
});

test("JP-116 : rotation refusée ou interrompue sans rejeu, révocation sur 401", async (t) => {
  const c = { origin, session };
  await client.remember(c);
  let status = 429;
  const fetcher = t.mock.method(globalThis, "fetch", async () => {
    if (!status) throw Error("coupure");
    return Response.json({}, { status });
  });
  await assert.rejects(client.rotateSession(c), { status: 429 });
  status = 0;
  await assert.rejects(client.rotateSession(c), /Résultat inconnu/);
  assert.deepEqual(await client.restore(), c);
  status = 401;
  await assert.rejects(client.rotateSession(c), { status: 401 });
  assert.equal(await client.restore(), null);
  assert.equal(fetcher.mock.callCount(), 3);
});

test("JP-116 : renouvellement seul, une fois par jour, sans insister après un refus", async (t) => {
  const day = 86400000,
    c = { origin, session };
  await client.remember(c, 1000);
  let status = 200,
    n = 0;
  const fetcher = t.mock.method(globalThis, "fetch", async () => Response.json({ session: "jeton-" + ++n }, { status }));
  assert.equal(await client.rotateDaily(c, 1000 + day - 1), null, "association du jour");
  assert.equal(fetcher.mock.callCount(), 0);
  const second = await client.rotateDaily(c, 1000 + day);
  assert.deepEqual(second, { origin, session: "jeton-1" });
  assert.deepEqual(await client.restore(), second);
  assert.equal(await client.rotateDaily(second, 1000 + day + 60000), null, "déjà fait aujourd'hui");
  // Le PC refuse : nouvelle tentative une heure plus tard, pas à chaque synchronisation.
  status = 429;
  const later = 1000 + 2 * day + 60000;
  await assert.rejects(client.rotateDaily(second, later), { status: 429 });
  assert.equal(await client.rotateDaily(second, later + 30000), null);
  assert.equal(fetcher.mock.callCount(), 2);
  status = 200;
  const third = await client.rotateDaily(second, later + 3600000);
  assert.equal(third.session, "jeton-3");
  // Association gardée par une version d'avant : la date manque, le renouvellement est dû.
  vault.kept.set("jobpilot.connection.v1", JSON.stringify(c));
  assert.equal((await client.rotateDaily(c, later + 9 * 3600000)).session, "jeton-4");
  await client.forget();
  const app = fs.readFileSync(new URL("../native-app/App.tsx", import.meta.url), "utf8");
  assert.match(app, /rotateDaily\(connection\)/, "appelé après une synchronisation réussie");
});
