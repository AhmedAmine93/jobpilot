// Écran Guetteur du compagnon : pistes, contacts, prises de contact. Rien n'est gardé sur le téléphone.
const OUTREACH = {
  pending: "Préparée",
  sending: "En cours",
  accepted: "Acceptée par la messagerie",
  uncertain: "Envoi incertain : vérifie sur le PC",
  declared: "Déclarée",
  cancelled: "Annulée",
};
const OUTCOME = { replied: "Réponse reçue", declined: "Refus", no_response: "Pas de réponse" };

export function watcherScreen({ api, ui, reload, show }) {
  const { el, card, txt, pill, actions, heading, row, button, field, date, message } = ui;
  const post = (op, id, body) => api("watcher/" + op + "/" + encodeURIComponent(id), "POST", body);

  async function write(contact) {
    const d = await api("watcher/draft/" + encodeURIComponent(contact.id));
    if (d.channel !== "email") throw Error("Ce contact n’a pas d’adresse : écris-lui depuis le PC.");
    if (!d.accounts.length) throw Error("Aucune messagerie autorisée à envoyer sur le PC.");
    const from = el(
        "select",
        {},
        d.accounts.map((a) => el("option", { value: a.id }, a.label)),
      ),
      cv = el(
        "select",
        {},
        el("option", { value: "" }, "Sans CV"),
        d.versions.map((v) => el("option", { value: v.id }, v.label)),
      ),
      subject = el("input", { maxlength: 150 }),
      body = el("textarea", { maxlength: 12000, rows: 14 });
    from.value = d.accounts[0].id;
    subject.value = d.subject;
    body.value = d.body;
    const next = async () =>
      confirmSend(
        contact,
        await post("prepare", contact.id, {
          accountId: from.value,
          subject: subject.value,
          body: body.value,
          versionId: cv.value || null,
          profileVersion: d.profileVersion,
          confirm: true,
        }),
      );
    show(
      heading("Écrire à " + contact.company, "Adresse : " + d.destination),
      card(field("Envoyer depuis", from), field("Objet", subject), field("Message", body), field("CV joint", cv)),
      card(
        txt("Rien ne part à cette étape. Tu reliras le message exact juste après.", "muted"),
        actions(button("Relire avant envoi", next, "primary"), button("Retour", reload)),
      ),
    );
  }
  function confirmSend(contact, prepared) {
    const p = prepared.preview;
    show(
      heading("Relis avant d’envoyer", contact.company),
      card(
        txt("De : " + p.from),
        txt("À : " + p.to),
        txt("Objet : " + p.subject),
        el("pre", { class: "cv-review" }, p.body),
        txt(p.withCv ? "Avec ton CV en pièce jointe." : "Sans pièce jointe.", "muted"),
        txt("Accord valable jusqu’au " + date(prepared.expiresAt), "muted"),
        actions(
          button(
            "Envoyer ce message",
            async () => {
              if (!confirm("Envoyer ce message à " + p.to + " ?")) return;
              const r = await post("execute", prepared.id, { digest: prepared.digest, confirm: true });
              message(OUTREACH[r.state] || r.state);
              await reload();
            },
            "primary",
          ),
          button("Ne pas envoyer", reload),
        ),
      ),
    );
  }
  return function page(d) {
    const publications = d.publications.map((p) =>
      el(
        "details",
        {},
        el(
          "summary",
          {},
          (p.company || "Entreprise non précisée") + (p.state === "lead" ? " · Recrute" : " · À vérifier"),
        ),
        txt(p.text),
        txt(p.url, "muted"),
        actions(
          button("Écarter", async () => {
            if (!confirm("Supprimer cette publication ?")) return;
            await post("dismiss", p.id, { confirm: true });
            await reload();
          }),
        ),
      ),
    );
    const contacts = d.contacts.map((c) =>
      row(
        c.company,
        c.role,
        c.blocked
          ? pill("Ne plus contacter")
          : actions(
              c.channel === "email" && d.canSend ? button("Écrire", () => write(c), "primary") : null,
              button("Ne plus contacter", async () => {
                if (!confirm("Ne plus jamais contacter ce canal ?")) return;
                await post("block", c.id, { confirm: true });
                await reload();
              }),
            ),
      ),
    );
    const outreach = d.outreach.map((o) =>
      row(
        o.company,
        (OUTREACH[o.state] || o.state) + " · " + date(o.updated),
        o.outcome
          ? pill(OUTCOME[o.outcome])
          : ["accepted", "declared"].includes(o.state)
            ? actions(
                Object.entries(OUTCOME).map(([outcome, label]) =>
                  button(label, async () => {
                    if (!confirm("Enregistrer : " + label + " ?")) return;
                    await post("outcome", o.id, { outcome, confirm: true });
                    await reload();
                  }),
                ),
              )
            : null,
      ),
    );
    show(
      heading("Guetteur", "Pistes publiques et contacts professionnels. L’ajout d’une offre se fait sur le PC."),
      card(
        el("h2", {}, "Pistes à trier"),
        publications.length ? publications : txt("Aucune piste en attente.", "muted"),
      ),
      card(el("h2", {}, "Contacts"), contacts.length ? contacts : txt("Aucun contact enregistré.", "muted")),
      card(el("h2", {}, "Prises de contact"), outreach.length ? outreach : txt("Aucune prise de contact.", "muted")),
      button("Actualiser", reload),
    );
  };
}
