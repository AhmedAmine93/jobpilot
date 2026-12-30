import { ORIGIN } from "../../config.mjs";
import { agentMailView, secureMail, secureStoredMail } from "../../../lib/mail-security.mjs";
import { calendarRepository, outlookBusy } from "../../../lib/calendar.mjs";
import { clean, fail, redactError } from "../../http/respond.mjs";
import { errorFields } from "../../../lib/logger.mjs";
import { isRefusal } from "../../../lib/deferral.mjs";
import { providerPauses } from "../../../lib/provider-pauses.mjs";
import { gmailService, imapInbox } from "../../../lib/mail-providers.mjs";
import { graphRequest, inboxPages } from "../../../lib/outlook.mjs";
import { now } from "../../shared/dates.mjs";
import { offerLinks } from "../../../lib/watch.mjs";
import { replyRepository } from "../../../lib/replies.mjs";
import { safeUrl } from "../../../public/core.mjs";

// Messageries, agendas et réponses.
export function createMailService(deps) {
  const { activity, db, get, notifications, profiles, secrets, set, storeSecret, unseal } = deps;
  const mailState = {
    syncBusy: false,
    imapBusy: false,
    refreshInFlight: null,
    sessionGeneration: 0,
    calendarSyncBusy: false,
  };
  const oauth = new Map(),
    holds = providerPauses(db);
  function oauthConfig() {
    return {
      clientId: "",
      send: false,
      auto: false,
      calendar: false,
      accountType: "consumers",
      ...get("outlookConfig", {}),
    };
  }
  const authority = () =>
    "https://login.microsoftonline.com/" +
    (oauthConfig().accountType === "common" ? "common" : "consumers") +
    "/oauth2/v2.0";
  const scopes = () =>
    [
      "openid",
      "profile",
      "offline_access",
      "https://graph.microsoft.com/User.Read",
      "https://graph.microsoft.com/Mail.Read",
      ...(oauthConfig().send ? ["https://graph.microsoft.com/Mail.Send"] : []),
      ...(oauthConfig().calendar ? ["https://graph.microsoft.com/Calendars.ReadBasic"] : []),
    ].join(" ");
  async function exchange(params) {
    let resp;
    try {
      resp = await fetch(authority() + "/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(params),
        signal: AbortSignal.timeout(25000),
        redirect: "error",
      });
    } catch {
      fail("Impossible de joindre Microsoft.", 502);
    }
    const d = await resp.json();
    if (!resp.ok || !d.access_token)
      fail(
        "Microsoft : autorisation refusée (" +
          clean(d.error || resp.status, 100) +
          "). Reconnecte le compte si nécessaire.",
        401,
      );
    return { ...d, expiresAt: Date.now() + Number(d.expires_in || 3600) * 1000 };
  }
  async function outlookToken(force = false) {
    const t = secrets("outlookToken");
    if (!t) fail("Connecte d'abord Outlook dans Paramètres.", 401);
    if (!force && t.expiresAt > Date.now() + 60000) return t.access_token;
    if (!t.refresh_token) fail("Session expirée : reconnecte Outlook.", 401);
    if (!mailState.refreshInFlight) {
      const generation = mailState.sessionGeneration;
      mailState.refreshInFlight = exchange({
        client_id: oauthConfig().clientId,
        grant_type: "refresh_token",
        refresh_token: t.refresh_token,
        scope: scopes(),
      })
        .then((n) => {
          if (generation !== mailState.sessionGeneration) fail("Session Outlook modifiée.", 401);
          storeSecret("outlookToken", { ...n, refresh_token: n.refresh_token || t.refresh_token });
          return n.access_token;
        })
        .finally(() => {
          mailState.refreshInFlight = null;
        });
    }
    return mailState.refreshInFlight;
  }
  async function graph(endpoint, opts = {}) {
    deps.privacy.assertAllowed("mail");
    return graphRequest(endpoint, opts, { token: () => outlookToken(), refresh: () => outlookToken(true) });
  }
  const mailById = (id) => {
    if (profiles.active().id !== "principal" || typeof id !== "string" || id.length > 500) return null;
    const row = db.prepare("SELECT payload FROM mails WHERE id=?").get(id);
    return row ? secureStoredMail(JSON.parse(row.payload)) : null;
  };
  const putMail = (m) =>
    db
      .prepare("INSERT INTO mails(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload")
      .run(m.id, JSON.stringify(secureStoredMail(m)));
  function mailActivity(mail, prior = {}) {
    if (mail.security?.state === "quarantine") {
      activity.emit("mail.security.quarantined", {
        actor: "mail",
        profileId: "principal",
        entityKind: "mail",
        entityId: mail.id,
        dedup: mail.id,
      });
      return;
    }
    if (prior.id && prior.category === mail.category) return;
    const types = {
      Entretien: "interview.detected",
      "Offre reçue": "application.offer.received",
      Refus: "application.rejection.received",
      "Réponse potentielle": "mail.recruiter.received",
    };
    if (types[mail.category])
      activity.emit(types[mail.category], {
        actor: "mail",
        profileId: "principal",
        entityKind: "mail",
        entityId: mail.id,
        dedup: mail.internetMessageId || mail.id,
      });
  }
  function clearProviderMails(provider) {
    for (const r of db.prepare("SELECT id,payload FROM mails").all()) {
      const m = JSON.parse(r.payload);
      if (!m.manual && (m.provider || "outlook") === provider) db.prepare("DELETE FROM mails WHERE id=?").run(r.id);
    }
  }
  function clearOutlookMails() {
    calendar.clear("outlook");
    clearProviderMails("outlook");
    set("lastSync", null);
    set("syncDetails", null);
    set("syncError", "");
  }
  async function syncMail() {
    if (mailState.syncBusy) return { skipped: true };
    mailState.syncBusy = true;
    try {
      const generation = mailState.sessionGeneration,
        { messages, pages, truncated } = await inboxPages(graph);
      if (generation !== mailState.sessionGeneration) fail("Session Outlook modifiée.", 401);
      const existing = db
        .prepare("SELECT payload FROM mails")
        .all()
        .map((r) => JSON.parse(r.payload))
        .filter((m) => !m.manual && (m.provider || "outlook") === "outlook");
      const byId = new Map(existing.map((m) => [m.id, m])),
        byInternet = new Map(existing.filter((m) => m.internetMessageId).map((m) => [m.internetMessageId, m]));
      let added = 0,
        updated = 0;
      db.exec("BEGIN");
      try {
        for (const m of messages) {
          const prior = byId.get(m.id) || byInternet.get(m.internetMessageId) || {};
          const mail = {
            ...prior,
            provider: "outlook",
            id: m.id,
            threadId: clean(m.conversationId, 250) || prior.threadId || "",
            internetMessageId: m.internetMessageId || prior.internetMessageId || "",
            subject: m.subject || "(sans objet)",
            sender: m.from?.emailAddress?.name || "",
            address: m.from?.emailAddress?.address || "",
            preview: m.bodyPreview || "",
            received: m.receivedDateTime,
            webLink: safeUrl(m.webLink),
            isRead: m.isRead,
          };
          Object.assign(mail, secureMail(mail));
          if (prior.id && prior.id !== m.id) db.prepare("DELETE FROM mails WHERE id=?").run(prior.id);
          putMail(mail);
          mailActivity(mail, prior);
          byId.set(mail.id, mail);
          if (mail.internetMessageId) byInternet.set(mail.internetMessageId, mail);
          prior.id ? updated++ : added++;
        }
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      const result = { count: messages.length, added, updated, pages, truncated };
      set("lastSync", now());
      set("syncDetails", result);
      set("syncError", "");
      holds.forget("mail:outlook");
      activity.emit("mail.sync.completed", { actor: "connector" });
      return result;
    } catch (e) {
      set("syncError", redactError(e.message));
      throw e;
    } finally {
      mailState.syncBusy = false;
    }
  }
  function persistProviderMails(messages) {
    db.exec("BEGIN");
    try {
      for (const m of messages) {
        const row = db.prepare("SELECT payload FROM mails WHERE id=?").get(m.id),
          prior = row ? JSON.parse(row.payload) : {};
        const mail = secureMail(
          { ...prior, ...m, security: prior.security?.state === "quarantine" ? prior.security : m.security },
          { source: m.security?.state === "plain" ? "plain" : "preview" },
        );
        putMail(mail);
        mailActivity(mail, prior);
      }
      activity.emit("mail.sync.completed", { actor: "connector" });
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  const gmail = gmailService({
    get,
    set,
    secrets,
    storeSecret,
    origin: ORIGIN,
    persist: (messages) => {
      persistProviderMails(messages);
      holds.forget("mail:gmail");
    },
    clear: clearProviderMails,
    clearCalendar: () => calendar.clear("google"),
  });
  const calendar = calendarRepository(db, {
    activity,
    providers: () => [
      { id: "outlook", enabled: oauthConfig().calendar === true, connected: !!get("outlookToken") },
      {
        id: "google",
        enabled: gmail.status().calendar,
        connected: gmail.status().connected && gmail.status().calendarGranted,
      },
    ],
  });
  async function syncCalendar(provider) {
    deps.privacy.assertAllowed("mail");
    if (mailState.calendarSyncBusy) fail("Une consultation calendrier est déjà en cours.", 409);
    if (!["outlook", "google"].includes(provider)) fail("Fournisseur calendrier inconnu.");
    if (provider === "outlook" && (!oauthConfig().calendar || !get("outlookToken")))
      fail("Autorise la lecture du calendrier Outlook et reconnecte le compte.", 403);
    if (
      provider === "google" &&
      (!gmail.status().calendar || !gmail.status().calendarGranted || !gmail.status().connected)
    )
      fail("Autorise les disponibilités Google et reconnecte le compte.", 403);
    mailState.calendarSyncBusy = true;
    const start = now(),
      end = new Date(Date.now() + 7 * 86400000).toISOString();
    try {
      const snapshot = provider === "outlook" ? await outlookBusy(graph, start, end) : await gmail.freeBusy(start, end);
      return calendar.store(provider, snapshot);
    } catch (e) {
      calendar.clear(provider);
      activity.emit("calendar.sync.failed", { actor: "calendar", entityKind: "calendar" });
      throw e;
    } finally {
      mailState.calendarSyncBusy = false;
    }
  }
  const replies = replyRepository(db, {
    activity,
    mailById,
    activeName: () => profiles.active().name,
    account: () => get("outlookAccountId"),
    canSend: () => oauthConfig().send === true && !!get("outlookToken"),
    send: async ({ to, subject, body, accountRef }) => {
      if (accountRef !== get("outlookAccountId") || !oauthConfig().send || !get("outlookToken"))
        fail("Compte Outlook non autorisé.", 403);
      return graph("/me/sendMail", {
        method: "POST",
        body: JSON.stringify({
          message: {
            subject,
            body: { contentType: "Text", content: body },
            toRecipients: [{ emailAddress: { address: to } }],
          },
          saveToSentItems: true,
        }),
      });
    },
  });
  // Les événements restent en attente pendant une panne et repartent après : une ligne au début, une à la fin.
  let routeFailed = false;
  const noticeTimer = setInterval(() => {
    try {
      calendar.reminders();
      notifications.route();
      if (routeFailed) deps.log?.info("outbox.recovered");
      routeFailed = false;
    } catch (e) {
      if (!routeFailed) deps.log?.error("outbox.route_failed", errorFields(e));
      routeFailed = true;
    }
  }, 5000);
  noticeTimer.unref();
  const imapStatus = () => {
    const c = secrets("imapConfig");
    return {
      configured: !!c,
      provider: c?.provider || "yahoo",
      user: c?.user || "",
      auto: !!c?.auto,
      lastSync: get("imapLastSync"),
      error: get("imapError", ""),
    };
  };
  async function syncImap() {
    deps.privacy.assertAllowed("mail");
    if (mailState.imapBusy) fail("Synchronisation IMAP déjà en cours.", 409);
    const c = secrets("imapConfig");
    if (!c) fail("Configure IMAP dans Paramètres.", 401);
    mailState.imapBusy = true;
    try {
      const r = await imapInbox(c);
      persistProviderMails(r.messages);
      holds.forget("mail:imap");
      set("imapLastSync", now());
      set("imapError", "");
      return { count: r.messages.length, truncated: r.truncated };
    } catch (e) {
      set("imapError", redactError(e.message));
      throw e;
    } finally {
      mailState.imapBusy = false;
    }
  }
  // Rien d'automatique ne part pendant un arrêt d'urgence, ni pour un profil en pause. Un essai refusé marquerait
  // le compte en erreur pour rien. Ces trois boîtes appartiennent au profil principal.
  const quiet = () => deps.emergencyActive() || deps.queue?.profilePaused("principal");
  /**
   * Lecture automatique d'une boîte. Un accès refusé l'arrête : répéter un mauvais mot de passe finit par bloquer le compte.
   * Elle repart après une lecture réussie à la main ou une nouvelle connexion.
   */
  const automatic = (box, errorKey, read) => {
    if (holds.has(box)) return;
    read().catch((e) => {
      if (isRefusal(e)) {
        holds.refuse(box, redactError(e.message));
        set(errorKey, redactError(e.message) + " Lecture automatique arrêtée : corrige l’accès, puis relis à la main.");
      } else if (e.status === 429 && Number.isFinite(e.retryAt))
        holds.set(box, e.retryAt, { reason: redactError(e.message), doubtful: !!e.doubtful });
    });
  };
  const otherMailTimer = setInterval(
    () => {
      if (quiet()) return;
      if (gmail.status().auto && gmail.status().connected) automatic("mail:gmail", "gmailError", gmail.sync);
      if (imapStatus().auto && imapStatus().configured) automatic("mail:imap", "imapError", syncImap);
    },
    15 * 60 * 1000,
  );
  otherMailTimer.unref();
  const timer = setInterval(
    () => {
      if (!quiet() && oauthConfig().auto && get("outlookToken")) automatic("mail:outlook", "syncError", syncMail);
    },
    5 * 60 * 1000,
  );
  timer.unref();
  function mailReport() {
    const active = profiles.active().id,
      scoped = db
        .prepare(
          "SELECT m.payload FROM mailbox_messages m JOIN mailbox_accounts a ON a.id=m.account_id WHERE a.profile_id=? ORDER BY m.received DESC LIMIT 1000",
        )
        .all(active)
        .map((row) => unseal(row.payload)),
      messages = [
        ...(active === "principal"
          ? db
              .prepare("SELECT payload FROM mails")
              .all()
              .map((row) => JSON.parse(row.payload))
          : []),
        ...scoped,
      ].map(agentMailView),
      links = new Set(),
      relevant = messages.filter((m) => m.security.state !== "quarantine" && m.category !== "Autre");
    for (const m of messages.filter((m) => m.category === "Alerte d’offres"))
      for (const url of offerLinks(m.preview)) links.add(url);
    return {
      messages: messages.length,
      relevant: relevant.length,
      unlinked: relevant.filter((m) => !m.linkedJob && m.category !== "Alerte d’offres").length,
      alertLinks: links.size,
      quarantined: messages.filter((m) => m.security.state === "quarantine").length,
    };
  }
  return {
    mailHolds: holds,
    mailState,
    oauth,
    oauthConfig,
    authority,
    scopes,
    exchange,
    graph,
    mailById,
    putMail,
    mailActivity,
    clearProviderMails,
    clearOutlookMails,
    syncMail,
    gmail,
    calendar,
    syncCalendar,
    replies,
    imapStatus,
    syncImap,
    mailReport,
  };
}
