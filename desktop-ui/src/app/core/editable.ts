import { computed, inject, linkedSignal, Signal } from '@angular/core';
import { ApiError } from './api';
import { Drafts } from './drafts';
import { Store } from './store';

/** Copie modifiable d'une donnée enregistrée, pour un formulaire. */
export interface Editable<T> extends Signal<T> {
  /** Vrai si la saisie diffère de ce qui est enregistré. */
  changed(): boolean;
  /** Vrai si la donnée a été modifiée ailleurs pendant la saisie : à l'utilisateur de choisir. */
  readonly conflict: Signal<boolean>;
  /** Abandonne la saisie et reprend la donnée enregistrée. */
  reset(): void;
  /** Garde la saisie, en connaissance de la version enregistrée. */
  keep(): void;
  /** Enregistre. `base` est la version connue au début de la saisie. Refusé tant qu'un conflit n'est pas tranché. */
  save<R>(send: (value: T, base: T) => Promise<R>): Promise<R>;
}
interface State<T> {
  base: string;
  value: T;
  incoming: string;
}

/**
 * La saisie n'est jamais remplacée en silence : si la donnée enregistrée change, elle est reprise quand rien
 * n'est en cours, sinon un conflit est signalé. N'utiliser que des valeurs JSON.
 * `reload` relit la donnée après un refus pour version obsolète (par défaut, l'espace entier).
 */
export function editable<T>(saved: () => T, reload?: () => Promise<unknown>): Editable<T> {
  const store = inject(Store);
  const snapshot = computed(() => JSON.stringify(saved()));
  const fresh = (text: string): State<T> => ({ base: text, value: JSON.parse(text) as T, incoming: text });
  const state = linkedSignal<string, State<T>>({
    source: snapshot,
    computation: (incoming, previous) => {
      const old = previous?.value;
      const typed = old && JSON.stringify(old.value);
      return !old || typed === old.base || typed === incoming ? fresh(incoming) : { ...old, incoming };
    },
  });
  const changed = (): boolean => JSON.stringify(state().value) !== state().base;
  const conflict = computed(() => state().incoming !== state().base);
  inject(Drafts).track(changed);

  return Object.assign(() => state().value, {
    changed,
    conflict,
    reset: () => state.set(fresh(snapshot())),
    keep: () => state.update((s) => ({ ...s, base: s.incoming })),
    save: async <R>(send: (value: T, base: T) => Promise<R>): Promise<R> => {
      if (conflict()) throw new Error('Modifié ailleurs pendant ta saisie : choisis d’abord la version à garder.');
      const { base, value } = state();
      const sent = JSON.stringify(value);
      try {
        const result = await send(JSON.parse(sent) as T, JSON.parse(base) as T);
        state.update((s) => ({ ...s, base: sent, incoming: sent }));
        return result;
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) await (reload ?? (() => store.refresh()))();
        throw error;
      }
    },
  }) as unknown as Editable<T>;
}
