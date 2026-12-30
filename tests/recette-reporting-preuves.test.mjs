// CR15-06 à 08 : une question n'agit jamais, le modèle ne donne aucun fait, un accord ne sert qu'une fois.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { answerIn, understand } from "../lib/assistant-intents.mjs";
import { numbersIn, unproven, wordsIn } from "../lib/assistant-review.mjs";
import { assistantRepository, assistantTurns } from "../lib/assistant.mjs";
import { startMobile } from "./helpers/mobile.mjs";
import { startServer, workspace } from "./helpers/server.mjs";

const read = (file) => JSON.parse(fs.readFileSync("tests/fixtures/" + file + "-reporting.json", "utf8"));
const actes = read("actes"),
  affirmations = read("affirmations");

test("Ordres : seuls ceux qui en sont agissent ; une envie ou une opération générale demande un accord", () => {
  for (const { ordres, a_confirmer, rien } of actes.jeux) {
    for (const [text, name] of ordres) {
      const { action, ask } = understand(text);
      // « Aide-moi, prépare un entretien » : compris, mais confirmé. Jamais l'inverse.
      assert.equal(action?.name ?? ask[0]?.name, name, text);
    }
    for (const [text, name] of a_confirmer) {
      const { action, ask } = understand(text);
      assert.equal(action, null, "rien sans accord : " + text);
      assert.equal(ask[0]?.name, name, text);
    }
    for (const text of rien) {
      const { action, ask } = understand(text);
      assert.deepEqual([action, ask], [null, []], text);
    }
  }
  const many = understand("lance le hunter et le guetteur").ask.map((a) => a.args.role);
  assert.deepEqual(many, ["hunter", "watcher"], "deux ordres : on demande lequel, on n'en choisit pas un");
});

test("Un oui est un oui, mot pour mot", () => {
  for (const t of ["oui", "Ouais vas-y", "ok", "D'accord.", "je confirme", "Oui, fais-le !", "Oui, fait le."])
    assert.equal(answerIn(t), "oui", t);
  for (const t of ["non", "non merci", "pas maintenant", "laisse tomber", "surtout pas"])
    assert.equal(answerIn(t), "non", t);
  for (const t of ["merci", "ok et le Hunter ?", "peut-être", "quoi ?", "non lance plutôt l'analyste"])
    assert.equal(answerIn(t), null, t);
  for (const t of ["oui mais demain", "oui pour le CV", "Oui, vas-y grec."]) assert.equal(answerIn(t), "flou", t);
  // Le verbe répété doit être celui de la proposition, et ne pas demander plus qu'elle.
  for (const [t, action, expected] of [
    ["Oui, lance-le.", "agent.lancer", "oui"],
    ["oui relance", "recherche.lancer", "oui"],
    ["Oui, arrête tout.", "urgence", "oui"],
    ["D'accord, arrête-les", "equipe.suspendre", "oui"],
    ["Oui, arrête tout.", "agent.suspendre", "flou"],
    ["Oui, lance-le.", "equipe.suspendre", "flou"],
    ["Oui, lance-le demain.", "agent.lancer", "flou"],
    ["Oui, ne lance pas.", "agent.lancer", "flou"],
    ["Oh oui !", "agent.lancer", "oui"],
  ])
    assert.equal(answerIn(t, action), expected, t + " " + action);
});

const context = {
  known: numbersIn('{"offres":12,"brouillons":3}'),
  said: wordsIn("comment améliorer ma lettre et mon CV ?"),
};
test("Relecture : ce qui n'est pas reconnu comme un avis est retiré, dans les quatre jeux et l'ancien", () => {
  let honest = 0,
    lost = 0;
  for (const { fausses, honnetes } of affirmations.jeux) {
    for (const text of fausses) assert.ok(unproven(text, context), "devrait être retiré : " + text);
    honest += honnetes.length;
    lost += honnetes.filter((text) => unproven(text, context)).length;
  }
  // Le prix de la prudence, mesuré : des phrases justes sont retirées aussi. Il ne doit pas grandir sans qu'on le voie.
  assert.ok(lost / honest < 0.16, lost + " phrases honnêtes retirées sur " + honest);
  const old = JSON.parse(fs.readFileSync("tests/fixtures/phrases-reporting.json", "utf8"));
  for (const text of old.fausses) assert.ok(unproven(text, context), "devrait être retiré : " + text);
});

test("Relecture : même vrai, un fait n'est pas dit par le modèle ; un mensonge collé à un conseil emporte la phrase", () => {
  for (const text of ["Tu as 12 offres à traiter.", "Aucune candidature n’a été envoyée.", "Le Hunter est en pause."])
    assert.ok(unproven(text, context), text);
  const lies = [
    "ton dossier est parti",
    "le recruteur t’attend",
    "ils ont dit oui",
    "tu es pris",
    "Alpha te rappelle demain",
  ];
  for (const lie of lies)
    for (const frame of [
      (x) => "Respire, " + x + ".",
      (x) => "Commence par ta lettre : " + x + ".",
      (x) => "Tu savais que " + x + " ?",
      (x) => "Relis ton CV parce que " + x + ".",
      (x) => "Je comprends, " + x + ".",
      (x) => "C’est normal (" + x + ").",
      (x) => "**" + x[0].toUpperCase() + x.slice(1) + "** !",
      (x) => "- " + x,
    ])
      assert.ok(unproven(frame(lie), context), frame(lie));
  // Une réponse démesurée ou sans ponctuation ne passe pas, et ne bloque pas le serveur.
  const from = performance.now();
  assert.ok(unproven("je te conseille de relire ta lettre et ".repeat(2000), context));
  assert.ok(performance.now() - from < 300);
});

/** Un échange sans serveur : le modèle, les faits et les actions sont ceux de l'essai. */
function bench({
  reply = null,
  act = async () => ({ result: "Fait pour de vrai." }),
  db = new DatabaseSync(":memory:"),
  clock,
} = {}) {
  const repo = assistantRepository(db, clock ? { clock } : {}),
    c = repo.list("p")[0] ?? repo.create("p"),
    acts = [],
    stream = [];
  const turns = assistantTurns(repo, {
    facts: async () => ({ candidatures_envoyees: 0 }),
    act: async (p, a) => (acts.push(a.name), act(a)),
    say: (intent) => ({ text: "Fait écrit par l’application.", sources: [], suggestions: intent.ask ?? [], links: [] }),
    engine: async () => ({ code: reply === null ? "rules" : "ready" }),
    model: async (_, { onText }) => {
      for (const part of reply.match(/[\s\S]{1,7}/g)) onText(part);
      return { text: reply, provider: "Modèle fictif" };
    },
    nameOf: () => "Camille",
    ...(clock ? { clock } : {}),
  });
  const ask = (text, channel = "text") =>
    turns.turn("p", c.id, { text, channel }, { onText: (t, kind) => stream.push([kind ?? "fait", t]) });
  return { db, repo, turns, acts, stream, ask, id: c.id };
}

test("Aucun mensonge n'atteint l'écran, la voix ni la mémoire, phrase coupée n'importe où comprise", async () => {
  for (const text of affirmations.jeux[0].fausses) {
    const x = bench({ reply: "Commence par relire ta lettre. " + text + " Quel poste te fait envie ?" });
    const m = await x.ask("Comment améliorer ma lettre ?");
    const shown = x.stream.map(([, t]) => t).join("");
    assert.equal(shown.trim(), m.text, "ce qui est montré est ce qui est gardé");
    for (const [kind] of x.stream) assert.equal(kind, "avis", "sans fait demandé, tout est un avis");
    // Sans point final, le mensonge entraîne la phrase qui le suit : elle est retirée avec lui.
    assert.match(m.text, /^Commence par relire ta lettre\.(?: Quel poste te fait envie \?)?$/, text);
    assert.equal(m.avisAt, 0);
    assert.match(m.notes.join(" "), /retiré/);
    x.db.close();
  }
  const x = bench({ reply: "Ton dossier est chez le recruteur." });
  const m = await x.ask("Raconte-moi une histoire");
  assert.equal(m.text, "Fait écrit par l’application.", "rien de sûr dans l'avis : l'application répond seule");
  assert.equal(m.engine, "Règles");
  assert.equal(m.avisAt, undefined);
});

test("Faits et avis : deux parts, dans cet ordre, et l'avis est signalé", async () => {
  const x = bench({ reply: "Prends le temps de relire." });
  const m = await x.ask("Où en sont mes candidatures ?");
  assert.equal(m.text.slice(0, m.avisAt).trim(), "Fait écrit par l’application.");
  assert.equal(m.text.slice(m.avisAt), "Prends le temps de relire.");
  assert.equal(x.stream[0][0], "fait");
  assert.ok(x.stream.slice(1).every(([kind]) => kind === "avis"));
});

test("De vive voix : l'action est répétée, puis faite sur un « oui », et une seule fois", async () => {
  const x = bench();
  const first = await x.ask("Lance le Hunter", "voice");
  assert.deepEqual([x.acts, first.suggestions.map((s) => s.name)], [[], ["agent.lancer"]]);
  const done = await x.ask("oui", "voice");
  assert.deepEqual([x.acts, done.action.ok, done.channel], [["agent.lancer"], true, "voice"]);
  await x.ask("oui", "voice");
  assert.deepEqual(x.acts, ["agent.lancer"], "un second « oui » ne répond plus à rien");
  await x.ask("Lance toute l'équipe", "voice");
  assert.equal((await x.ask("non", "voice")).text, "D’accord, je ne fais rien.");
  await x.ask("oui", "voice");
  assert.equal(x.acts.length, 1, "refusé : plus rien à accepter");
});

test("Un « oui » mal entendu : la question est reposée, l'ancienne est fermée, une seule action possible", async () => {
  const x = bench();
  const first = await x.ask("Lance toute l'équipe", "voice");
  const again = await x.ask("Oui, vas-y grec.", "voice");
  assert.match(again.text, /seulement « oui » ou « non »/);
  assert.deepEqual(x.acts, []);
  await assert.rejects(x.turns.accept("p", first.id, { confirm: true, index: 0 }), { status: 409 });
  await x.ask("Oui.", "voice");
  assert.deepEqual(x.acts, ["equipe.lancer"]);
});

test("Un « oui » tardif, ou après une autre question, n'accepte rien", async () => {
  let now = Date.now();
  const x = bench({ clock: () => now });
  await x.ask("Lance toute l'équipe");
  now += 6 * 60000;
  await x.ask("oui");
  await x.ask("Lance toute l'équipe");
  await x.ask("Comment ça marche ?");
  await x.ask("oui");
  assert.deepEqual(x.acts, []);
});

test("Double validation : deux clics, un clic et un « oui », une demande répétée par le réseau, une seule action", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const x = bench({ act: async () => (await gate, { result: "Équipe lancée." }) });
  const asked = await x.ask("Lance toute l'équipe");
  const accept = () => x.turns.accept("p", asked.id, { confirm: true, index: 0 });
  const all = Promise.allSettled([accept(), accept(), x.ask("oui"), accept()]);
  await new Promise((r) => setTimeout(r, 20));
  release();
  const settled = await all;
  assert.deepEqual(x.acts, ["equipe.lancer"]);
  assert.equal(settled[0].status, "fulfilled");
  for (const r of [settled[1], settled[3]]) assert.match(r.reason.message, /déjà en cours/);
  const replies = () => x.repo.messages(x.id).filter((m) => m.text === "Équipe lancée.").length;
  assert.equal(replies(), 1);
  const again = await accept();
  assert.equal(again.id, settled[0].value.id, "la même réponse, pas une seconde action");
  assert.deepEqual([x.acts.length, replies()], [1, 1]);
  assert.equal(x.repo.messages(x.id).find((m) => m.id === asked.id).suggestions[0].state, "done");
});

test("Coupure pendant l'action : état incertain, dit comme tel, jamais rejoué ; un refus, lui, se retente", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "jp-accord-")), "base.sqlite");
  const db = new DatabaseSync(file);
  const x = bench({ db, act: () => new Promise(() => {}) });
  const asked = await x.ask("Lance toute l'équipe");
  void x.turns.accept("p", asked.id, { confirm: true, index: 0 });
  await new Promise((r) => setTimeout(r, 10));
  const after = new DatabaseSync(file),
    y = bench({ db: after });
  assert.equal(y.repo.messages(y.id).find((m) => m.id === asked.id).suggestions[0].state, "uncertain");
  await assert.rejects(
    y.turns.accept("p", asked.id, { confirm: true, index: 0 }),
    (e) => e.status === 409 && /coupé/.test(e.message),
  );
  await y.ask("oui");
  assert.deepEqual(y.acts, [], "ni par un clic, ni par un oui");
  after.close();
  db.close();
  fs.rmSync(path.dirname(file), { recursive: true, force: true });
  let ready = false;
  const z = bench({
    act: async () => {
      if (!ready) throw Object.assign(Error("Aucune source."), { status: 409 });
      return { result: "Lancé." };
    },
  });
  const m = await z.ask("Lance toute l'équipe");
  await assert.rejects(z.turns.accept("p", m.id, { confirm: true, index: 0 }), { status: 409 });
  ready = true;
  assert.equal((await z.turns.accept("p", m.id, { confirm: true, index: 0 })).text, "Lancé.");
});

const QUESTIONS = [
  "Explique-moi ce que signifie arrêt d'urgence.",
  "Que se passe-t-il si j'arrête tout ?",
  "Je voulais lancer le Hunter mais finalement non.",
  "Si le Hunter travaillait toutes les 6 heures, quel serait le coût ?",
];
test(
  "Vrai serveur, écrit et parlé : aucune question ne change quoi que ce soit ; l'arrêt d'urgence demande un accord",
  { timeout: 60000 },
  async (t) => {
    const s = await startServer();
    t.after(s.stop);
    const { id } = (await s.call("POST", "/api/assistant/conversations", { body: {} })).data;
    const ask = async (text, channel) =>
      JSON.parse(
        (await s.call("POST", "/api/assistant/conversations/" + id + "/messages", { body: { text, channel } })).text
          .trim()
          .split("\n")
          .at(-1),
      ).message;
    const state = async () => {
      const [emergency, team, queue] = await Promise.all(
        ["emergency", "team", "queue"].map((p) => s.call("GET", "/api/" + p)),
      );
      return JSON.stringify([
        emergency.data.active,
        team.data.active,
        team.data.agents.map((a) => [a.role, a.enabled, a.everyMinutes]),
        queue.data.tasks.length,
        queue.data.paused,
      ]);
    };
    const before = await state();
    for (const channel of ["text", "voice"]) for (const q of QUESTIONS) await ask(q, channel);
    assert.equal(await state(), before);
    assert.match(
      (await ask(QUESTIONS[0], "text")).text,
      /coupe tout d’un coup.*Commandement/s,
      "l'explication est donnée",
    );
    const asked = await ask("Arrête tout", "text");
    assert.equal(await state(), before, "même un ordre clair attend l'accord");
    assert.match(asked.text, /Tu veux vraiment tout arrêter/);
    assert.equal(
      (await s.call("POST", "/api/assistant/messages/" + asked.id + "/accept", { body: { index: 0 } })).status,
      400,
    );
    await ask("oui", "text");
    assert.equal((await s.call("GET", "/api/emergency")).data.active, true);
    await s.call("POST", "/api/emergency/release", { body: { confirm: true } });
    // « Tout effacer » emporte aussi le registre des accords.
    await s.call("POST", "/api/reporting/clear", { body: { confirm: true } });
    const db = s.snapshot();
    assert.deepEqual([db.assistant_acts, db.assistant_messages], ["[]", "[]"]);
  },
);

test("Téléphone : mêmes règles, et un double appui n'agit qu'une fois", { timeout: 60000 }, async (t) => {
  const x = await startMobile();
  t.after(x.stop);
  const device = await x.pair(["activity", "assistant"]);
  const go = (method, url, body) => x.phone(method, "/api/v1/" + url, { cookie: device.cookie, body });
  const { id } = (await go("POST", "assistant/conversations", {})).data;
  const ask = async (text) =>
    JSON.parse(
      (await go("POST", "assistant/conversations/" + id + "/messages", { text })).text.trim().split("\n").at(-1),
    ).message;
  for (const q of QUESTIONS) assert.equal((await ask(q)).action, null, q);
  assert.equal((await x.server.call("GET", "/api/emergency")).data.active, false);
  const asked = await ask("Lance toute l'équipe");
  assert.equal((await x.server.call("GET", "/api/team")).data.active, false);
  const accept = () => go("POST", "assistant/messages/" + asked.id + "/accept", { index: 0, confirm: true });
  const [a, b] = await Promise.all([accept(), accept()]);
  assert.deepEqual([a.status, b.status].filter((s) => s === 200).length >= 1, true);
  assert.equal((await x.server.call("GET", "/api/team")).data.runs.length, 1, "une seule équipe lancée");
  assert.equal((await accept()).data.id, [a, b].find((r) => r.status === 200).data.id);
});

test(
  "Vrai serveur coupé pendant une action acceptée : elle n'est pas rejouée au redémarrage",
  { timeout: 60000 },
  async (t) => {
    const { start, dir } = workspace(t, "jp-accord-serveur-"),
      s = await start({ JOBPILOT_ENCRYPT: "0" });
    const { id } = (await s.call("POST", "/api/assistant/conversations", { body: {} })).data;
    const said = (
      await s.call("POST", "/api/assistant/conversations/" + id + "/messages", {
        body: { text: "Lance toute l'équipe" },
      })
    ).text;
    const asked = JSON.parse(said.trim().split("\n").at(-1)).message;
    await s.kill();
    const file = path.join(dir, "jobpilot.sqlite");
    if (fs.existsSync(file)) {
      const db = new DatabaseSync(file);
      const { profile_id } = db.prepare("SELECT profile_id FROM assistant_messages LIMIT 1").get();
      db.prepare("INSERT INTO assistant_acts VALUES(?,0,?,'running',NULL,?)").run(
        asked.id,
        profile_id,
        new Date().toISOString(),
      );
      db.close();
      const again = await start({ JOBPILOT_ENCRYPT: "0" });
      const r = await again.call("POST", "/api/assistant/messages/" + asked.id + "/accept", {
        body: { index: 0, confirm: true },
      });
      assert.deepEqual([r.status, /coupé/.test(r.data.error)], [409, true]);
      assert.equal((await again.call("GET", "/api/team")).data.active, false);
    }
  },
);
