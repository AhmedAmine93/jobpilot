// Le téléphone ne garde rien au-delà de quinze minutes sans contact avec le PC, texte non enregistré compris.
export const OFFLINE_LIMIT=15*60_000;
export const expired=(synced:number,now=Date.now())=>synced>0&&(now-synced>=OFFLINE_LIMIT||now<synced-60_000);
// Une limite de requêtes et un refus du PC ne sont pas des coupures ; un 401 est traité à part : la session est finie.
export type Trouble=''|'limited'|'refused'|'offline';
export const troubleOf=(status?:number):Trouble=>status===429?'limited':status===403?'refused':'offline';
