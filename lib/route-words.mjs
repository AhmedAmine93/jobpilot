// Seuls mots autorisés dans une route journalisée. Tout autre segment devient ":id".
// Ajouter ici le nom d’une nouvelle route ; tests/logger.test.mjs vérifie la couverture.
export const ROUTE_WORDS = new Set(
  `accounts activate activity agents ai alerts analysis answer api applications approval approvals approve ask
   authorize auto availability backup benchmark block blocks boards bootstrap browser calendar callback cancel
   candidate capture career certifications chat check claim close complete config confirm connect consent
   contact content convene criteria cv deadline declare delete delete-feed delete-publication devices
   diagnostics discard disconnect document-confirm document-preview docx dossier-zip download draft drafts
   enroll events evidence execute export extract feed files followup france-travail generate gmail goals
   hardware health history imap import import-preview incidents inference intents interviews invite jobs
   learning link logout mail mail-link mail-thread message messages mobile models native-push negotiation note
   notifications oauth offers onboarding open ops original outcome outlook pair pause pdf pilotage plan
   predictive preferences prepare preset preview privacy profile profiles progress promote push queue read
   record regenerate reopen replies request reset resources retention retry reverify review-link revoke room
   run runtime search select send session spontaneous status subscribe sync tags tasks test v1 versions watch
   watcher worker workers workshop`.split(/\s+/),
);
