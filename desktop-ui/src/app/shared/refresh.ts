import { DestroyRef, inject } from '@angular/core';
import { Live } from '../core/live';

/** Relit un écran tant qu'il est visible. À appeler dans un composant. */
export function refreshEvery(page: Pick<Live<unknown>, 'failure' | 'reload'>, ms: number): void {
  const timer = setInterval(() => {
    if (!document.hidden && !page.failure()) void page.reload();
  }, ms);
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
}
