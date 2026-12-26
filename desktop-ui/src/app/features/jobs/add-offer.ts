import { Component, inject, input, linkedSignal } from '@angular/core';
import { CATEGORIES } from '../../../../../public/core.mjs';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-add-offer',
  imports: [KIT],
  template: `
    <div jpDialogHead="Ajouter une offre" desc="Saisis une nouvelle annonce repérée sur un site d’emploi."></div>
    <div class="dialog-body stack">
      <div class="split">
        <label class="field">Poste *<input [(ngModel)]="form().title" /></label>
        <label class="field">Entreprise *<input [(ngModel)]="form().company" /></label>
        <label class="field">Famille<select [jpSelect]="categories" [(value)]="form().category"></select></label>
        <label class="field">Ville<input [(ngModel)]="form().location" /></label>
        <label class="field">Type de contrat<input placeholder="CDI" [(ngModel)]="form().contract" /></label>
        <label class="field">Expérience<input placeholder="0 à 3 ans" [(ngModel)]="form().experience" /></label>
        <label class="field">Salaire<input [(ngModel)]="form().salary" /></label>
        <label class="field">Lien de l’annonce<input type="url" [(ngModel)]="form().url" /></label>
      </div>
      <label class="field">Descriptif / missions<textarea [(ngModel)]="form().description"></textarea></label>
      <label class="field"
        >Compétences explicites (séparées par des virgules)<input [(ngModel)]="form().skills"
      /></label>
      <div class="actions"><button class="btn primary" [jpAct]="save">Ajouter à ma base</button></div>
    </div>
  `,
})
export class AddOffer {
  readonly url = input('');
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  private readonly dialogs = inject(Dialogs);
  protected readonly categories = CATEGORIES;
  protected readonly form = linkedSignal(() => ({
    title: '',
    company: '',
    category: 'Autres métiers',
    location: '',
    contract: '',
    experience: '',
    salary: '',
    url: this.url(),
    description: '',
    skills: '',
  }));

  protected readonly save = async (): Promise<void> => {
    const job = await this.api.post('/api/jobs', this.form());
    await this.store.refresh();
    await this.dialogs.job(job['id']);
    this.ui.toast(job['duplicate'] ? 'Annonce déjà enregistrée : suivi conservé.' : 'Offre ajoutée.');
  };
}
