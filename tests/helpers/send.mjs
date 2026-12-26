// Montages des cinq chemins d'envoi avec transports fictifs : aucun message réel ne part.
import { Readable } from "node:stream";
import { DatabaseSync } from "node:sqlite";
import { applicationRepository } from "../../lib/applications.mjs";
import { activityRepository } from "../../lib/activity.mjs";
import { emptyCandidate } from "../../lib/candidate-profile.mjs";
import { replyRepository } from "../../lib/replies.mjs";
import { mailAccountRepository } from "../../lib/mail-accounts.mjs";
import { createMailRoutes } from "../../server/modules/mail/routes.mjs";

const start = Date.parse("2026-12-21T10:00:00Z");
export function clockAt() {
  let time = start;
  return { clock: () => time, tick: (ms) => (time += ms) };
}

export function dossiers({ transport } = {}) {
  const db = new DatabaseSync(":memory:");
  const time = clockAt();
  const calls = [];
  const recorded = [];
  const versions = new Map();
  const profile = {
    id: "p1",
    label: "Profil fictif",
    name: "Personne fictive",
    headline: "Support SQL",
    location: "Ville fictive",
    version: 1,
    cv: "Personne fictive\nEXPÉRIENCE\nSQL, Oracle, API REST.",
    candidate: emptyCandidate(),
  };
  const jobs = new Map(
    ["j1", "j2"].map((id) => [
      id,
      {
        id,
        title: "DBA SQL",
        company: "Entreprise fictive",
        location: "Ville fictive",
        category: "Bases de données",
        description: "Oracle SQL",
        url: "https://example.invalid/" + id,
        linkType: "source",
        status: "À étudier",
      },
    ]),
  );
  let account = { ref: "compte-fictif", label: "Compte fictif" };
  const options = {
    activity: activityRepository(db),
    jobById: (id) => jobs.get(id),
    allJobs: () => [...jobs.values()],
    requireProfile: () => profile,
    versionById: (id) => versions.get(id),
    saveVersion: (d) => {
      const id = "v" + (versions.size + 1);
      versions.set(id, { id, job_id: d.jobId, profile_id: d.profileId, text: d.cv });
      return id;
    },
    onRecorded: (id, proof) => recorded.push({ id, ...proof }),
    account: () => account,
    clock: time.clock,
    send: async (message) => {
      calls.push(message);
      if (transport) await transport(message);
    },
  };
  const repo = applicationRepository(db, options);
  const expected = (d) => ({ expectedRevision: d.revision, digest: d.digest });
  const approved = (jobId = "j1") => {
    let d = repo.create({ jobId, profileId: "p1", expectedProfileVersion: 1, versionId: null });
    d = repo.edit(d.id, {
      ...expected(d),
      cv: d.snapshot.cv,
      subject: d.snapshot.subject,
      body: d.snapshot.body,
      recipient: "recruteur@example.invalid",
      answers: Object.fromEntries(d.snapshot.answers.map((q) => [q.id, q.answer])),
      customQuestions: d.snapshot.customQuestions,
    });
    return repo.approve(d.id, { ...expected(d), confirm: true, factsReviewed: true });
  };
  return {
    db,
    repo,
    calls,
    recorded,
    profile,
    expected,
    approved,
    tick: time.tick,
    switchAccount: (ref) => (account = { ref, label: ref }),
    restart: () => applicationRepository(db, options),
  };
}

export function replies({ transport } = {}) {
  const db = new DatabaseSync(":memory:");
  const time = clockAt();
  const calls = [];
  let account = "compte-fictif";
  const mail = {
    id: "m1",
    provider: "outlook",
    address: "recruteur@example.invalid",
    subject: "Votre candidature",
    sender: "Recruteur fictif",
    preview: "Nous vous proposons un entretien.",
    category: "Entretien",
  };
  const options = {
    mailById: () => mail,
    activeName: () => "Personne fictive",
    account: () => account,
    canSend: () => true,
    activity: activityRepository(db),
    clock: time.clock,
    send: async (message) => {
      calls.push(message);
      if (transport) await transport(message);
    },
  };
  const repo = replyRepository(db, options);
  return {
    db,
    repo,
    calls,
    mail,
    tick: time.tick,
    switchAccount: (ref) => (account = ref),
    restart: () => replyRepository(db, options),
  };
}

// Compte Gmail fictif : le transport est la fonction fetch injectée.
export function accounts({ transport } = {}) {
  const db = new DatabaseSync(":memory:");
  const time = clockAt();
  const calls = [];
  const profile = { id: "p1", version: 1 };
  let attachment = Buffer.from("pièce fictive");
  const options = {
    seal: JSON.stringify,
    unseal: JSON.parse,
    profiles: { requireProfile: () => profile },
    origin: "http://localhost:4317",
    attachment: () => attachment,
    activity: activityRepository(db),
    clock: time.clock,
    fetcher: async (url, init) => {
      calls.push({ url: String(url), init });
      if (transport) await transport();
      return new Response(JSON.stringify({ id: "reference-fictive" }));
    },
  };
  const repo = mailAccountRepository(db, options);
  const { id } = repo.create("p1", {
    provider: "gmail",
    label: "Compte fictif",
    send: true,
    confirm: true,
    clientId: "fictif.apps.googleusercontent.com",
    clientSecret: "secret-fictif",
  });
  const token = {
    access: "jeton-fictif",
    refresh: "rafraichissement-fictif",
    scope: "https://www.googleapis.com/auth/gmail.send",
    expires: time.clock() + 86400000,
  };
  db.prepare("UPDATE mailbox_accounts SET identity=?,token=? WHERE id=?").run(
    "personne@example.invalid",
    JSON.stringify(token),
    id,
  );
  const message = {
    to: "recruteur@example.invalid",
    subject: "Candidature fictive",
    body: "Bonjour",
    versionId: "v1",
    expectedVersion: 1,
    confirm: true,
  };
  return {
    db,
    repo,
    id,
    calls,
    message,
    profile,
    tick: time.tick,
    changeAttachment: (text) => (attachment = Buffer.from(text)),
    restart: () => mailAccountRepository(db, options),
  };
}

// Envoi direct Outlook : la vraie route, avec des dépendances fictives.
export function direct({ transport } = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE sends(id TEXT PRIMARY KEY,status TEXT,created TEXT,job_id TEXT,kind TEXT)");
  const calls = [];
  const job = { id: "j1", status: "À étudier" };
  const deps = {
    accounts: {},
    profiles: { active: () => ({ id: "principal" }) },
    oauthConfig: () => ({ send: true }),
    requiredJob: () => job,
    applications: { busy: () => false, findJob: () => null },
    legacySending: new Set(),
    db,
    activity: { emit: () => {} },
    event: () => {},
    patchJob: (target, patch) => Object.assign(target, patch),
    graph: async (url, init) => {
      calls.push({ url, init });
      if (transport) await transport();
      return {};
    },
  };
  const send = async (body) => {
    const req = Readable.from([Buffer.from(JSON.stringify(body))]);
    Object.assign(req, { method: "POST", headers: { "content-type": "application/json" } });
    const res = {
      writeHead(status) {
        this.status = status;
      },
      setHeader() {},
      end(text) {
        this.text = text;
      },
    };
    const route = createMailRoutes(deps);
    await route({ p: "/api/outlook/send", req, res, u: new URL("http://localhost/api/outlook/send") });
    return res;
  };
  const message = {
    jobId: "j1",
    to: "recruteur@example.invalid",
    subject: "Candidature fictive",
    body: "Bonjour",
    sendId: "envoi-1",
    confirm: true,
  };
  return { db, send, calls, job, message, restart: () => (deps.legacySending = new Set()) };
}
