// Test uniquement : remplace tout appel externe du serveur par des portails fictifs et note chaque demande.
// Aucun octet ne sort du PC : une adresse inconnue est refusée et signalée.
import fs from "node:fs";

const today = new Date().toISOString();
const offer = (id, change = {}) => ({
  id,
  intitule: "Administrateur SQL",
  entreprise: { nom: "Exemple Fictif Un" },
  lieuTravail: { libelle: "75 - Paris", codePostal: "75010" },
  dateCreation: today,
  description: "Oracle SQL, supervision, 3 ans d'expérience. Poste entièrement fictif.",
  typeContrat: "CDI",
  typeContratLibelle: "Contrat à durée indéterminée",
  experienceLibelle: "3 An(s)",
  salaire: { libelle: "Annuel de 42000 Euros à 48000 Euros sur 12 mois" },
  ...change,
});
const LEVER = "https://jobs.lever.co/exemple-fictif/0a1b2c3d-0000-4000-8000-000000000001";
export const FRANCE_TRAVAIL = [
  offer("FT001", { origineOffre: { urlOrigine: LEVER } }),
  offer("FT002", { intitule: "Technicien SQL", salaire: { libelle: "Annuel de 24000 Euros" } }),
  offer("FT003", { intitule: "Architecte SQL", experienceLibelle: "10 An(s)" }),
  offer("FT004", { intitule: "DBA SQL Lyon", lieuTravail: { libelle: "69 - Lyon", codePostal: "69001" } }),
];
const posting = {
  id: "0a1b2c3d-0000-4000-8000-000000000001",
  text: "Administrateur SQL",
  hostedUrl: LEVER,
  createdAt: Date.now(),
  categories: { location: "Paris, Ile de France", commitment: "CDI" },
  descriptionPlain: "Oracle SQL, supervision, 3 ans d'expérience.",
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

const seen = process.env.JOBPILOT_TEST_PORTALS;
if (seen) {
  // Présent : l'annonce a été retirée par l'entreprise.
  const withdrawn = () => fs.existsSync(seen + ".retiree");
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input?.url ?? input),
      method = options.method ?? "GET";
    fs.appendFileSync(seen, method + " " + url.origin + url.pathname + "\n");
    // Un portail lent laisse le temps à une autre demande de passer.
    await new Promise((resolve) => setTimeout(resolve, Number(process.env.JOBPILOT_TEST_PORTAL_DELAY || 0)));
    if (url.pathname === "/connexion/oauth2/access_token")
      return json({ access_token: "jeton-fictif", expires_in: 900 });
    if (url.hostname === "api.francetravail.io") {
      // Le vrai service filtre la région ; sans ce critère, l'offre de Lyon remonterait.
      if (url.pathname.endsWith("/search"))
        return json({
          resultats: FRANCE_TRAVAIL.filter((o) => url.searchParams.get("region") !== "11" || o.id !== "FT004"),
        });
      return withdrawn() ? new Response(null, { status: 404 }) : json(FRANCE_TRAVAIL[0]);
    }
    if (url.pathname === "/v0/postings/exemple-fictif") return json([posting]);
    if (url.pathname.startsWith("/v0/postings/exemple-fictif/")) return withdrawn() ? json({}, 404) : json(posting);
    if (url.hostname === "boards-api.greenhouse.io")
      return new Response("<title>Vérification</title><p>Résous ce CAPTCHA pour continuer.</p>", { status: 403 });
    fs.appendFileSync(seen, "INCONNU " + url.href + "\n");
    throw Error("Adresse hors des portails fictifs.");
  };
}
