import { computed, linkedSignal, Signal } from '@angular/core';

/** Copie modifiable d'une donnée enregistrée, pour un formulaire. */
export interface Editable<T> extends Signal<T> {
  /** Vrai si la saisie diffère de ce qui est enregistré. */
  changed(): boolean;
  /** Abandonne la saisie. */
  reset(): void;
}

/**
 * La saisie n'est remplacée que si la donnée enregistrée change réellement :
 * une actualisation sans changement ne l'efface pas. N'utiliser que des valeurs JSON.
 */
export function editable<T>(saved: () => T): Editable<T> {
  const snapshot = computed(() => JSON.stringify(saved()));
  const form = linkedSignal(() => JSON.parse(snapshot()) as T);
  return Object.assign(() => form(), {
    changed: () => JSON.stringify(form()) !== snapshot(),
    reset: () => form.set(JSON.parse(snapshot()) as T),
  }) as unknown as Editable<T>;
}
