import { DestroyRef, inject, Signal, signal } from '@angular/core';
import { Ui } from './ui';

/** Donnée d'un écran, lue sur le serveur dès l'ouverture puis à la demande. */
export interface Live<T> {
  readonly value: Signal<T | null>;
  readonly failure: Signal<string>;
  readonly reload: () => Promise<void>;
  readonly set: (value: T) => void;
}

/**
 * À appeler dans un composant : `protected readonly page = live(() => this.api.get('/api/…'))`.
 * Une réponse dépassée (lecture plus récente, valeur posée entre-temps, écran quitté) est ignorée.
 */
export function live<T>(fetch: () => Promise<T>): Live<T> {
  const ui = inject(Ui);
  const value = signal<T | null>(null);
  const failure = signal('');
  let latest = 0;
  inject(DestroyRef).onDestroy(() => (latest = -1));
  const reload = async (): Promise<void> => {
    if (latest < 0) return;
    const read = ++latest;
    try {
      const next = await fetch();
      if (read !== latest) return;
      value.set(next);
      failure.set('');
    } catch (error) {
      if (read !== latest) return;
      failure.set((error as Error).message);
      if (value()) ui.fail(error);
    }
  };
  const set = (next: T): void => {
    latest++;
    value.set(next);
  };
  void reload();
  return { value: value.asReadonly(), failure: failure.asReadonly(), reload, set };
}
