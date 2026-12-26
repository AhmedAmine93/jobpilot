import { Component, computed, inject } from '@angular/core';
import { Store } from '../../core/store';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-plugins',
  imports: [KIT],
  template: `
    <div jpHead="Extensions & connecteurs" desc="Ce qui est réellement branché sur cette installation."></div>
    <div class="preset-grid">
      @for (c of connectors(); track c.name) {
        <section [jpPanel]="c.name">
          <p class="small">{{ c.use }}</p>
          <p>
            <span class="pill" [class.green]="c.on">{{ c.on ? 'Connecté' : 'Non connecté' }}</span>
          </p>
          <button class="btn small-btn" jpNav="settings">Configurer</button>
        </section>
      }
    </div>
  `,
})
export class Plugins {
  private readonly store = inject(Store);
  protected readonly connectors = computed(() => {
    const d = this.store.data();
    return [
      { name: 'Microsoft Outlook', use: 'Lecture et envoi après validation', on: d['outlook']?.connected },
      { name: 'Gmail', use: 'Lecture de la boîte après autorisation', on: d['gmail']?.connected },
      { name: 'IMAP', use: 'Autres fournisseurs de messagerie', on: d['imap']?.configured || d['imap']?.connected },
      { name: 'Analyse OpenAI', use: 'Facultative, avec consentement à chaque génération', on: d['ai']?.configured },
    ];
  });
}
