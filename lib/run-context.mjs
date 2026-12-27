// Tâche au nom de laquelle le code s'exécute. Feuille sans import : les contrats et l'exécuteur la partagent.
import { AsyncLocalStorage } from "node:async_hooks";

const store = new AsyncLocalStorage();
export const currentRun = () => store.getStore() ?? null;
export const withRun = (run, fn) => store.run(run, fn);
/** Garde le contexte d'une tâche quand son travail attend dans une autre file. */
export const keepRun = (fn) => AsyncLocalStorage.bind(fn);
