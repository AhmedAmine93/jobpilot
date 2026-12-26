import { Component, inject, input, linkedSignal } from '@angular/core';
import { CATEGORIES } from '../../../../../public/core.mjs';
import { Api } from '../../core/api';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

/** Transforme une publication relue en offre d'emploi. */
@Component({
  selector: 'jp-promote',
  imports: [KIT],
  template: `
    <details>
      <summary>Qualifier et transmettre aux offres</summary>
      <div class="stack">
        <label class="field">Poste confirmé<input [(ngModel)]="form().title" /></label>
        <label class="field">Entreprise<input [(ngModel)]="form().company" /></label>
        <label class="field">Localisation<input [(ngModel)]="form().location" /></label>
        <label class="field">Famille<select [jpSelect]="categories" [(value)]="form().category"></select></label>
        <label class="field"
          >Description factuelle relue<textarea rows="5" [(ngModel)]="form().description"></textarea>
        </label>
        <button class="btn primary" [jpAct]="send">Ajouter aux offres</button>
      </div>
    </details>
  `,
})
export class Promote {
  readonly post = input.required<Payload>();
  readonly done = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly categories = CATEGORIES;
  protected readonly form = linkedSignal(() => ({
    title: '',
    company: (this.post()['company'] || '') as string,
    location: '',
    category: CATEGORIES[0],
    description: (this.post()['text'] || '') as string,
  }));
  protected readonly send = async (): Promise<void> => {
    if (!this.ui.confirm('Confirme la réalité du poste et l’exactitude des informations.')) return;
    const body = { ...this.form(), profileId: this.store.profile().id, confirm: true };
    const r = await this.api.post('/api/watcher/promote/' + this.post()['id'], body);
    await this.store.refresh();
    await this.done()();
    this.ui.toast(
      r['added'] ? 'Offre ajoutée. L’analyste peut la traiter.' : 'Résultat : doublon ou conflit à vérifier.',
    );
  };
}
