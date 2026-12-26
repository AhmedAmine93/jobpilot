import { Component, computed, inject, input } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { Files } from '../../core/files';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-workshop-privacy',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    <section jpPanel="Confidentialité et données privées">
      <div jpNotice>
        « Retirer » arrête tout de suite le traitement, tâches automatiques comprises ; retirer l’accord du compagnon
        révoque les appareils. « Lu » n’autorise aucun appel à lui seul. Pense aussi à retirer l’application chez le
        fournisseur. Le chiffrement de la base se règle dans Sécurité.
      </div>
      @for (n of notices(); track n.kind) {
        <div [jpRow]="n.text" [detail]="n.decision">
          <div class="actions">
            <button class="btn small-btn" [jpAct]="() => decide(n.kind, 'acknowledged')">Lu</button>
            <button class="btn small-btn" [jpAct]="() => decide(n.kind, 'revoked')">Retirer</button>
          </div>
        </div>
      }
      <label class="field"
        >Rétention des mails non associés (jours)<input type="number" [(ngModel)]="retention().days"
      /></label>
      <jp-conflict [form]="retention" />
      <button class="btn" [jpAct]="saveRetention">Enregistrer la rétention</button>
      <label class="field"
        >Fournisseur<select [jpSelect]="['outlook', 'gmail', 'imap']" [(value)]="provider"></select
      ></label>
      <button class="btn" [jpAct]="prune">Prévisualiser / supprimer les anciens mails</button>
      <div class="actions">
        <button class="btn" [jpAct]="exportProfile">Exporter le profil actif (privé)</button>
        <button class="btn danger" [jpAct]="deleteProfile">Prévisualiser / retirer le profil actif</button>
      </div>
    </section>
  `,
})
export class WorkshopPrivacy {
  readonly privacy = input.required<Payload>();
  readonly reload = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly files = inject(Files);
  private readonly ui = inject(Ui);
  protected provider = 'outlook';
  protected readonly retention = editable(() => ({ days: this.privacy()['retentionDays'] as number }));
  protected readonly notices = computed(() =>
    Object.entries(this.privacy()['notices'] as Record<string, string>).map(([kind, text]) => ({
      kind,
      text,
      decision: this.privacy()['history'].find((h: Payload) => h['kind'] === kind)?.decision ?? 'Non enregistré',
    })),
  );

  protected async decide(kind: string, decision: string): Promise<void> {
    await this.api.post('/api/privacy/consent', { kind, decision, version: this.privacy()['version'], confirm: true });
    await this.reload()();
  }
  protected readonly saveRetention = async (): Promise<void> => {
    if (!this.ui.confirm('Enregistrer cette durée ? Rien ne sera supprimé automatiquement.')) return;
    await this.retention.save(({ days }) => this.api.post('/api/privacy/retention', { days, confirm: true }));
    await this.reload()();
  };
  protected readonly prune = async (): Promise<void> => {
    const { count } = await this.api.get<{ count: number }>('/api/privacy/mail', { provider: this.provider });
    const question = `Supprimer ${count} anciens messages locaux non associés ? Aucun mail ne sera supprimé chez le fournisseur.`;
    if (!this.ui.confirm(question)) return;
    await this.api.delete('/api/privacy/mail', { provider: this.provider, expectedCount: count, confirm: true });
    await this.reload()();
  };
  protected readonly exportProfile = async (): Promise<void> => {
    if (!this.ui.confirm('Exporter ce profil et ses données privées, sans jetons ni clés ?')) return;
    const body = { profileId: this.store.profile().id, confirm: true };
    this.files.json('jobpilot-profil-prive.json', await this.api.post('/api/privacy/profile/export', body));
  };
  protected readonly deleteProfile = async (): Promise<void> => {
    const p = await this.api.get('/api/privacy/profile', { id: this.store.profile().id });
    if (p['blockers'].length) throw new Error(p['blockers'].join(' '));
    const label = this.ui.prompt('Suppression irréversible de ce profil. Recopie exactement : ' + p['label']);
    if (label === null) return;
    if (label !== p['label']) throw new Error('Le nom recopié ne correspond pas : aucune suppression.');
    await this.api.delete('/api/privacy/profile', {
      profileId: p['id'],
      expectedVersion: p['version'],
      label,
      confirm: true,
    });
    await this.store.adoptProfile();
    this.ui.toast('Profil retiré.');
  };
}
