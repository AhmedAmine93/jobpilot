import { Component, ElementRef, inject, OnDestroy, viewChild, afterNextRender } from '@angular/core';
import { mountRoom } from '../../../../../public/room-ui.mjs';
import { Api } from '../../core/api';
import { Store } from '../../core/store';

/** La Salle des agents est un module partagé avec le compagnon mobile : cet écran ne fait que l'héberger. */
@Component({ selector: 'jp-room', template: `<div #room></div>` })
export class Room implements OnDestroy {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly host = viewChild.required<ElementRef<HTMLElement>>('room');
  private stop: (() => void) | null = null;

  constructor() {
    afterNextRender(() => {
      const profile = this.store.profile().id;
      this.stop = mountRoom(this.host().nativeElement, {
        api: (path, method = 'GET', body) =>
          method === 'GET' ? this.api.get('/api/' + path) : this.api.post('/api/' + path, body),
        active: () => this.store.profile().id === profile,
      });
    });
  }
  ngOnDestroy(): void {
    this.stop?.();
  }
}
