import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-dossier-new',
  imports: [KIT],
  template: `
    <div jpDialogHead="Préparer le dossier" [desc]="job().title + ' · ' + job().company"></div>
    <div class="dialog-body stack">
      <div jpNotice>
        Le moteur local génère un CV et une lettre à partir du profil. Le CV d’origine ne change pas. Vérifie les faits
        avant de valider.
      </div>
      @if (profiles().length) {
        <label class="field">Profil CV<select [jpSelect]="profiles()" [(value)]="profile"></select></label>
        <label class="field"
          >Version de départ<select
            [jpSelect]="versions()"
            blank="Générer le CV adapté localement"
            [(value)]="version"
          ></select>
        </label>
        <button class="btn primary" [jpAct]="create">Préparer le dossier</button>
      } @else {
        <div jpEmpty="CV source requis" desc="Renseigne ton CV avant d’utiliser cet agent."></div>
      }
    </div>
  `,
})
export class DossierNew {
  readonly jobId = input.required<string>();
  readonly preferred = input('');
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  private readonly dialogs = inject(Dialogs);

  protected readonly job = computed(() => this.store.job(this.jobId())!);
  private readonly usable = computed(() => this.store.data().profiles.filter((p) => p.hasText));
  protected readonly profiles = computed(() => this.usable().map((p) => [p.id, p.label] as const));
  protected readonly profile = linkedSignal(() => {
    const ids = this.usable().map((p) => p.id);
    return [this.preferred(), this.store.profile().id, ids[0]].find((id) => ids.includes(id)) ?? '';
  });
  protected readonly versions = computed(() =>
    this.store
      .data()
      .versions.filter((v) => v.profile_id === this.profile() && v.job_id === this.jobId())
      .map((v) => [v.id, v.label] as const),
  );
  protected readonly version = linkedSignal(() => (this.profile(), ''));

  protected readonly create = async (): Promise<void> => {
    const profile = this.usable().find((p) => p.id === this.profile())!;
    const body = {
      jobId: this.jobId(),
      profileId: profile.id,
      expectedProfileVersion: profile.version,
      versionId: this.version() || null,
    };
    const dossier = await this.api.post('/api/applications', body).catch(async (e: Error) => {
      const activate =
        /^Active le profil/.test(e.message) &&
        this.ui.confirm('Activer le profil « ' + profile.label + ' » et préparer le dossier ?');
      if (!activate) throw e;
      await this.api.post('/api/profiles/activate', { id: profile.id });
      return this.api.post('/api/applications', body);
    });
    await this.store.refresh();
    await this.dialogs.dossier(dossier['id']);
    this.ui.toast('Dossier préparé localement.');
  };
}
