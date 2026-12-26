/**
 * Contrats des réponses qui précèdent ou suivent un envoi. Le serveur décide ; ces contrôles évitent seulement
 * d'afficher une demande d'accord incomplète ou d'annoncer un succès que rien ne prouve.
 */
type Kind = 'string' | 'number' | 'boolean' | 'object';
interface Kinds {
  string: string;
  number: number;
  boolean: boolean;
  object: Record<string, unknown>;
}
type Shape<S extends Record<string, Kind>> = { [K in keyof S]: Kinds[S[K]] };

export function expectShape<S extends Record<string, Kind>>(value: unknown, shape: S): Shape<S> {
  const record = value as Record<string, unknown> | null;
  for (const [key, kind] of Object.entries(shape)) {
    const field = record?.[key];
    if (typeof field !== kind || field === null || (kind === 'string' && field === ''))
      throw new Error('Réponse inattendue du serveur (' + key + ') : rien n’a été confirmé. Recharge la page.');
  }
  return value as Shape<S>;
}

/** Autorisation d'envoyer un dossier validé. */
export const dossierAuthorization = (value: unknown) =>
  expectShape(value, {
    authorizationId: 'string',
    digest: 'string',
    accountLabel: 'string',
    recipient: 'string',
    subject: 'string',
  });
/** Accord demandé pour une réponse à un recruteur. */
export const replyApproval = (value: unknown) => {
  const { approvalId, draft } = expectShape(value, { approvalId: 'string', draft: 'object' });
  return { approvalId, ...expectShape(draft, { digest: 'string', to_address: 'string', subject: 'string' }) };
};
/** Message figé, affiché avant l'accord final. */
export const frozenMessage = (value: unknown) => {
  const { id, digest, payload } = expectShape(value, { id: 'string', digest: 'string', payload: 'object' });
  const { to, subject, body } = expectShape(payload, { to: 'string', subject: 'string', body: 'string' });
  const optional = (field: unknown): string => (typeof field === 'string' ? field : '');
  return {
    id,
    digest,
    to,
    subject,
    body,
    from: optional(payload['identity']),
    versionId: optional(payload['versionId']),
  };
};
/** Seul « accepted » est un succès ; tout le reste est incertain et doit être vérifié. */
export const accepted = (value: unknown): boolean => expectShape(value, { state: 'string' }).state === 'accepted';
