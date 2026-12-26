export interface RoomContext {
  api(path: string, method?: string, body?: unknown): Promise<unknown>;
  active?(): boolean;
  notify?(message: string): void;
}
/** Monte la Salle des agents dans un élément et renvoie la fonction d'arrêt. Partagée avec le compagnon mobile. */
export function mountRoom(root: HTMLElement, context: RoomContext): () => void;
