// Agent Anti-arnaque (JP-261) : signaux explicables dans une annonce ou un message.
// Aucun réseau, aucune enquête, aucune accusation : chaque signal cite l'extrait qui l'a déclenché.
import { isIP } from "node:net";
import { inspectMailText } from "./mail-security.mjs";

const fold = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'")
    .toLowerCase();
const PERSONAL_MAIL = new Set(
  "gmail.com outlook.com outlook.fr hotmail.com hotmail.fr live.fr yahoo.com yahoo.fr icloud.com proton.me protonmail.com orange.fr free.fr laposte.net gmx.com mail.ru".split(
    " ",
  ),
);
// Une phrase qui nie la demande (« aucun paiement demandé ») ne déclenche rien.
const NEGATION = /\b(?:aucun\w*|jamais|pas|sans|ne|ni|never|no|not|without)\b/;
const RULES = [
  {
    id: "payment",
    weight: 60,
    label: "Demande de paiement ou d'avance d'argent",
    pattern:
      /(?:frais (?:de dossier|d'inscription|de formation|administratifs)|avance(?:r)? (?:les frais|de fonds)|(?:payer|verser|regler|virement de|envoyer) [^.\n]{0,40}(?:\d+\s*(?:€|euros?)|argent|caution)|(?:western union|moneygram|paysafecard|transcash|pcs mastercard|carte(?:s)? (?:cadeau|prepayee)|crypto ?monnaie|bitcoin|usdt))/,
  },
  {
    id: "money-transfer",
    weight: 60,
    label: "Transit d'argent ou de colis par le candidat",
    pattern:
      /(?:recevoir (?:des |les )?(?:virements?|fonds|colis)[^.\n]{0,60}(?:reexpedi|transfer|renvoy)|(?:utiliser|mettre a disposition) (?:votre|ton) compte bancaire|reexpedition de colis a domicile)/,
  },
  {
    id: "early-documents",
    weight: 40,
    label: "Document sensible demandé avant tout échange",
    pattern:
      /(?:(?:envoy|transmet|fourni|joindre|joignez|communiqu|send)\w*[^.\n]{0,60}(?:carte d'identite|passeport|passport|titre de sejour|rib\b|iban|releve d'identite bancaire|numero de securite sociale|carte vitale|carte bancaire|avis d'imposition|mot de passe|code (?:sms|de verification)))/,
  },
  {
    id: "off-platform",
    weight: 20,
    label: "Échange uniquement par messagerie instantanée",
    pattern:
      /(?:(?:uniquement|exclusivement|seulement|contactez[- ]?(?:nous|moi)|only)[^.\n]{0,40}(?:whatsapp|telegram|signal|snapchat)|(?:whatsapp|telegram)[^.\n]{0,30}(?:uniquement|exclusivement|only))/,
  },
  {
    id: "urgency",
    weight: 15,
    label: "Pression ou urgence inhabituelle",
    pattern:
      /(?:repond(?:ez|re) (?:immediatement|dans l'heure|sous (?:1|2|24) ?h)|dernieres? places?|embauche immediate sans entretien|sans entretien|places? limitees?|act now)/,
  },
  {
    id: "easy-money",
    weight: 25,
    label: "Gain présenté comme facile ou garanti",
    pattern:
      /(?:(?:gagn\w+|revenus?|salaire)[^.\n]{0,40}(?:facile|garanti|sans effort|illimite)|\d{3,}\s*(?:€|euros?) (?:par jour|\/ ?jour) [^.\n]{0,30}(?:sans experience|a domicile))/,
  },
];
const host = (value) => {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "";
  }
};
const companyWords = (company) =>
  fold(company)
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w.length >= 4 && !["groupe", "group", "france", "services", "conseil", "consulting"].includes(w));

export function assessOffer(offer = {}) {
  const signals = [];
  const add = (id, label, weight, source, excerpt) => {
    if (!signals.some((s) => s.id === id))
      signals.push({ id, label, weight, source, excerpt: String(excerpt).trim().slice(0, 160) });
  };
  for (const source of ["title", "description", "hint", "salary"]) {
    for (const sentence of fold(offer[source]).split(/(?<=[.!?\n;])\s*/)) {
      for (const rule of RULES) {
        const match = rule.pattern.exec(sentence);
        if (
          match &&
          !NEGATION.test(sentence.slice(Math.max(0, match.index - 45), match.index)) &&
          !/^(?:aucun|sans frais)/.test(match[0])
        )
          add(rule.id, rule.label, rule.weight, source, sentence);
      }
    }
  }
  const contact = fold(offer.contact).match(/^[^\s@]+@([^\s@]+)$/)?.[1] || "";
  const words = companyWords(offer.company);
  if (contact && PERSONAL_MAIL.has(contact))
    add("personal-mail", "Contact sur une messagerie personnelle", 25, "contact", contact);
  else if (contact && words.length && !words.some((w) => contact.replace(/[^a-z0-9]/g, "").includes(w)))
    add("domain-mismatch", "Domaine du contact sans lien visible avec l'entreprise", 15, "contact", contact);
  const site = host(offer.url);
  if (site && (site.startsWith("xn--") || site.includes(".xn--")))
    add("lookalike-domain", "Adresse à caractères trompeurs possibles", 40, "url", site);
  if (site && isIP(site.replace(/^\[|\]$/g, "")))
    add("ip-address", "Annonce servie depuis une adresse IP", 40, "url", site);
  if (/^http:\/\//i.test(offer.url || "")) add("no-tls", "Annonce sans connexion chiffrée", 10, "url", site);
  // Le texte hostile n'est pas recopié : seul son type est restitué.
  const inspected = inspectMailText([offer.title, offer.description].filter(Boolean).join("\n"));
  if (inspected.flags.includes("instruction-pattern"))
    add("embedded-instruction", "Consigne destinée à un assistant automatique", 40, "description", "extrait masqué");
  const score = Math.min(
    100,
    signals.reduce((sum, s) => sum + s.weight, 0),
  );
  const missing = ["description", "company", "url"].filter((key) => !String(offer[key] || "").trim());
  return {
    level: score >= 40 ? "high" : score >= 15 ? "review" : "none",
    score,
    signals: signals.sort((a, b) => b.weight - a.weight),
    missing,
    notice:
      "Score indicatif fondé sur le texte enregistré. Il ne prouve ni une fraude ni l'absence de fraude : vérifie l'entreprise par un canal indépendant.",
  };
}
