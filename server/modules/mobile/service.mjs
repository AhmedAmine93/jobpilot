import path from "node:path";
import { DATA, DEMO, ROOT } from "../../config.mjs";
import { HARDWARE_PRESETS, hardwareInfo } from "../../../lib/hardware.mjs";
import { MOBILE_ICONS } from "../../../lib/mobile-icons.mjs";
import { agentMailView } from "../../../lib/mail-security.mjs";
import { errorFields } from "../../../lib/logger.mjs";
import { clean, fail } from "../../http/respond.mjs";
import { distributedWorkers } from "../../../lib/distributed-workers.mjs";
import { makePushDriver, pushRepository } from "../../../lib/mobile-push.mjs";
import { mobileApprovals } from "../../../lib/mobile-approvals.mjs";
import { mobileConfig, mobileListener } from "../../../lib/mobile-server.mjs";
import { mobilePairing } from "../../../lib/mobile-pairing.mjs";
import { mobileCertificate } from "./certificate.mjs";
import { mobileChannel } from "./channel.mjs";
import { phoneTeam } from "./team.mjs";
import { phoneWatcher } from "./watcher.mjs";
import { nativePushRepository } from "../../../lib/native-push.mjs";

// Compagnon mobile, workers et notifications push.
export async function createMobileService(deps) {
  const {
    accounts,
    activity,
    agents,
    allJobs,
    applications,
    db,
    get,
    inference,
    interviews,
    jobById,
    learning,
    negotiation,
    notifications,
    profiles,
    queue,
    resources,
    room,
    seal,
    secrets,
    set,
    storeSecret,
    transaction,
    unseal,
    watcher,
  } = deps;
  // The companion uses a separate, optional HTTPS listener with a strict route allowlist.
  function applyHostPreset(preset) {
    if (agents.busy() || inference.status().busy) fail("Attends la fin du traitement.", 409);
    if (preset === "custom") {
      set("hardwarePreset", "custom");
      return { ...hardwareInfo({ dataDir: DATA }), selected: "custom" };
    }
    if (!Object.hasOwn(HARDWARE_PRESETS, preset)) fail("Préréglage inconnu.");
    const cfg = HARDWARE_PRESETS[preset];
    transaction(() => {
      inference.configure({ mode: "rules", strategy: false, context: cfg.context, localLimit: cfg.localLimit });
      agents.configure({ maxDrafts: cfg.maxDrafts, cloudReview: false });
      set("hardwarePreset", preset);
    });
    return { ...hardwareInfo({ dataDir: DATA }), selected: preset };
  }
  const workers = distributedWorkers(db, {
    profiles,
    jobById,
    seal,
    unseal,
    activity,
    halted: (id) => deps.emergencyActive() || queue.paused() || queue.profilePaused(id),
  });
  const distributedTimer = setInterval(() => {
    try {
      workers.maintain();
    } catch {}
  }, 15000);
  distributedTimer.unref();
  const pairing = mobilePairing(db, {
    activity,
    profileExists: (id) => {
      try {
        return profiles.requireProfile(id).id === id;
      } catch {
        return false;
      }
    },
  });
  const approvals = mobileApprovals(db, { agents });
  // Une variable d'environnement l'emporte sur l'écran : « 0 » ferme le canal quoi qu'il arrive.
  const forced = process.env.JOBPILOT_MOBILE;
  const wanted = () => !DEMO && (forced ? forced === "1" : get("mobileChannel", false) === true);
  const pushDriver = await makePushDriver({
    enabled: wanted() && process.env.JOBPILOT_PUSH === "1",
    subject: process.env.JOBPILOT_PUSH_SUBJECT,
    getKeys: () => secrets("mobileVapid"),
    saveKeys: (v) => storeSecret("mobileVapid", v),
  });
  const mobilePush = pushRepository(db, { driver: pushDriver, seal, unseal, notifications });
  const nativePush = nativePushRepository(db, {
    seal,
    unseal,
    enabled: !DEMO && process.env.JOBPILOT_NATIVE_PUSH === "1",
  });
  function updateMobileProfile(id, b) {
    if (agents.busy()) fail("Attends la fin du cycle avant de modifier le profil.", 409);
    return transaction(() => {
      const q = profiles.updateCandidate(id, b);
      activity.emit("profile.updated", {
        actor: "candidate",
        profileId: q.id,
        entityKind: "profile",
        entityId: q.id,
        dedup: q.version,
      });
      return q;
    });
  }
  function mobileCareer(d) {
    const versions = db
      .prepare("SELECT id,job_id,label,created FROM versions WHERE profile_id=? ORDER BY created DESC LIMIT 50")
      .all(d.profileId);
    const linked = new Set(
      db
        .prepare(
          "SELECT job_id FROM versions WHERE profile_id=? UNION SELECT job_id FROM career_applications WHERE profile_id=? UNION SELECT job_id FROM agent_drafts WHERE profile_id=?",
        )
        .all(d.profileId, d.profileId, d.profileId)
        .map((x) => x.job_id),
    );
    const jobs = allJobs().filter((j) => linked.has(j.id));
    const scoped = db
      .prepare(
        "SELECT m.id,m.received,m.payload FROM mailbox_messages m JOIN mailbox_accounts a ON a.id=m.account_id WHERE a.profile_id=? ORDER BY m.received DESC LIMIT 40",
      )
      .all(d.profileId)
      .map((r) => ({ ...agentMailView(unseal(r.payload)), id: r.id, received: r.received }));
    // Les messageries historiques (table mails) appartiennent au seul profil principal.
    const legacy =
      d.profileId === "principal"
        ? db
            .prepare("SELECT payload FROM mails")
            .all()
            .map((r) => agentMailView(JSON.parse(r.payload)))
            .filter((m) => m.category && m.category !== "Autre")
        : [];
    const mails = [...legacy, ...scoped]
      .sort((a, b) => String(b.received || "").localeCompare(String(a.received || "")))
      .slice(0, 40)
      .map((m) => ({
        id: m.id,
        subject: clean(m.subject, 300),
        category: m.category || "À qualifier",
        received: m.received || "",
      }));
    const blocks = db
      .prepare("SELECT id,kind,label,due FROM workspace_deadlines WHERE profile_id=? AND done=0 ORDER BY due LIMIT 100")
      .all(d.profileId)
      .map((x) => ({ ...x, start: x.due, end: x.due }));
    return {
      counts: {
        jobs: jobs.length,
        applications: db.prepare("SELECT COUNT(*) AS n FROM career_applications WHERE profile_id=?").get(d.profileId).n,
      },
      jobs: jobs.slice(0, 100).map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        location: j.location,
        status: "Voir le dossier du profil",
        availability: j.availability || "",
        availabilityCheckedAt: j.health?.checkedAt || "",
        lastSeenAt: j.lastSeenAt || "",
        appliedAt: "",
      })),
      mails,
      versions,
      blocks,
    };
  }
  const certificate = mobileCertificate({ secrets, storeSecret, audit: deps.audit });
  const companion = mobileChannel({
    wanted,
    config() {
      certificate.renew();
      return mobileConfig({ ...process.env, JOBPILOT_MOBILE: "1" }, certificate.config());
    },
    build: (config) =>
      mobileListener({
        log: deps.log,
        audit: deps.audit,
        config,
        db,
        pairing,
        activity,
        notifications,
        profiles,
        updateProfile: updateMobileProfile,
        career: mobileCareer,
        queue,
        room,
        reporting: deps.reporting,
        incidents: deps.incidents,
        emergency: deps.emergency,
        command: deps.command,
        timeline: deps.agentTrace.list,
        team: phoneTeam(deps),
        watcher: phoneWatcher({ watcher, accounts, profiles, db, guard: deps.outreachGuard, disabled: DEMO }),
        workers,
        hardware: () => ({
          ...hardwareInfo({ dataDir: DATA }),
          selected: get("hardwarePreset", "custom"),
          pressure: resources.pressure(),
        }),
        applyHardware: applyHostPreset,
        approvals,
        applications,
        learning,
        interviews,
        negotiation,
        push: mobilePush,
        nativePush,
        assetsDir: path.join(ROOT, "mobile"),
        icons: MOBILE_ICONS,
      }),
  });
  companion.open();
  function setChannel(b) {
    if (b?.confirm !== true || typeof b.enabled !== "boolean") fail("Confirme l’ouverture ou la fermeture du canal.");
    if (DEMO) fail("Indisponible en démonstration.", 403);
    if (forced) fail("Réglé par la variable JOBPILOT_MOBILE de ce PC : retire-la pour choisir ici.", 409);
    if (b.enabled && !certificate.config() && !process.env.JOBPILOT_MOBILE_CERT)
      fail("Crée d’abord le certificat.", 409);
    set("mobileChannel", b.enabled);
    deps.audit?.act(b.enabled ? "mobile.channel.opened" : "mobile.channel.closed");
    companion.open();
  }
  /** Certificat créé ou remplacé : le canal déjà ouvert l'utilise aussitôt. */
  function certify(b) {
    const made = certificate.create(b);
    if (companion.status().enabled || wanted()) companion.open();
    return made;
  }
  const certificateTimer = setInterval(
    () => {
      try {
        if (certificate.renew() && !process.env.JOBPILOT_MOBILE_CERT) companion.renew(certificate.config());
      } catch (e) {
        deps.log?.error("mobile.certificate.failed", errorFields(e));
      }
    },
    12 * 3600 * 1000,
  );
  certificateTimer.unref();
  const pushTimer = setInterval(() => {
    // Pendant un arrêt d'urgence, les notifications attendent : elles passent par un service extérieur.
    if (companion.status().enabled && !deps.emergencyActive()) {
      mobilePush.tick().catch(() => {});
      nativePush.tick().catch(() => {});
    } else
      try {
        mobilePush.prune();
      } catch {}
  }, 5000);
  pushTimer.unref();
  const mobileAdminStatus = () => ({
    ...companion.status(),
    wanted: wanted(),
    forced: !!forced,
    certificate: process.env.JOBPILOT_MOBILE_CERT ? null : certificate.view(),
    ownFiles: !!process.env.JOBPILOT_MOBILE_CERT,
    addresses: certificate.addresses(),
    push: companion.status().enabled
      ? mobilePush.adminStatus()
      : { available: false, reason: "Canal HTTPS mobile indisponible." },
    devices: pairing.devices().map((d) => ({ ...d, pushSubscribed: mobilePush.deviceSubscribed(d.id) })),
    pending: pairing.pending(),
    profiles: profiles.all().map((p) => ({ id: p.id, label: p.label })),
  });
  return {
    applyHostPreset,
    workers,
    pairing,
    mobilePush,
    nativePush,
    companion,
    mobileAdminStatus,
    mobileTls: { ...certificate, create: certify },
    setChannel,
  };
}
