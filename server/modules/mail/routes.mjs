import { onlyKeys } from "../../http/validate.mjs";
import { rememberReturn, returnLocation } from "../../shared/oauth-return.mjs";
import { IMAP_HOSTS } from "../../../lib/mail-providers.mjs";
import { ORIGIN } from "../../config.mjs";
import { STATUSES, normalize } from "../../../public/core.mjs";
import { accountRoutes } from "../../../lib/account-routes.mjs";
import { agentContext } from "../../../lib/agent-contracts.mjs";
import {
  agentMailView,
  inspectMailBody,
  safeMailMatches,
  secureMail,
  secureStoredMail,
} from "../../../lib/mail-security.mjs";
import { body, clean, fail, response } from "../../http/respond.mjs";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { datePlus, now } from "../../shared/dates.mjs";
import { graphRequest } from "../../../lib/outlook.mjs";
import { offerLinks } from "../../../lib/watch.mjs";
import { versionAttachment } from "../../../lib/application-docs.mjs";

// Messageries, comptes et réponses.
export function createMailRoutes(deps) {
  const {
    accounts,
    activity,
    allJobs,
    applications,
    authority,
    calendar,
    clearOutlookMails,
    clearProviderMails,
    db,
    event,
    exchange,
    get,
    gmail,
    graph,
    imapStatus,
    legacySending,
    mailActivity,
    mailById,
    mailState,
    oauth,
    oauthConfig,
    outreachGuard,
    patchJob,
    profiles,
    putMail,
    replies,
    requiredJob,
    scopes,
    secrets,
    sendGuard,
    set,
    storeSecret,
    syncImap,
    syncMail,
    transaction,
  } = deps;
  return async function mailRoutes({ p, req, res, u }) {
    if (
      await accountRoutes({
        p,
        req,
        res,
        u,
        accounts,
        profileId: profiles.active().id,
        body,
        response,
        beforeSend: () => sendGuard(profiles.active().id),
        rememberReturn,
        returnLocation,
      })
    )
      return;
    // La boîte historique et ses brouillons appartiennent au seul profil principal.
    const principal = profiles.active().id === "principal";
    if (p === "/api/replies" && req.method === "GET")
      return response(res, 200, { drafts: principal ? replies.list() : [] });
    if (!principal && (/^\/api\/replies(\/|$)/.test(p) || p === "/api/mail/content" || p === "/api/mail/link"))
      fail("Utilise un compte de messagerie associé au profil.", 403);
    if (p === "/api/replies" && req.method === "POST") {
      const b = await body(req);
      const ctx = agentContext("reply", { prepare: () => replies.create(b.mailId) });
      return response(res, 201, ctx.call("prepare"));
    }
    if (p.startsWith("/api/replies/")) {
      const [id, op] = p.slice("/api/replies/".length).split("/");
      if (req.method === "GET" && !op) return response(res, 200, replies.detail(id));
      if (req.method === "PATCH" && !op) return response(res, 200, replies.edit(id, await body(req)));
      if (req.method === "POST" && op === "discard") {
        const b = await body(req);
        return response(res, 200, replies.discard(id, b.confirm));
      }
      if (req.method === "POST" && op === "approval") return response(res, 201, replies.approval(id, await body(req)));
      if (req.method === "POST" && op === "send") {
        const b = await body(req);
        sendGuard(profiles.active().id);
        return response(res, 200, await replies.execute(id, b));
      }
    }
    if (p === "/api/gmail/config" && req.method === "POST") return response(res, 200, gmail.configure(await body(req)));
    if (p === "/api/gmail/connect" && req.method === "POST") {
      const started = gmail.connect();
      rememberReturn(req, started.url);
      return response(res, 200, started);
    }
    if (p === "/oauth/gmail/callback" && req.method === "GET") {
      await gmail.callback(u.searchParams);
      deps.mailHolds.forget("mail:gmail");
      res.writeHead(303, { Location: returnLocation(u.searchParams, "mail"), "Referrer-Policy": "no-referrer" });
      return res.end();
    }
    if (p === "/api/gmail/sync" && req.method === "POST") {
      onlyKeys(await body(req));
      return response(res, 200, await gmail.sync());
    }
    if (p === "/api/gmail/disconnect" && req.method === "POST") {
      onlyKeys(await body(req));
      return response(res, 200, gmail.disconnect());
    }
    if (p === "/api/imap/config" && req.method === "POST") {
      if (mailState.imapBusy) fail("Attends la fin de la synchronisation IMAP.", 409);
      const b = await body(req),
        previous = secrets("imapConfig");
      if (b.remove) {
        storeSecret("imapConfig", null);
        clearProviderMails("imap");
        set("imapLastSync", null);
        set("imapError", "");
        return response(res, 200, imapStatus());
      }
      const provider = clean(b.provider, 30),
        user = clean(b.user, 250),
        same = provider === previous?.provider && user === previous?.user,
        password = clean(b.password, 500) || (same ? previous?.password : null);
      if (!Object.hasOwn(IMAP_HOSTS, provider) || !user || !password)
        fail("Fournisseur IMAP, compte et mot de passe d’application requis.");
      if (!same) {
        clearProviderMails("imap");
        set("imapLastSync", null);
        set("imapError", "");
      }
      storeSecret("imapConfig", { provider, user, password, auto: b.auto === true });
      deps.mailHolds.forget("mail:imap");
      return response(res, 200, imapStatus());
    }
    if (p === "/api/imap/sync" && req.method === "POST") return response(res, 200, await syncImap());
    if (p === "/api/outlook/config" && req.method === "POST") {
      const b = await body(req);
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(b.clientId || ""))
        fail("ID d'application Microsoft (GUID) invalide");
      const old = oauthConfig(),
        accountType = b.accountType === "common" ? "common" : "consumers";
      if (
        old.clientId !== b.clientId ||
        old.send !== Boolean(b.send) ||
        old.calendar !== Boolean(b.calendar) ||
        old.accountType !== accountType
      ) {
        if (
          mailState.syncBusy ||
          mailState.refreshInFlight ||
          mailState.calendarSyncBusy ||
          replies.busy() ||
          applications.busy() ||
          legacySending.size
        )
          fail("Attends la fin de la synchronisation.", 409);
        mailState.sessionGeneration++;
        oauth.clear();
        storeSecret("outlookToken", null);
        calendar.clear("outlook");
      }
      set("outlookConfig", {
        clientId: b.clientId,
        send: Boolean(b.send),
        auto: Boolean(b.auto),
        calendar: Boolean(b.calendar),
        accountType,
      });
      return response(res, 200, { ok: true });
    }
    if (p === "/api/outlook/connect" && req.method === "POST") {
      if (!oauthConfig().clientId) fail("Configure d'abord l'ID d'application Microsoft");
      oauth.clear();
      const state = randomBytes(32).toString("base64url"),
        verifier = randomBytes(48).toString("base64url");
      oauth.set(state, { verifier, exp: Date.now() + 10 * 60 * 1000, generation: mailState.sessionGeneration });
      const q = new URLSearchParams({
        client_id: oauthConfig().clientId,
        response_type: "code",
        redirect_uri: ORIGIN + "/oauth/callback",
        response_mode: "query",
        scope: scopes(),
        state,
        code_challenge: createHash("sha256").update(verifier).digest("base64url"),
        code_challenge_method: "S256",
        prompt: "select_account",
      });
      const url = authority() + "/authorize?" + q;
      rememberReturn(req, url);
      return response(res, 200, { url });
    }
    if (p === "/oauth/callback" && req.method === "GET") {
      const state = u.searchParams.get("state"),
        x = oauth.get(state);
      oauth.delete(state);
      if (!x || x.exp < Date.now() || x.generation !== mailState.sessionGeneration)
        fail("Session de connexion expirée", 401);
      if (u.searchParams.get("error") || !u.searchParams.get("code")) fail("Autorisation Microsoft non accordée.");
      const token = await exchange({
        client_id: oauthConfig().clientId,
        grant_type: "authorization_code",
        code: u.searchParams.get("code"),
        redirect_uri: ORIGIN + "/oauth/callback",
        code_verifier: x.verifier,
        scope: scopes(),
      });
      const { data } = await graphRequest(
        "/me?$select=id,displayName,mail,userPrincipalName",
        {},
        { token: async () => token.access_token },
      );
      if (!data.id) fail("Identité Microsoft non vérifiée.", 502);
      if (
        x.generation !== mailState.sessionGeneration ||
        mailState.syncBusy ||
        mailState.refreshInFlight ||
        mailState.calendarSyncBusy ||
        replies.busy() ||
        applications.busy() ||
        legacySending.size
      )
        fail("Session modifiée. Reconnecte Outlook.", 409);
      if (
        get("outlookAccountId")
          ? get("outlookAccountId") !== data.id
          : normalize(get("outlookAccount", "")) !== normalize(data.mail || data.userPrincipalName || data.displayName)
      )
        clearOutlookMails();
      calendar.clear("outlook");
      mailState.sessionGeneration++;
      storeSecret("outlookToken", token);
      deps.mailHolds.forget("mail:outlook");
      set("outlookAccount", data.mail || data.userPrincipalName || data.displayName);
      set("outlookAccountId", data.id);
      res.writeHead(303, { Location: returnLocation(u.searchParams, "mail"), "Referrer-Policy": "no-referrer" });
      return res.end();
    }
    if (p === "/api/outlook/disconnect" && req.method === "POST") {
      onlyKeys(await body(req));
      if (
        mailState.syncBusy ||
        mailState.refreshInFlight ||
        mailState.calendarSyncBusy ||
        replies.busy() ||
        applications.busy() ||
        legacySending.size
      )
        fail("Attends la fin de la synchronisation.", 409);
      mailState.sessionGeneration++;
      oauth.clear();
      storeSecret("outlookToken", null);
      set("outlookAccount", null);
      set("outlookAccountId", null);
      clearOutlookMails();
      return response(res, 200, { ok: true });
    }
    if (p === "/api/outlook/test" && req.method === "POST") {
      const { data } = await graph("/me?$select=id,displayName,mail,userPrincipalName");
      return response(res, 200, { ok: true, account: data.mail || data.userPrincipalName || data.displayName });
    }
    if (p === "/api/outlook/sync" && req.method === "POST") {
      onlyKeys(await body(req));
      return response(res, 200, await syncMail());
    }
    if (p === "/api/mail" && req.method === "GET") {
      if (profiles.active().id !== "principal") return response(res, 200, { messages: [], lastSync: null });
      const jobs = allJobs();
      const messages = db
        .prepare("SELECT payload FROM mails")
        .all()
        .map((x) => JSON.parse(x.payload))
        .map(secureStoredMail)
        .map((m) => ({ ...m, suggestions: safeMailMatches(m, jobs) }))
        .sort((a, b) => String(b.received).localeCompare(String(a.received)));
      return response(res, 200, { messages, lastSync: get("lastSync") });
    }
    if (p === "/api/mail/content" && req.method === "POST") {
      const b = await body(req),
        m = mailById(b.mailId);
      if (!m) fail("Message introuvable", 404);
      const blocked = (security) =>
        response(res, 200, {
          text: "Message en quarantaine : consulte son original dans ta messagerie de confiance.",
          links: [],
          security,
        });
      if (m.security.state === "quarantine") return blocked(m.security);
      if (m.manual || m.provider === "imap") {
        const v = agentMailView(m);
        return response(res, 200, {
          text: v.preview || "Contenu non vérifié : consulte la messagerie originale.",
          links: offerLinks(v.preview),
          security: v.security,
        });
      }
      let content;
      if (m.provider === "gmail") content = await gmail.content(m);
      else {
        const { data } = await graph("/me/messages/" + encodeURIComponent(m.id) + "?$select=body", {
          headers: { Prefer: 'outlook.body-content-type="html"' },
        });
        const plain = data.body?.contentType?.toLowerCase() === "text";
        content = inspectMailBody({
          text: plain ? data.body.content : "",
          html: plain ? "" : data.body?.content,
          htmlPresent: !plain,
        });
      }
      const updated = secureMail(
        { ...m, preview: content.text },
        { source: content.security.state === "plain" ? "plain" : "preview", bodySecurity: content.security },
      );
      transaction(() => {
        putMail(updated);
        mailActivity(updated, m);
      });
      if (updated.security.state === "quarantine") return blocked(updated.security);
      return response(res, 200, {
        text: content.text,
        links: offerLinks(content.linkText),
        security: updated.security,
      });
    }
    if (p === "/api/mail/import" && req.method === "POST") {
      if (profiles.active().id !== "principal") fail("Utilise un compte de messagerie associé au profil.", 403);
      const b = await body(req),
        m = {
          id: "manual-" + randomUUID(),
          subject: clean(b.subject, 300),
          sender: clean(b.sender, 250),
          address: clean(b.address, 250),
          preview: clean(b.preview, 10000),
          received: b.received || now(),
          webLink: "",
          manual: true,
        };
      if (!m.subject || !m.preview) fail("Objet et contenu requis");
      Object.assign(m, secureMail(m, { source: "manual" }));
      transaction(() => {
        putMail(m);
        mailActivity(m);
      });
      return response(res, 201, m);
    }
    if (p === "/api/mail/link" && req.method === "POST") {
      const b = await body(req),
        m = mailById(b.mailId);
      if (!m) fail("Message introuvable", 404);
      if (m.security.state === "quarantine") fail("Message en quarantaine.", 403);
      const j = requiredJob(b.jobId);
      m.linkedJob = j.id;
      db.prepare("UPDATE mails SET payload=? WHERE id=?").run(JSON.stringify(m), m.id);
      if (b.status && STATUSES.includes(b.status)) patchJob(j, { status: b.status });
      event(j.id, "mail", "Message associé : " + m.subject);
      return response(res, 200, { ok: true });
    }
    if (p === "/api/outlook/send" && req.method === "POST") {
      const b = await body(req);
      if (b.confirm !== true) fail("Confirme explicitement l’envoi");
      if (!oauthConfig().send) fail("Autorise Mail.Send dans les paramètres puis reconnecte Outlook", 403);
      const j = requiredJob(b.jobId),
        to = clean(b.to, 250),
        subject = clean(b.subject, 300),
        content = clean(b.body, 15000),
        sendId = clean(b.sendId, 100);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !content || !sendId)
        fail("Destinataire, objet et texte requis");
      const kind = b.kind === "relance" ? "relance" : "candidature";
      if (applications.busy() || legacySending.has(j.id)) fail("Un envoi est déjà en cours.", 409);
      outreachGuard?.(profiles.active().id, j);
      if (
        kind === "candidature" &&
        (applications.findJob(j.id) ||
          j.appliedAt ||
          !["À étudier", "À reprendre", "À préparer"].includes(j.status) ||
          db.prepare("SELECT id FROM sends WHERE job_id=? AND kind='candidature' LIMIT 1").get(j.id))
      )
        fail("Dossier ou candidature déjà existant : utilise le dossier ou vérifie le suivi.", 409);
      if (kind === "relance" && !j.appliedAt)
        fail("Enregistre d’abord la candidature initiale avant de relancer.", 409);
      // Après un échec ou un arrêt en plein envoi, jamais de nouvelle tentative sans vérification humaine.
      if (
        b.checkedPrevious !== true &&
        db.prepare("SELECT id FROM sends WHERE job_id=? AND kind=? AND status<>'accepté' LIMIT 1").get(j.id, kind)
      )
        fail("Tentative précédente non confirmée : vérifie les éléments envoyés avant de relancer.", 409);
      if (db.prepare("SELECT id FROM sends WHERE id=?").get(sendId))
        fail("Envoi déjà tenté : vérifie les éléments envoyés avant toute nouvelle tentative", 409);
      const message = {
        subject,
        body: { contentType: "Text", content },
        toRecipients: [{ emailAddress: { address: to } }],
      };
      if (b.attachment && b.versionId) fail("Choisis un CV enregistré ou un fichier, pas les deux.");
      let attachedVersion = null;
      if (b.versionId) {
        if (typeof b.versionId !== "string") fail("Version invalide.");
        attachedVersion = db.prepare("SELECT * FROM versions WHERE id=?").get(b.versionId);
        if (attachedVersion && attachedVersion.profile_id !== profiles.active().id)
          fail("Cette version du CV appartient à un autre profil.", 403);
        message.attachments = [versionAttachment(attachedVersion, j.id)];
      }
      if (b.attachment) {
        const a = b.attachment;
        if (typeof a.base64 !== "string" || !/^[a-zA-Z0-9+/=]+$/.test(a.base64) || a.base64.length > 4_100_000)
          fail("Pièce jointe invalide ou supérieure à 3 Mo");
        message.attachments = [
          {
            "@odata.type": "#microsoft.graph.fileAttachment",
            name: clean(a.name, 150),
            contentType: clean(a.type, 100) || "application/octet-stream",
            contentBytes: a.base64,
          },
        ];
      }
      db.prepare("INSERT INTO sends(id,status,created,job_id,kind) VALUES(?,?,?,?,?)").run(
        sendId,
        "tentative",
        now(),
        j.id,
        kind,
      );
      legacySending.add(j.id);
      try {
        await graph("/me/sendMail", { method: "POST", body: JSON.stringify({ message, saveToSentItems: true }) });
        db.prepare("UPDATE sends SET status=? WHERE id=?").run("accepté", sendId);
        activity.emit("mail.reply.sent", { actor: "connector", entityKind: "job", entityId: j.id, dedup: sendId });
        event(
          j.id,
          "mail",
          "Envoi accepté par Outlook vers " +
            to +
            (attachedVersion
              ? " — CV joint : " + attachedVersion.label + " (" + attachedVersion.profile_label + ")"
              : ""),
        );
        if (b.kind !== "relance")
          patchJob(
            j,
            {
              status: "Candidature envoyée",
              contact: to,
              ...(attachedVersion ? { cvVersion: attachedVersion.id } : {}),
            },
            "connector",
          );
        else patchJob(j, { contact: to, nextAction: datePlus(7) });
        return response(res, 200, { ok: true, cvVersion: attachedVersion?.id || null });
      } catch (e) {
        db.prepare("UPDATE sends SET status=? WHERE id=?").run("incertain/échec", sendId);
        activity.emit("mail.reply.uncertain", { actor: "connector", entityKind: "job", entityId: j.id, dedup: sendId });
        throw e;
      } finally {
        legacySending.delete(j.id);
      }
    }
  };
}
