/** Refus d'une requête, avec son code HTTP. Sans aucun import : respond.mjs et validate.mjs en dépendent tous les deux. */
export function fail(message, status = 400) {
  const e = new Error(message);
  e.status = status;
  throw e;
}
