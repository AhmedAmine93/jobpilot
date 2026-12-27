// À importer en premier. Une erreur fatale arrête le processus sans recopier son message ni sa pile :
// Docker et PM2 collectent stderr. Sur un terminal interactif, le détail reste affiché.
// Une cause connue porte un conseil (`advice`) écrit par nous, sans chemin ni donnée : lui seul est montré.
import { createLogger, errorFields } from "./logger.mjs";

const log = createLogger();
// Une version plus ancienne démarrerait à moitié, sans pouvoir chiffrer la base.
if (Number(process.versions.node.split(".")[0]) < 24) {
  console.error("JobPilot demande Node.js 24 ou plus récent. Version utilisée ici : " + process.versions.node + ".");
  process.exit(1);
}
const portTaken = (port) =>
  "Le port " +
  port +
  " est déjà utilisé. JobPilot tourne sans doute déjà : ouvre http://localhost:" +
  port +
  "/app/. Sinon, donne un autre numéro dans la variable PORT.";
function crash(error) {
  log.error("process.crash", { ...errorFields(error), code: error?.code });
  const advice = error?.code === "EADDRINUSE" ? portTaken(error.port) : error?.advice;
  if (advice) console.error("\n" + advice);
  else if (process.stderr.isTTY) console.error(error);
  process.exit(1);
}
process.on("uncaughtException", crash);
// Un superviseur peut intercepter les promesses rejetées et laisser tourner un processus vide : on sort quand même.
process.on("unhandledRejection", crash);
