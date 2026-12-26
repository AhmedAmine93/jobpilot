import { inject, Signal, signal } from '@angular/core';
import { Ui } from './ui';

/** Donnée d'un écran, lue sur le serveur dès l'ouverture puis à la demande. */
export interface Live<T> {
  readonly value: Signal<T | null>;
  readonly failure: Signal<string>;
  readonly reload: () => Promise<void>;
  readonly set: (value: T) => void;
}

/** À appeler dans un composant : `protected readonly page = live(() => this.api.get('/api/…'))`. */
export function live<T>(fetch: () => Promise<T>): Live<T> {
  const ui = inject(Ui);
  const value = signal<T | null>(null);
  const failure = signal('');
  const reload = async (): Promise<void> => {
    try {
      value.set(await fetch());
      failure.set('');
    } catch (error) {
      failure.set((error as Error).message);
      if (value()) ui.fail(error);
    }
  };
  void reload();
  return { value: value.asReadonly(), failure: failure.asReadonly(), reload, set: (next) => value.set(next) };
}
