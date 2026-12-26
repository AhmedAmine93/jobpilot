import { DestroyRef, inject, Injectable, InjectionToken } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

/** Fourni aux composants ouverts dans une fenêtre. */
export const IN_DIALOG = new InjectionToken<boolean>('Dans une fenêtre', { factory: () => false });
const QUESTION = 'Quitter sans enregistrer ? Tes modifications seront perdues.';

/** Saisies en cours, pour ne jamais en perdre une par accident. */
@Injectable({ providedIn: 'root' })
export class Drafts {
  private readonly items = new Set<{ dirty: () => boolean; dialog: boolean }>();

  /** À appeler dans un composant. La saisie est oubliée avec lui. */
  track(dirty: () => boolean): void {
    const item = { dirty, dialog: inject(IN_DIALOG) };
    this.items.add(item);
    inject(DestroyRef).onDestroy(() => this.items.delete(item));
  }
  dirty(dialogOnly = false): boolean {
    return [...this.items].some((item) => (item.dialog || !dialogOnly) && item.dirty());
  }
  mayLeave(dialogOnly = false): boolean {
    return !this.dirty(dialogOnly) || window.confirm(QUESTION);
  }
}
export const keepDrafts: CanDeactivateFn<unknown> = () => inject(Drafts).mayLeave();
