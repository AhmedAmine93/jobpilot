import { agentMailView } from "../../../lib/mail-security.mjs";
import { onlyKeys } from "../../http/validate.mjs";
import { DEMO } from "../../config.mjs";
import { alertDecision, alertQueue } from "../../../lib/pilotage.mjs";
import { boardSettings } from "../../../lib/sources.mjs";
import { careerSites } from "../../../lib/career-sites.mjs";
import { body, clean, fail, response } from "../../http/respond.mjs";
import { browserSettings } from "../../../lib/browser-search.mjs";
import { FIRM_KINDS, PROFESSIONAL_ROLES } from "./firms.mjs";
import { MANUAL_PLATFORMS } from "./publications.mjs";
import { discoveryLinks } from "../../../lib/recruiter-watch.mjs";
import { watchSettings } from "../../../lib/watch.mjs";

// Veille et guetteur.
export function createWatchRoutes(deps) {
  const {
    accounts,
    activity,
    availabilityMonitor,
    browserWatch,
    browsers,
    db,
    firms,
    franceTravail,
    get,
    outreachGuard,
    profiles,
    providerPauses,
    publicWatch,
    publications,
    runWatch,
    secrets,
    set,
    storeSecret,
    transaction,
    watchConfigured,
    watchState,
    watcher,
    watches,
  } = deps;
  return async function watchRoutes({ p, req, res }) {
    if (p === "/api/watch/alerts" && req.method === "POST") {
      const b = await body(req),
        decisions = get("alertDecisions", {}),
        mails =
          profiles.active().id === "principal"
            ? db
                .prepare("SELECT payload FROM mails")
                .all()
                .map((r) => JSON.parse(r.payload))
            : [],
        rows = alertQueue(mails, decisions);
      set("alertDecisions", alertDecision(rows, decisions, b));
      return response(res, 200, { ok: true });
    }
    if (p === "/api/watcher/replies" && req.method === "GET") {
      const id = profiles.active().id;
      const messages = accounts
        .list(id)
        .flatMap((a) => accounts.messages(id, a.id, null))
        .map((m) => ({ ...agentMailView(m), address: m.address }));
      return response(res, 200, { replies: watcher.replies(id, messages) });
    }
    if (p === "/api/watcher" && req.method === "GET") {
      const q = watcher.list(profiles.active().id);
      return response(res, 200, {
        ...q,
        links: q.settings.keywords ? discoveryLinks(q.settings.keywords, q.settings.location) : [],
        accounts: accounts.list(profiles.active().id),
        sources: publications.list(profiles.active().id),
        platforms: publications.platforms,
        manualPlatforms: MANUAL_PLATFORMS,
        firms: firms.list(profiles.active().id),
        companies: deps.companies(profiles.active().id),
        firmKinds: FIRM_KINDS,
        roles: PROFESSIONAL_ROLES,
        versions: db
          .prepare("SELECT id,label FROM versions WHERE profile_id=? ORDER BY created DESC LIMIT 50")
          .all(profiles.active().id),
      });
    }
    if (p.startsWith("/api/watcher/") && req.method === "POST") {
      const id = profiles.active().id,
        b = await body(req),
        [op, ref] = p.slice("/api/watcher/".length).split("/");
      if (b.profileId !== id) fail("Profil actif modifié : actualise le guetteur.", 409);
      delete b.profileId;
      if (op === "config") return response(res, 200, watcher.config(id, b));
      if (op === "feed") return response(res, 201, watcher.addFeed(id, b));
      if (op === "reopen-feed") return response(res, 200, watcher.reopenFeed(id, ref, b));
      if (op === "reopen-source") return response(res, 200, publications.reopen(id, ref, b));
      if (op === "delete-feed") return response(res, 200, watcher.delFeed(id, ref, b));
      if (op === "capture") return response(res, 201, watcher.capture(id, b));
      if (op === "promote") return response(res, 200, watcher.promote(id, ref, b));
      if (op === "delete-publication") return response(res, 200, watcher.erasePublication(id, ref, b));
      if (op === "source") return response(res, 201, publications.add(id, b));
      if (op === "delete-source") return response(res, 200, publications.remove(id, ref, b));
      if (op === "firms") return response(res, 200, await firms.search(b));
      if (op === "follow-firm") return response(res, 200, firms.follow(id, ref));
      if (op === "oppose-firm") return response(res, 200, firms.oppose(id, ref, b));
      if (op === "forget-firm") return response(res, 200, firms.forget(id, ref, b));
      if (op === "contact") return response(res, 201, watcher.addContact(id, b));
      if (op === "edit-contact") return response(res, 200, watcher.editContact(id, ref, b));
      if (op === "delete-contact") return response(res, 200, watcher.eraseContact(id, ref, b));
      if (op === "block") return response(res, 200, watcher.block(id, ref, b));
      if (op === "reverify") return response(res, 200, watcher.reverify(id, ref, b));
      if (op === "draft") return response(res, 200, watcher.draft(id, ref));
      if (["prepare", "execute"].includes(op)) outreachGuard(id);
      if (op === "prepare") return response(res, 201, watcher.prepareEmail(id, ref, b));
      if (op === "execute") return response(res, 200, await watcher.executeEmail(id, ref, b));
      if (op === "record") return response(res, 201, watcher.record(id, ref, b));
      if (op === "outcome") return response(res, 200, watcher.outcome(id, ref, b));
    }
    if (p === "/api/watch/browser" && req.method === "POST") {
      if (watchState.watchBusy || watchState.healthBusy)
        fail("Attends la fin de la recherche ou de la vérification.", 409);
      const b = browserSettings(await body(req));
      set("browserWatch", b);
      if (!watchConfigured()) watches.disableAll();
      return response(res, 200, publicWatch());
    }
    if (p === "/api/watch/sites" && req.method === "POST") {
      if (watchState.watchBusy || watchState.healthBusy)
        fail("Attends la fin de la recherche ou de la vérification.", 409);
      set("hunterSites", careerSites(await body(req)));
      if (!watchConfigured()) watches.disableAll();
      return response(res, 200, publicWatch());
    }
    if (p === "/api/browser" && req.method === "GET")
      return response(res, 200, await browsers.overview(profiles.active().id));
    if (p === "/api/browser" && req.method === "PATCH") {
      browsers.configure(await body(req));
      return response(res, 200, await browsers.overview(profiles.active().id));
    }
    if (p.startsWith("/api/browser/sessions/") && req.method === "POST") {
      const [id, op] = p.slice("/api/browser/sessions/".length).split("/");
      onlyKeys(await body(req));
      if (["pause", "resume", "close"].includes(op))
        return response(res, 200, await deps.steerBrowser(profiles.active().id, id, op));
    }
    if (p === "/api/watch/reopen" && req.method === "POST")
      return response(res, 200, deps.reopenSource(onlyKeys(await body(req), "source", "confirm")));
    if (p === "/api/watch/boards" && req.method === "POST") {
      if (watchState.watchBusy || watchState.healthBusy)
        fail("Attends la fin de la recherche ou de la vérification.", 409);
      const b = onlyKeys(await body(req), "boards"),
        boards = boardSettings(b.boards);
      set("boards", boards);
      if (!watchConfigured()) watches.disableAll();
      return response(res, 200, publicWatch());
    }
    if (p === "/api/watch/france-travail" && req.method === "POST") {
      if (watchState.watchBusy || watchState.healthBusy)
        fail("Attends la fin de la recherche ou de la vérification.", 409);
      const b = await body(req);
      if (b.remove === true) {
        storeSecret("franceTravailCredentials", null);
        franceTravail.clear();
        if (!watchConfigured()) watches.disableAll();
        providerPauses.forget("francetravail");
        return response(res, 200, publicWatch());
      }
      const clientId = clean(b.clientId, 250),
        clientSecret = clean(b.clientSecret, 500);
      if (b.authorized !== true || !clientId || !clientSecret)
        fail("Identifiants et autorisation d’accès France Travail requis.");
      storeSecret("franceTravailCredentials", { clientId, clientSecret });
      franceTravail.clear();
      providerPauses.forget("francetravail");
      return response(res, 200, publicWatch());
    }
    if (p === "/api/watch/config" && req.method === "POST") {
      if (watchState.watchBusy || watchState.healthBusy)
        fail("Attends la fin de la recherche ou de la vérification.", 409);
      const b = await body(req);
      if (DEMO && (b.appId || b.appKey)) fail("Identifiants interdits en démonstration.", 403);
      if (b.remove) {
        storeSecret("watchCredentials", null);
        if (!watchConfigured()) watches.disableAll();
        providerPauses.forget("adzuna");
        return response(res, 200, publicWatch());
      }
      const previous = secrets("watchCredentials"),
        appId = clean(b.appId, 150) || previous?.appId,
        appKey = clean(b.appKey, 250) || previous?.appKey,
        q = watchSettings({ ...(b.create === true ? {} : watches.requirePreset(b.id)), ...b });
      if ((b.appId || b.appKey) && (!appId || !appKey)) fail("App ID et App Key requis.");
      if (q.auto && (!q.keywords || (!watchConfigured() && !(browserWatch().includeApis && appId && appKey))))
        fail("La veille planifiée nécessite une source et des mots-clés.");
      watches.save(b);
      if (b.appId || b.appKey) {
        storeSecret("watchCredentials", { appId, appKey });
        if (appId !== previous?.appId || appKey !== previous?.appKey) providerPauses.forget("adzuna");
      }
      return response(res, 200, publicWatch());
    }
    if (p === "/api/watch/select" && req.method === "POST") {
      const b = await body(req);
      watches.select(b.id);
      return response(res, 200, publicWatch());
    }
    if (p === "/api/watch/delete" && req.method === "POST") {
      if (watchState.watchBusy || watchState.healthBusy)
        fail("Attends la fin de la recherche ou de la vérification.", 409);
      const b = await body(req);
      watches.remove(b.id);
      return response(res, 200, publicWatch());
    }
    if (p === "/api/watch/availability" && req.method === "POST") {
      const b = await body(req);
      const config = transaction(() => {
        const v = availabilityMonitor.configure(b);
        activity.emit("offer.availability.schedule.saved", { actor: "candidate", entityKind: "search" });
        return v;
      });
      return response(res, 200, config);
    }
    if (p === "/api/watch/search" && req.method === "POST") {
      const b = await body(req);
      return response(res, 200, await runWatch(b, b.import === true));
    }
  };
}
