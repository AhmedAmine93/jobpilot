import { Component, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { Drafts } from '../../core/drafts';
import { Files } from '../../core/files';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { toCsv } from '../../shared/csv';
import { KIT } from '../../shared/kit';

const FIELDS = ['company', 'name', 'role', 'sourceUrl'] as const;
const COLUMNS = [...FIELDS, 'channel', 'destination', 'verified', 'blocked'];
interface Edit extends Record<(typeof FIELDS)[number], string> {
  id: string;
}

@Component({
  selector: 'jp-contacts',
  imports: [KIT],
  template: `
    <div jpHead="Carnet recruteurs" desc="Canaux professionnels enregistrés par le Guetteur pour ce profil."></div>
    @if (page.value(); as d) {
      <section [jpPanel]="d.contacts.length + ' contact(s)'">
        @for (c of d.contacts; track c['id']) {
          <div
            [jpRow]="join([c['company'], c['name']])"
            [detail]="join([c['role'], c['channel'], c['destination'], 'vérifié le ' + (c['verified'] | moment)])"
          >
            <span class="pill" [class]="c['blocked'] ? 'rose' : 'green'">{{
              c['blocked'] ? 'Opposé' : 'Autorisé'
            }}</span>
            <div class="actions">
              @if (!c['blocked']) {
                <button class="btn small-btn" (click)="open(c)">Corriger</button>
              }
              <button class="btn small-btn" [jpAct]="() => erase(c)">Effacer</button>
            </div>
          </div>
          @if (editing()?.id === c['id'] && editing(); as f) {
            <div class="split">
              <label class="field">Entreprise<input [(ngModel)]="f.company" /></label>
              <label class="field">Nom professionnel (facultatif)<input [(ngModel)]="f.name" /></label>
              <label class="field">Fonction professionnelle<input [(ngModel)]="f.role" /></label>
              <label class="field">Page où le canal est publié<input type="url" [(ngModel)]="f.sourceUrl" /></label>
            </div>
            <div class="actions">
              <button class="btn small-btn" [jpAct]="save">Enregistrer la correction</button>
              <button class="btn small-btn" (click)="editing.set(null)">Annuler</button>
            </div>
          }
        } @empty {
          <p class="hint">Aucun contact enregistré.</p>
        }
        <div class="actions">
          <button class="btn small-btn" jpNav="watcher">Ajouter ou contacter depuis le Guetteur</button>
          @if (d.contacts.length) {
            <button class="btn small-btn" [jpAct]="exportCsv">Exporter en CSV</button>
          }
        </div>
      </section>
      <section jpPanel="Réponses à mes prises de contact">
        @for (r of d.replies; track r['id']) {
          <div [jpRow]="r['company'] + ' · contacté le ' + (r['sentAt'] | moment)" [detail]="r['reason']">
            <div class="actions">
              @if (r['outcome']) {
                <span class="pill" [class.green]="r['outcome'] === 'replied'">{{ outcomes[r['outcome']] }}</span>
              }
              @if (r['suggestion'] && r['suggestion'] !== r['outcome']) {
                <button class="btn small-btn" [jpAct]="() => confirm(r)">
                  Confirmer : {{ outcomes[r['suggestion']] }}
                </button>
              }
            </div>
          </div>
        } @empty {
          <p class="hint">Aucune prise de contact enregistrée.</p>
        }
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Contacts {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  private readonly files = inject(Files);
  private original = '';
  protected readonly editing = signal<Edit | null>(null);
  protected readonly outcomes: Record<string, string> = {
    replied: 'Réponse',
    declined: 'Refus',
    no_response: 'Pas de réponse',
  };
  protected readonly page = live(async () => {
    const [watcher, { replies }] = await Promise.all([
      this.api.get('/api/watcher'),
      this.api.get('/api/watcher/replies'),
    ]);
    return { contacts: watcher['contacts'] as Payload[], replies: replies as Payload[] };
  });
  constructor() {
    inject(Drafts).track(() => !!this.editing() && JSON.stringify(this.editing()) !== this.original);
  }
  protected open(contact: Payload): void {
    const edit = Object.fromEntries(['id', ...FIELDS].map((key) => [key, contact[key] ?? ''])) as unknown as Edit;
    this.original = JSON.stringify(edit);
    this.editing.set(edit);
  }
  private async post(operation: string, body: Payload): Promise<void> {
    await this.api.post('/api/watcher/' + operation, { ...body, profileId: this.store.profile().id });
    await this.page.reload();
  }
  protected readonly save = async (): Promise<void> => {
    if (!this.ui.confirm('Je confirme avoir vérifié la source et le caractère professionnel de ce contact.')) return;
    const { id, ...fields } = this.editing()!;
    await this.post('edit-contact/' + encodeURIComponent(id), { ...fields, confirmProfessional: true });
    this.editing.set(null);
  };
  protected async erase(contact: Payload): Promise<void> {
    const question =
      'Effacer le nom, la fonction, l’adresse et la source ? ' +
      'Une opposition ou une prise de contact laisse seulement l’empreinte illisible du canal.';
    if (this.ui.confirm(question))
      await this.post('delete-contact/' + encodeURIComponent(contact['id']), { confirm: true });
  }
  protected readonly exportCsv = (): void => {
    if (!this.ui.confirm('Ce fichier contiendra des coordonnées professionnelles. Garde-le pour toi.')) return;
    this.files.save('JobPilot_contacts.csv', toCsv(COLUMNS, this.page.value()!.contacts), 'text/csv;charset=utf-8');
  };
  protected join(parts: (string | null)[]): string {
    return parts.filter(Boolean).join(' · ');
  }
  protected async confirm(reply: Payload): Promise<void> {
    if (!this.ui.confirm('Enregistrer ce retour ? Tu pourras le corriger dans le Guetteur.')) return;
    const body = { profileId: this.store.profile().id, outcome: reply['suggestion'], confirm: true };
    await this.api.post('/api/watcher/outcome/' + encodeURIComponent(reply['id']), body);
    await this.page.reload();
  }
}
