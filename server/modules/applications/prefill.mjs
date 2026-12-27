import { randomUUID } from "node:crypto";
import { fail } from "../../http/respond.mjs";
import { outgoing } from "../../../lib/agent-runtime.mjs";
import { fillForm, mapFields, planDigest, PORTALS, portalOf, readForm, sameSite } from "../../../lib/form-prefill.mjs";

const MINUTES = 60000,
  PLAN_LIFE = 10 * MINUTES,
  SESSION_LIFE = 30 * MINUTES;

/** Liens de profil écrits dans le CV, avec ou sans « https:// ». */
function profileLinks(text) {
  return text
    .split(/[\s|,;()]+/)
    .map((word) => (/^https?:\/\//i.test(word) ? word : "https://" + word))
    .filter((link) => {
      const host = URL.canParse(link) && new URL(link).hostname.replace(/^www\./, "");
      return (host === "linkedin.com" || host === "github.com") && new URL(link).pathname.length > 1;
    });
}
/**
 * Trois accords distincts : l'aperçu, le remplissage dans une fenêtre visible, puis le déblocage du réseau.
 * L'envoi reste un clic du candidat dans cette fenêtre. JobPilot n'a aucun chemin pour le faire à sa place.
 */
export function applicationPrefill({ applications, profiles, guard, audit = null, launch, clock = Date.now }) {
  const plans = new Map();
  let session = null;
  const person = (dossier) => {
    const p = profiles.requireProfile(dossier.profileId),
      text = p.cv || "";
    return {
      name: p.name,
      city: p.location,
      email: /[^\s@<>;,]+@[^\s@<>;,]+\.[a-z]{2,}/i.exec(text)?.[0] || "",
      phone: /(?:\+33|0)\s?[1-9](?:[\s.-]?\d{2}){4}/.exec(text)?.[0] || "",
      links: profileLinks(text),
    };
  };
  function ready(id) {
    const dossier = applications.detail(id);
    if (dossier.state !== "approved" || dossier.stale) fail("Valide d’abord la version actuelle du dossier.", 409);
    guard.assertExternal({ dossier, snapshot: dossier.snapshot });
    return dossier;
  }
  /** L'arrêt d'urgence recoupe le réseau de la fenêtre, sans effacer ce que le candidat y a écrit. */
  function arm(state) {
    state.pass?.done();
    state.pass = outgoing("Portail");
    state.pass.signal.addEventListener("abort", () => (state.locked = true), { once: true });
  }
  /** Ouvre une page du portail. Tant que « locked » est vrai, seules les lectures du portail passent. */
  async function open(portal, { visible }) {
    const state = { locked: true, blocked: 0 };
    arm(state);
    let browser;
    try {
      browser = await launch({ headless: !visible });
    } catch (error) {
      state.pass.done();
      fail(
        error.status === 503
          ? error.message
          : "Fenêtre du navigateur impossible à ouvrir ici : il faut Chromium et un écran.",
        503,
      );
    }
    state.browser = browser;
    browser.on?.("disconnected", () => state.pass.done());
    try {
      const context = await browser.newContext({ acceptDownloads: false, serviceWorkers: "block", locale: "fr-FR" });
      await context.routeWebSocket("**/*", (ws) => (state.locked ? ws.close() : ws.connectToServer()));
      await context.route("**/*", (route) => {
        const request = route.request();
        const allowed = !state.locked || (request.method() === "GET" && sameSite(portal, request.url()));
        if (!allowed) state.blocked++;
        return allowed ? route.continue() : route.abort();
      });
      state.page = await context.newPage();
      const response = await state.page.goto(portal.url, { waitUntil: "domcontentloaded", timeout: 30000 });
      if (!response?.ok() || !sameSite(portal, state.page.url())) fail("Le portail n’a pas donné ce formulaire.", 502);
      await state.page.waitForSelector('input[type="file"],input[type="email"]', { timeout: 8000 }).catch(() => {});
      state.form = await state.page.evaluate(readForm);
      if (state.form.forms !== 1) fail("Formulaire non reconnu : remplis-le toi-même depuis l’annonce.", 422);
      return state;
    } catch (error) {
      await browser.close().catch(() => {});
      if (error.status) throw error;
      fail("Le portail n’a pas répondu.", 502);
    }
  }
  const planOf = (dossier, portal, form) => {
    const plan = {
      url: portal.url,
      portal: portal.name,
      dossierId: dossier.id,
      revision: dossier.revision,
      dossierDigest: dossier.digest,
      captcha: form.captcha,
      fields: mapFields(form.fields, { person: person(dossier), dossier: dossier.snapshot }),
    };
    return { ...plan, digest: planDigest(plan) };
  };
  async function preview(id, b) {
    const portal = portalOf(b.url);
    if (!portal)
      fail("Portails pris en charge : " + PORTALS.map((p) => p.name).join(" et ") + " (lien HTTPS de l’offre).");
    if (b.authorized !== true) fail("Confirme que tu as le droit de candidater sur ce portail.", 403);
    const dossier = ready(id),
      state = await open(portal, { visible: false });
    await state.browser.close().catch(() => {});
    const plan = planOf(dossier, portal, state.form);
    plans.clear();
    plans.set(plan.digest, { ...plan, expires: clock() + PLAN_LIFE });
    return { ...plan, expiresAt: new Date(clock() + PLAN_LIFE).toISOString() };
  }
  async function fill(id, b) {
    const plan = plans.get(b.digest);
    if (b.confirm !== true || !plan || plan.dossierId !== id || plan.expires <= clock())
      fail("Aperçu absent ou périmé : relis le formulaire.", 409);
    plans.delete(b.digest);
    const dossier = ready(id);
    await close();
    const portal = portalOf(plan.url),
      state = await open(portal, { visible: true });
    if (planOf(dossier, portal, state.form).digest !== plan.digest) {
      await state.browser.close().catch(() => {});
      fail("Le formulaire ou le dossier a changé depuis l’aperçu. Rien n’a été rempli.", 409);
    }
    const refused = await fillForm(state.page, plan.fields, applications.pdf(id));
    session = { id: randomUUID(), dossierId: id, plan, state, refused, until: clock() + SESSION_LIFE };
    const own = session;
    session.timer = setTimeout(() => void (session === own && close()), SESSION_LIFE);
    session.timer.unref?.();
    state.browser.on?.("disconnected", () => {
      if (session === own) session = null;
    });
    audit?.act("application.prefill.filled", {
      profileId: dossier.profileId,
      target: id,
      targetVersion: plan.revision,
    });
    return status(id);
  }
  /** Dernier accord : la fenêtre retrouve le réseau. Le dossier et l'arrêt d'urgence sont revérifiés à cet instant. */
  function release(id, b) {
    if (!session || session.dossierId !== id) fail("Aucune fenêtre ouverte pour ce dossier.", 409);
    if (b.confirm !== true) fail("Confirme que tu as relu le formulaire rempli.");
    const dossier = ready(id);
    if (dossier.digest !== session.plan.dossierDigest) fail("Le dossier a changé : recommence l’aperçu.", 409);
    arm(session.state);
    session.state.locked = false;
    audit?.act("application.prefill.released", {
      profileId: dossier.profileId,
      target: id,
      targetVersion: dossier.revision,
    });
    return status(id);
  }
  function status(id) {
    if (!session || session.dossierId !== id) return { open: false };
    const { plan, refused, state, until } = session;
    return {
      open: true,
      released: !state.locked,
      refused,
      portal: plan.portal,
      url: plan.url,
      captcha: plan.captcha,
      toComplete: plan.fields.filter((f) => f.required && !f.value).map((f) => f.label),
      blockedRequests: state.blocked,
      until: new Date(until).toISOString(),
    };
  }
  async function close() {
    const last = session;
    session = null;
    if (!last) return { open: false };
    clearTimeout(last.timer);
    await last.state.browser.close().catch(() => {});
    return { open: false };
  }
  return { preview, fill, release, status, close };
}
