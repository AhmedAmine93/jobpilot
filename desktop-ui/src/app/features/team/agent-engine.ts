import { Component, computed, inject, input } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-models-dialog',
  imports: [KIT],
  template: `
    <div jpDialogHead="Modèles Ollama locaux" desc="Choisis un modèle installé."></div>
    <div class="dialog-body stack">
      @for (m of models(); track m['name']) {
        <div [jpRow]="m['name']" [detail]="(m['bytes'] / 1e9).toFixed(2) + ' Go'">
          <button class="btn small-btn" type="button" (click)="pick()(m['name'])">Choisir</button>
        </div>
      } @empty {
        <p>Aucun modèle installé. Consulte le README.</p>
      }
    </div>
  `,
})
export class ModelsDialog {
  readonly models = input.required<Payload[]>();
  readonly pick = input.required<(name: string) => void>();
}

/** Moteur d'inférence, budget IA et préréglage du PC. */
@Component({
  selector: 'jp-agent-engine',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    @if (inference(); as i) {
      <section jpPanel="Moteur des agents & budget IA">
        <div class="split">
          <label class="field"
            >Mode de fonctionnement<select [jpSelect]="modes" [(value)]="form().mode"></select
          ></label>
          <label class="field"
            >Modèle Ollama installé<input placeholder="qwen2.5:1.5b" [(ngModel)]="form().model"
          /></label>
          <label class="field"
            >Appels au modèle par jour<input type="number" min="1" max="2000" [(ngModel)]="form().localLimit"
          /></label>
          <label class="field"
            >Contexte du modèle<select
              [jpSelect]="['1024', '2048', '4096', '8192', '16384', '32768']"
              [(value)]="form().context"
            ></select
          ></label>
        </div>
        <label class="check"
          ><input type="checkbox" [(ngModel)]="form().strategy" /> En mode hybride, autoriser au plus une synthèse
          OpenAI par jour (statistiques anonymisées par famille, pas de CV ni de mail).</label
        >
        <div class="actions">
          <jp-conflict [form]="form" />
          <button class="btn primary" [jpAct]="save">Enregistrer le moteur</button>
          <button class="btn" [jpAct]="detect">Détecter les modèles locaux</button>
        </div>
        <p class="hint">
          Le moteur léger fonctionne sans installation ni GPU. Pour Ollama : installe le logiciel, désactive son cloud
          (OLLAMA_NO_CLOUD=1), puis télécharge un modèle local. Un échec Ollama garde les brouillons locaux ; aucun
          basculement automatique vers OpenAI.
        </p>
        <div class="status-row">
          <strong>Ollama aujourd’hui</strong>
          <span
            >{{ usage('Ollama')['calls'] || 0 }} / {{ i['settings'].localLimit }} appel(s) ·
            {{ usage('Ollama')['inputTokens'] || 0 }} entrée / {{ usage('Ollama')['outputTokens'] || 0 }} sortie</span
          >
        </div>
        <div class="status-row">
          <strong>Superviseur OpenAI aujourd’hui</strong>
          <span
            >{{ usage('OpenAI')['calls'] || 0 }} / 1 · {{ usage('OpenAI')['inputTokens'] || 0 }} entrée /
            {{ usage('OpenAI')['outputTokens'] || 0 }} sortie</span
          >
        </div>
        <p class="hint">
          Comptage des tokens retournés par les fournisseurs ; les anciennes reformulations OpenAI sont comptées
          séparément. La clé API OpenAI est facultative et sa facturation est distincte de ChatGPT.
        </p>
        @if (i['lastStrategy']; as s) {
          <div jpNotice>
            Dernière stratégie : {{ s.focus || 'aucune famille prioritaire' }} · {{ s.draftLimit }} brouillon(s)
            maximum.
          </div>
        }
      </section>
    }
    @if (hardware.value(); as h) {
      <section jpPanel="Configuration du PC">
        <div class="chips">
          <span class="pill">{{ h['platform'] }} / {{ h['arch'] }}</span>
          <span class="pill">{{ h['cores'] }} cœurs logiques</span>
          <span class="pill">{{ h['totalGiB'] }} Gio RAM</span>
          <span class="pill">{{ h['availableGiB'] }} Gio disponibles</span>
          @if (h['diskFreeGiB'] !== null && h['diskFreeGiB'] !== undefined) {
            <span class="pill">{{ h['diskFreeGiB'] }} Gio disque libre</span>
          }
        </div>
        <p class="hint">
          Suggestion : {{ h['presets'][h['recommended']]?.label }}. GPU : {{ h['gpu'] }}. {{ h['note'] }}
        </p>
        <label class="field">Préréglage<select [jpSelect]="presets()" [(value)]="preset().id"></select></label>
        <p class="hint">
          Les préréglages sélectionnent les règles locales, le contexte et les limites de traitement ; aucun
          téléchargement ni appel IA payant. Tu peux ensuite choisir Ollama ou le mode hybride manuellement.
        </p>
        <button class="btn primary" [jpAct]="applyPreset">Appliquer le préréglage</button>
      </section>
    }
  `,
})
export class AgentEngine {
  readonly inference = input<Payload>();
  readonly done = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly modes = [
    ['rules', 'Léger · règles locales, sans modèle'],
    ['local', 'Local · Ollama + règles'],
    ['hybrid', 'Hybride · Ollama + superviseur OpenAI'],
  ] as const;
  protected readonly hardware = live(() => this.api.get('/api/hardware'));
  protected readonly presets = computed(() => [
    ...Object.entries((this.hardware.value()?.['presets'] ?? {}) as Record<string, Payload>).map(
      ([id, p]) => [id, p['label'] + ' — ' + p['modelHint']] as const,
    ),
    ['custom', 'Personnalisé'] as const,
  ]);
  protected readonly preset = editable(() => ({ id: (this.hardware.value()?.['selected'] ?? 'custom') as string }));
  protected readonly form = editable(() => {
    const s: Payload = this.inference()?.['settings'] ?? {};
    return {
      mode: s['mode'] as string,
      model: (s['model'] ?? '') as string,
      localLimit: s['localLimit'] as number,
      context: String(s['context']),
      strategy: !!s['strategy'],
    };
  });
  protected usage(provider: string): Payload {
    return this.inference()?.['stats']?.find((x: Payload) => x['provider'] === provider) ?? {};
  }
  protected readonly save = async (): Promise<void> => {
    const f = this.form();
    const strategy = f.mode === 'hybrid' && f.strategy;
    const question =
      'Autoriser le superviseur OpenAI à recevoir uniquement les indicateurs agrégés, au plus une fois par jour ? L’API peut être facturée.';
    if (strategy && !this.ui.confirm(question)) return;
    await this.form.save((v) =>
      this.api.post('/api/inference/config', { ...v, context: Number(v.context), strategy, confirm: strategy }),
    );
    await this.done()();
    this.ui.toast('Moteur enregistré.');
  };
  protected readonly detect = async (): Promise<void> => {
    const { models } = await this.api.post<{ models: Payload[] }>('/api/inference/models');
    const pick = (name: string): void => {
      this.form().model = name;
      this.ui.close();
    };
    this.ui.open(ModelsDialog, { models, pick });
  };
  protected readonly applyPreset = async (): Promise<void> => {
    const preset = this.preset().id;
    const question = 'Appliquer les limites et revenir au moteur de règles sans OpenAI ni Ollama automatiques ?';
    if (preset !== 'custom' && !this.ui.confirm(question)) return;
    await this.preset.save(() => this.api.post('/api/hardware/preset', { preset }));
    await this.store.refresh();
    await this.hardware.reload();
    await this.done()();
    this.ui.toast('Configuration enregistrée.');
  };
}
