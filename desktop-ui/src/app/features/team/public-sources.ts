import { Component, computed, inject, input } from '@angular/core';
import { Api } from '../../core/api';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const STATES: Record<string, string> = {
  ok: 'Dernière lecture réussie',
  'rien-trouve': 'Rien de lisible trouvé',
  'acces-refuse': 'Accès refusé : plus aucune lecture tant que tu n’as pas vérifié',
  'trop-de-requetes': 'Trop de demandes : en pause une journée',
  indisponible: 'Page indisponible',
};
const blank = () => ({ platform: '', url: '', company: '', auto: 'false' });

/** Sources lues par le navigateur local : réseaux ouverts et pages carrières. */
@Component({
  selector: 'jp-public-sources',
  imports: [KIT],
  template: `
    <section jpPanel="Pages publiques lues par le navigateur">
      <p class="muted">
        Une page qui demande un compte ou un CAPTCHA est laissée de côté. Adresses, numéros et comptes de personnes sont
        masqués. {{ manual() }}
      </p>
      <div class="split">
        <label class="field"
          >Où chercher<select [jpSelect]="platforms()" blank="Choisir" [(value)]="form.platform"></select
        ></label>
        @if (needsUrl()) {
          <label class="field">Page carrières (HTTPS)<input type="url" [(ngModel)]="form.url" /></label>
          <label class="field">Entreprise recherchée<input [(ngModel)]="form.company" /></label>
        }
        <label class="field">Lecture<select [jpSelect]="rhythm" [(value)]="form.auto"></select></label>
      </div>
      <button class="btn" [jpAct]="add">Ajouter cette source</button>
      @for (s of data()['sources']; track s.id) {
        <div [jpRow]="s.company || s.name" [detail]="detail(s)">
          @if (s.refused) {
            <button class="btn small-btn" [jpAct]="() => reopen(s)">Réactiver {{ s.company || s.name }}</button>
          }
          <button class="btn small-btn" [jpAct]="() => remove(s)">Retirer {{ s.company || s.name }}</button>
        </div>
      } @empty {
        <p class="hint">Aucune source. Ajoute-en une, puis lance le Guetteur.</p>
      }
    </section>
  `,
})
export class PublicSources {
  readonly data = input.required<Payload>();
  readonly done = input.required<() => Promise<unknown>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected form = blank();
  protected readonly rhythm = [
    ['false', 'Quand je lance le Guetteur'],
    ['true', 'Toutes les 6 heures au plus'],
  ] as const;
  protected readonly platforms = computed(() =>
    (this.data()['platforms'] as Payload[]).map((p) => [p['id'], p['name']] as [string, string]),
  );
  protected readonly manual = computed(
    () => this.data()['manualPlatforms'].join(', ') + ' : colle la publication dans « Capturer une publication ».',
  );
  protected needsUrl(): boolean {
    return !!(this.data()['platforms'] as Payload[]).find((p) => p['id'] === this.form.platform)?.['needsUrl'];
  }
  protected detail(s: Payload): string {
    if (s['suspended']) return 'Suspendue : ' + s['suspended'];
    return (s['auto'] ? 'Automatique' : 'Manuelle') + ' · ' + (STATES[s['lastState']] ?? 'Jamais lue');
  }
  private call(operation: string, body: Payload): Promise<Payload> {
    return this.api.post('/api/watcher/' + operation, { ...body, profileId: this.store.profile().id });
  }
  protected readonly add = async (): Promise<void> => {
    if (!this.ui.confirm('Je confirme que ce site autorise la lecture automatisée de ses pages publiques.')) return;
    await this.call('source', { ...this.form, auto: this.form.auto === 'true', authorized: true });
    this.form = blank();
    await this.done()();
  };
  protected async reopen(s: Payload): Promise<void> {
    if (!this.ui.confirm('Tu as vérifié que ce site t’est ouvert et accepte cette lecture ?')) return;
    await this.call('reopen-source/' + s['id'], { confirm: true });
    await this.done()();
  }
  protected async remove(s: Payload): Promise<void> {
    if (!this.ui.confirm('Retirer cette source ?')) return;
    await this.call('delete-source/' + s['id'], { confirm: true });
    await this.done()();
  }
}
