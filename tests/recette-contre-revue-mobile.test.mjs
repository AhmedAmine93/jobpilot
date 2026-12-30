// Contre-revue du 27 décembre 2026, A02 et A04 (JP-084, JP-118, JP-150, JP-151). DOM simulé : aucun vrai téléphone.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../mobile/app.mjs", import.meta.url), "utf8").replace(/^import .*;$/gm, "");
const element = (tag) => ({
  tag,
  children: [],
  value: "",
  hidden: false,
  classList: { toggle() {} },
  listeners: {},
  setAttribute() {},
  addEventListener(name, fn) {
    this.listeners[name] = fn;
  },
  append(...items) {
    this.children.push(...items);
  },
  replaceChildren(...items) {
    this.children = items;
  },
});
const walk = (e) => (e && typeof e === "object" ? [e, ...e.children.flatMap(walk)] : []);
/** Tout ce que l'écran contient encore, valeurs des champs comprises. */
const textOf = (e) =>
  typeof e === "string" ? e : [e.textContent, e.value, ...(e.children || []).map(textOf)].filter(Boolean).join(" ");
const settle = () => new Promise((resolve) => setImmediate(resolve));
const PRIVATE = "Texte privé fictif";
const DEADLINE = new Date("2026-12-27T10:15:00Z").toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
const session = {
  device: { id: "tel", label: "Téléphone fictif", scopes: ["activity", "profile", "approvals"], expiresAt: null },
  profileLabel: "Profil fictif",
};
/** Le PC simulé : chaque réponse est un code HTTP ; « coupé » rejette, « muet » ne répond jamais. */
async function boot(answer = () => 401) {
  const nodes = new Map(),
    calls = [],
    handlers = {};
  const get = (id) => nodes.get(id) || nodes.set(id, element(id)).get(id);
  const pc = { answer };
  let now = Date.parse("2026-12-27T10:00:00Z");
  class Clock extends Date {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  }
  const document = {
    hidden: false,
    getElementById: get,
    createElement: element,
    createTextNode: String,
    addEventListener: (name, fn) => (handlers[name] = fn),
    body: element("body"),
  };
  const context = vm.createContext({
    document,
    Date: Clock,
    window: { scrollTo() {} },
    navigator: {},
    confirm: () => true,
    watcherScreen: () => ({}),
    teamScreen: () => () => {},
    reportingScreen: () => ({ clear() {}, calling: () => false, busy: () => false }),
    mountRoom() {},
    AbortController,
    setInterval() {},
    setTimeout: () => 1,
    clearTimeout() {},
    localStorage: { getItem: () => String(now), setItem() {} },
    fetch: async (url, opts) => {
      const path = url.replace("/api/v1/", "").split("?")[0];
      calls.push((opts?.method || "GET") + " " + path);
      const status = pc.answer(path);
      if (status === "coupé") throw TypeError("réseau");
      if (status === "muet") return new Promise(() => {});
      const bodies = {
        session,
        events: { events: [], cursor: 0, latest: 0, readThrough: 0, unread: 0, hasMore: false },
        alerts: { unread: 0, items: [] },
      };
      return { ok: status === 200, status, json: async () => (status === 200 ? bodies[path] : { error: "Refus" }) };
    },
  });
  vm.runInContext(source, context);
  await settle();
  const run = (code) => vm.runInContext(code, context);
  return {
    pc,
    calls,
    run,
    document,
    get,
    advance: (minutes) => (now += minutes * 60000),
    poll: async () => {
      await run("poll()");
      await settle();
    },
    returnToScreen: async () => {
      document.hidden = false;
      handlers.visibilitychange();
      await settle();
    },
    screen: () => textOf(get("main")),
    connection: () => run("connection.textContent"),
    /** Ouvre un écran privé avec un texte en cours. */
    edit(kind) {
      if (kind === "profil")
        run(`state.profile={label:"${PRIVATE}",candidate:{}};state.dirty=true;main.replaceChildren(el("textarea"));
          main.children[0].value="${PRIVATE}"`);
      if (kind === "CV")
        run(`state.view="approvals";state.draft={id:"b",title:"${PRIVATE}",company:"X",digest:"d",text:"CV"};
          state.draftText="${PRIVATE} modifié";state.prepared={text:"${PRIVATE}"};approvalsPage()`);
      if (kind === "lecture")
        run(`state.events=[{id:"e",summary:"${PRIVATE}"}];main.replaceChildren(txt("${PRIVATE}"))`);
      assert.match(textOf(get("main")), new RegExp(PRIVATE));
    },
    /** Rien de privé ne reste, ni à l'écran ni en mémoire. */
    empty() {
      assert.doesNotMatch(textOf(get("main")), new RegExp(PRIVATE));
      assert.doesNotMatch(run("JSON.stringify(state)"), new RegExp(PRIVATE));
      assert.equal(run("state.device"), null);
      assert.equal(run("Boolean(state.dirty||state.draft||state.draftText||state.prepared||state.profile)"), false);
      assert.equal(get("nav").hidden, true);
    },
  };
}
const online = () => 200;

test("A02 : à quinze minutes, tout est effacé, même un profil ou un CV modifié et non enregistré", async () => {
  for (const kind of ["lecture", "profil", "CV"])
    for (const failure of ["coupé", 503, 500, 403, 429]) {
      const b = await boot(online);
      b.edit(kind);
      b.pc.answer = () => failure;
      b.advance(14);
      await b.poll();
      assert.match(b.screen(), new RegExp(PRIVATE), kind + " gardé avant l'échéance, " + failure);
      assert.match(
        b.run("$('stale').textContent"),
        new RegExp("effacé.*" + DEADLINE + ".*non enregistré", "s"),
        "l'échéance est annoncée",
      );
      b.advance(2);
      await b.poll();
      b.empty();
      assert.match(b.screen(), /quinze minutes/, failure);
    }
});

test("A02 : ni une réponse qui n'arrive pas, ni l'arrière-plan ne retardent l'effacement", async () => {
  const hung = await boot(online);
  hung.edit("CV");
  hung.pc.answer = () => "muet";
  void hung.run("poll()");
  hung.advance(16);
  void hung.run("poll()");
  await settle();
  hung.empty();

  // Écran masqué : l'effacement a lieu si le minuteur tourne, sinon au retour, avant toute requête.
  const background = await boot(online);
  background.edit("CV");
  background.document.hidden = true;
  background.advance(16);
  const before = background.calls.length;
  await background.poll();
  background.empty();
  assert.equal(background.calls.length, before, "aucune requête en arrière-plan");

  const frozen = await boot(online);
  frozen.edit("profil");
  frozen.document.hidden = true;
  frozen.advance(16);
  frozen.pc.answer = () => "muet";
  void frozen.returnToScreen();
  frozen.empty();
});

test("A02 : la reconnexion relit le PC sans rien écrire, et dit que le texte en cours est perdu", async () => {
  const b = await boot(online);
  b.edit("CV");
  b.pc.answer = () => "coupé";
  b.advance(16);
  await b.poll();
  b.empty();
  assert.match(b.screen(), /non enregistré.*effacé/s);
  b.pc.answer = online;
  b.calls.length = 0;
  await b.poll();
  assert.equal(b.run("state.device.id"), "tel");
  assert.equal(b.run("state.view"), "activity");
  assert.ok(b.calls.length && b.calls.every((c) => c.startsWith("GET ")), b.calls.join(", "));
  assert.doesNotMatch(b.run("JSON.stringify(state)"), new RegExp(PRIVATE));
  // Sans texte en cours, aucune perte n'est annoncée.
  b.edit("lecture");
  b.pc.answer = () => 503;
  b.advance(16);
  await b.poll();
  assert.doesNotMatch(b.screen(), /non enregistré/);
});

test("A02 : avant l'échéance, un texte en cours survit à une coupure, sans envoi automatique", async () => {
  const b = await boot(online);
  b.edit("CV");
  b.pc.answer = () => "coupé";
  b.advance(10);
  await b.poll();
  b.pc.answer = online;
  b.calls.length = 0;
  await b.poll();
  assert.equal(b.run("state.draftText"), PRIVATE + " modifié");
  assert.equal(b.run("state.prepared"), null, "un accord préparé avant la coupure ne vaut plus");
  assert.ok(b.calls.every((c) => c.startsWith("GET ")));
  // Un contact réussi repousse l'échéance.
  b.advance(14);
  b.pc.answer = () => "coupé";
  await b.poll();
  assert.equal(b.run("state.draftText"), PRIVATE + " modifié");
});

test("A04 : à l'ouverture, 401, 403, 429, 503 et coupure se lisent différemment", async () => {
  for (const [status, connection, screen] of [
    [401, /^Non associé$/, /Associe cet appareil/],
    [403, /^Accès refusé/, /refuse l’accès/],
    [429, /synchronisation limitée/, /limite les demandes/],
    [503, /^Hors ligne$/, /PC inaccessible/],
    ["coupé", /^Hors ligne$/, /PC inaccessible/],
  ]) {
    const b = await boot(() => status);
    assert.match(b.connection(), connection, String(status));
    assert.match(b.screen(), screen, String(status));
    if (status !== 401) assert.doesNotMatch(b.screen(), /Associe cet appareil/, String(status));
    if (status !== 503 && status !== "coupé")
      assert.doesNotMatch(b.connection() + b.screen(), /Hors ligne|inaccessible/);
    assert.deepEqual(b.calls, ["GET session"], "aucune écriture à l'ouverture");
  }
});

test("A04 : après un refus ou une limite, la reprise attend une minute ; le bouton relance tout de suite", async () => {
  for (const status of [429, 403]) {
    const b = await boot(() => status);
    await b.poll();
    b.advance(0.5);
    await b.poll();
    assert.equal(b.calls.length, 1, status + " : pas d'insistance");
    b.advance(0.6);
    await b.poll();
    assert.equal(b.calls.length, 2, status + " : nouvel essai après une minute");
    b.pc.answer = online;
    const retry = walk(b.get("main")).find((e) => e.tag === "button" && textOf(e).includes("Réessayer"));
    await retry.listeners.click({ currentTarget: retry });
    await settle();
    assert.equal(b.run("state.device.id"), "tel");
    assert.match(b.connection(), /^Connecté/);
    assert.ok(b.calls.every((c) => c.startsWith("GET ")));
  }
  // Hors ligne, la reprise reste automatique et l'écran suit l'état réel.
  const b = await boot(() => 503);
  b.pc.answer = () => 429;
  await b.poll();
  assert.match(b.connection(), /limitée/);
  b.pc.answer = () => 401;
  b.advance(1.1);
  await b.poll();
  assert.match(b.connection(), /^Non associé$/);
});

test("A04 : un refus en milieu d'ouverture ne laisse pas une session à moitié chargée", async () => {
  for (const status of [503, 429, 403]) {
    const b = await boot((path) => (path === "session" ? 200 : status));
    assert.equal(b.run("state.device"), null, String(status));
    assert.equal(b.run("state.waiting"), true);
    b.pc.answer = online;
    b.advance(1.1);
    await b.poll();
    assert.equal(b.run("state.device.id"), "tel");
  }
});

test("A04 : session ouverte, un refus du PC n'est pas montré comme une coupure", async () => {
  const b = await boot(online);
  b.pc.answer = () => 403;
  await b.poll();
  assert.match(b.connection(), /^Accès refusé/);
  assert.match(b.run("$('stale').textContent"), /refuse l’accès/);
  await assert.rejects(b.run("api('profile','PATCH',{})"), /Aucune action envoyée/);
  assert.ok(b.calls.every((c) => c.startsWith("GET ")));
});

test("A02/A04 : l'application native applique la même échéance et les mêmes états", async () => {
  const contact = await import("../native-app/src/contact.ts");
  assert.equal(contact.expired(0, 5e9), false, "rien de lu, rien à effacer");
  assert.equal(contact.expired(1000, 1000 + 15 * 60000 - 1), false);
  assert.equal(contact.expired(1000, 1000 + 15 * 60000), true);
  assert.deepEqual([429, 403, 503, 500, undefined].map(contact.troubleOf), [
    "limited",
    "refused",
    "offline",
    "offline",
    "offline",
  ]);
  const app = fs.readFileSync(new URL("../native-app/App.tsx", import.meta.url), "utf8");
  const sync = app.slice(app.indexOf("async function sync()"), app.indexOf("const latest=useRef(sync)"));
  assert.ok(sync.indexOf("expired(synced.current)") > 0);
  assert.ok(sync.indexOf("expired(synced.current)") < sync.indexOf("lock.current"), "avant l'attente d'une réponse");
  assert.match(app, /function clearScreen\(\)\{[^}]*setDraft\(null\)[^}]*setText\(''\)/, "le texte en cours aussi");
});
