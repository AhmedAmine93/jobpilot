import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { Files } from '../../core/files';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT, today } from '../../shared/kit';
import { MailSettings } from './mail-settings';

@Component({
  selector: 'jp-settings',
  imports: [KIT, MailSettings],
  template: `
    <div jpHead="Paramètres" desc="Configure les connexions et préserve la confidentialité de tes données.">
      <button class="btn" [jpAct]="backup">Sauvegarde JSON</button>
    </div>
    <section jpPanel="État des services">
      @if (diagnostics(); as d) {
        <div [jpNotice]="d['ready'] ? 'green' : 'warn'">
          {{
            d['ready']
              ? 'Les services indispensables sont disponibles.'
              : 'Certains services indispensables nécessitent une correction.'
          }}
        </div>
        @for (c of d['checks']; track c.id) {
          <div [jpRow]="c.id" [detail]="c.detail">
            @if (c.action) {
              <p more class="hint">{{ c.action }}</p>
            }
            <span class="pill" [class]="c.ok ? 'green' : c.required ? 'red' : 'amber'">{{
              c.ok ? 'Disponible' : c.required ? 'À corriger' : 'Facultatif'
            }}</span>
          </div>
        }
        <p class="hint">
          Dernier contrôle : {{ d['checkedAt'] | moment }} · Les modules détectés ne prouvent pas la disponibilité des
          fournisseurs.
        </p>
      } @else {
        <p>Vérifie l’installation locale et les modules facultatifs, sans ouvrir de CV, mail ou clé API.</p>
      }
      <button class="btn primary" [jpAct]="diagnose">Lancer le diagnostic</button>
    </section>
    @if (store.data().demo) {
      <div jpNotice="warn">Mode démonstration : les connexions réelles et les appels IA sont désactivés.</div>
    }
    <jp-mail-settings />
    <div class="settings-grid">
      <section jpPanel="Analyse IA optionnelle">
        <span controls class="pill" [class]="ai()['configured'] ? 'green' : 'blue'">{{
          ai()['configured'] ? 'Configurée' : 'Analyse locale active'
        }}</span>
        <p>
          Le moteur local fonctionne immédiatement sans abonnement. Tu peux ajouter une clé OpenAI pour des analyses
          rédactionnelles plus poussées.
        </p>
        <label class="field"
          >Clé API OpenAI<input
            type="password"
            autocomplete="off"
            [placeholder]="ai()['configured'] ? 'Clé enregistrée (non affichée)' : 'sk-…'"
            [(ngModel)]="key"
        /></label>
        <label class="field">Modèle<input [(ngModel)]="aiForm().model" /></label>
        <div jpNotice>
          Seuls le CV et l’offre sélectionnée sont transmis à OpenAI après ton consentement pour chaque génération. Les
          appels API peuvent être facturés.
        </div>
        <div class="actions">
          <button class="btn primary" [jpAct]="saveAi">Enregistrer la configuration</button>
          @if (ai()['configured']) {
            <button class="btn danger" [jpAct]="removeAi">Retirer la clé</button>
          }
        </div>
      </section>
      <section jpPanel="Sources & confidentialité">
        <p>
          <strong>{{ store.data()['metadata'].importedRows }} lignes importées</strong> ·
          {{ store.data()['metadata'].duplicates }} doublon exact retiré · {{ store.jobs().length }} offres dans la base
          actuelle.
        </p>
        <p class="small">Les offres saisies et importées ne sont pas revérifiées en temps réel.</p>
        <p class="small">
          La base SQLite, les mails synchronisés et les clés chiffrées restent sur cet ordinateur. Le serveur écoute
          uniquement en local, sans télémétrie.
        </p>
        <button class="btn" [jpAct]="backup">Exporter la sauvegarde</button>
      </section>
    </div>
  `,
})
export class Settings {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly files = inject(Files);
  protected readonly store = inject(Store);
  protected readonly diagnostics = signal<Payload | null>(null);
  protected readonly ai = computed((): Payload => this.store.data()['ai']);
  protected key = '';
  protected readonly aiForm = editable(() => ({ model: this.ai()['model'] as string }));

  protected readonly diagnose = async (): Promise<void> => this.diagnostics.set(await this.api.get('/api/diagnostics'));
  protected readonly backup = async (): Promise<void> => {
    this.files.json('JobPilot_sauvegarde_' + today() + '.json', await this.api.get('/api/backup'));
    this.ui.toast('Sauvegarde téléchargée. Elle contient des données personnelles.');
  };
  protected readonly saveAi = async (): Promise<void> => {
    await this.aiForm.save(({ model }) => this.api.post('/api/ai/config', { key: this.key, model }));
    this.key = '';
    await this.store.refresh();
    this.ui.toast('Configuration IA enregistrée.');
  };
  protected readonly removeAi = async (): Promise<void> => {
    await this.api.post('/api/ai/config', { remove: true });
    await this.store.refresh();
    this.ui.toast('Clé supprimée.');
  };
}
