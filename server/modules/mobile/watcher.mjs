import { fail } from "../../http/respond.mjs";
import { onlyKeys } from "../../http/validate.mjs";

// Guetteur sur le téléphone : lire, relire, valider, s'opposer, suivre. Le PC garde les comptes et fait l'envoi.
// L'envoi suit les mêmes étapes que sur le PC : texte figé, empreinte, second accord, arrêt d'urgence, plafonds.
export function phoneWatcher({ watcher, accounts, profiles, db, guard, disabled = false }) {
  const senders = (profileId) =>
    accounts
      .list(profileId)
      .filter((a) => a.send && a.connected)
      .map(({ id, label }) => ({ id, label }));
  function overview(profileId) {
    const q = watcher.list(profileId),
      byId = new Map(q.contacts.map((c) => [c.id, c]));
    return {
      publications: q.publications
        .filter((p) => ["lead", "review"].includes(p.state))
        .slice(0, 30)
        .map((p) => ({
          id: p.id,
          state: p.state,
          company: p.company,
          url: p.url,
          text: String(p.text || "").slice(0, 600),
          published: p.published,
        })),
      contacts: q.contacts
        .slice(0, 50)
        .map((c) => ({ id: c.id, company: c.company, role: c.role, channel: c.channel, blocked: c.blocked })),
      outreach: q.outreach.slice(0, 30).map((o) => ({
        id: o.id,
        company: byId.get(o.contact_id)?.company || "Contact retiré",
        state: o.state,
        outcome: o.outcome,
        updated: o.updated,
      })),
      canSend: !disabled && senders(profileId).length > 0,
    };
  }
  function draft(profileId, contactId) {
    return {
      ...watcher.draft(profileId, contactId),
      accounts: senders(profileId),
      versions: db
        .prepare("SELECT id,label FROM versions WHERE profile_id=? ORDER BY created DESC LIMIT 10")
        .all(profileId),
      profileVersion: profiles.requireProfile(profileId).version,
    };
  }
  function prepare(profileId, contactId, body) {
    const b = onlyKeys(body, "accountId", "subject", "body", "versionId", "profileVersion", "confirm");
    guard(profileId);
    const { id, intent } = watcher.prepareEmail(profileId, contactId, {
      accountId: b.accountId,
      expectedVersion: b.profileVersion,
      subject: b.subject,
      body: b.body,
      versionId: b.versionId || null,
      confirm: b.confirm,
    });
    const { to, subject, body: text, versionId, identity } = intent.payload;
    return {
      id,
      digest: intent.digest,
      expiresAt: new Date(intent.expires).toISOString(),
      preview: { from: identity, to, subject, body: text, withCv: !!versionId },
    };
  }
  async function execute(profileId, outreachId, body) {
    const b = onlyKeys(body, "digest", "confirm");
    guard(profileId);
    return watcher.executeEmail(profileId, outreachId, b);
  }
  const actions = {
    prepare,
    execute,
    block: (profileId, id, b) => watcher.block(profileId, id, b),
    outcome: (profileId, id, b) => watcher.outcome(profileId, id, b),
    dismiss: (profileId, id, b) => watcher.erasePublication(profileId, id, b),
  };
  return {
    overview,
    draft,
    act: (op, profileId, id, b) =>
      Object.hasOwn(actions, op) ? actions[op](profileId, id, b) : fail("Route introuvable.", 404),
  };
}
