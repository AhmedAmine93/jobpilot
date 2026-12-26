// À importer en premier. Une erreur fatale arrête le processus sans recopier son message ni sa pile :
// Docker et PM2 collectent stderr. Sur un terminal interactif, le détail reste affiché.
import { createLogger, errorFields } from "./logger.mjs";

const log = createLogger();
function crash(error) {
  log.error("process.crash", { ...errorFields(error), code: error?.code });
  if (process.stderr.isTTY) console.error(error);
  process.exit(1);
}
process.on("uncaughtException", crash);
// Un superviseur peut intercepter les promesses rejetées et laisser tourner un processus vide : on sort quand même.
process.on("unhandledRejection", crash);
