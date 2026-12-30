import path from "node:path";
import { fileURLToPath } from "node:url";

/** Modèles de voix : à côté du programme, jamais dans les données du candidat ni dans une sauvegarde. */
export const voiceFolder = (env = process.env) =>
  env.JOBPILOT_VOICE_DIR
    ? path.resolve(env.JOBPILOT_VOICE_DIR)
    : path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "voix");
