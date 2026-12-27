import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Api } from '../../core/api';
import { Files } from '../../core/files';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-agent-draft',
  imports: [KIT],
  template: `
    @let d = draft();
    <div [jpDialogHead]="d['label']" [desc]="d['profileLabel'] + ' · ' + d['company']"></div>
    <div class="dialog-body stack">
      @if (d['closed']) {
        <div jpNotice="warn">
          Cette offre n’est plus à traiter : elle a été archivée, retirée ou déjà suivie. Écarte ce brouillon.
        </div>
      } @else if (d['stale']) {
        <div jpNotice="warn">
          Attention : l’offre ou le CV source a changé depuis la création. Génère un nouveau brouillon ou relis et
          valide explicitement.
        </div>
      }
      <div class="chips">
        <span [jpScore]="d['index']"></span> <span class="pill">{{ d['status'] }}</span>
        <span class="pill">{{ d['engine'] }}</span>
      </div>
      <div class="subsection">
        <h3>Éléments retrouvés dans le CV</h3>
        <ul>
          @for (x of d['evidence'] ?? []; track $index) {
            <li>{{ x }}</li>
          } @empty {
            <li>Aucune preuve textuelle détaillée reconnue.</li>
          }
        </ul>
        <h3>Améliorations proposées</h3>
        @if (d['declaredMatches']?.length) {
          <p class="hint">
            Compétences déclarées dans le profil (à vérifier avant de les introduire dans le CV) :
            {{ d['declaredMatches'].join(', ') }}
          </p>
        }
        <ul>
          @for (x of d['advice']; track $index) {
            <li>{{ x }}</li>
          }
        </ul>
      </div>
      <label class="field"
        >Brouillon de CV à relire<textarea class="profile-editor" [readonly]="!open()" [(ngModel)]="text"></textarea>
      </label>
      @if (d['aiProposal']) {
        <div class="subsection">
          <h3>Proposition {{ d['aiProvider'] || 'OpenAI' }} séparée</h3>
          <div jpNotice="warn">
            Vérifie les dates, les compétences, les diplômes et les expériences avant d’utiliser cette reformulation.
          </div>
          <textarea class="profile-editor" readonly aria-label="Proposition">{{ d['aiProposal'] }}</textarea>
          @if (open() && !d['stale']) {
            <button class="btn" [jpAct]="useProposal">Copier la proposition dans le brouillon</button>
          }
        </div>
      }
      <p class="hint">
        Le brouillon reste séparé du CV source. Enregistre une version uniquement après avoir vérifié tes compétences,
        expériences et dates.
      </p>
      <div class="actions">
        @if (open()) {
          @if (store.aiReady() && !d['stale']) {
            <button class="btn" [jpAct]="rewrite">
              {{ store.localInference() ? 'Optimiser avec Ollama' : 'Reformuler avec OpenAI' }}
            </button>
          }
          <button class="btn primary" [jpAct]="approve">Valider comme version CV</button>
          <button class="btn danger" [jpAct]="dismiss">Écarter</button>
        }
        <button class="btn" [jpAct]="() => files.pdf('CV_' + d['company'], text())">Télécharger PDF</button>
        <button class="btn" type="button" (click)="ui.dismiss()">Fermer</button>
      </div>
    </div>
  `,
})
export class AgentDraft {
  readonly draft = input.required<Payload>();
  readonly done = input<() => unknown>(() => null);
  private readonly api = inject(Api);
  protected readonly ui = inject(Ui);
  protected readonly files = inject(Files);
  protected readonly store = inject(Store);
  protected readonly text = linkedSignal<string>(() => this.draft()['text']);
  protected readonly open = computed(() => this.draft()['status'] === 'à vérifier');
  private readonly path = computed(() => '/api/agents/drafts/' + encodeURIComponent(this.draft()['id']));

  protected readonly useProposal = (): void => {
    if (this.ui.confirm('Copier la proposition IA dans le brouillon modifiable ? Le CV source ne change pas.')) {
      this.text.set(this.draft()['aiProposal']);
    }
  };
  protected readonly rewrite = async (): Promise<void> => {
    const question = this.store.localInference()
      ? 'Sélectionner localement les extraits pertinents avec Ollama ? Le CV source est conservé.'
      : 'Envoyer le CV source et l’offre à OpenAI pour reformuler ce brouillon ? L’appel peut être facturé. Le résultat ne sera pas enregistré sans validation.';
    if (!this.ui.confirm(question)) return;
    const r = await this.api.post(this.path() + '/rewrite', { confirm: true });
    this.text.set(r['text']);
    this.ui.toast(r['warning']);
  };
  protected readonly approve = async (): Promise<void> => {
    const stale = this.draft()['stale'];
    const question = stale
      ? 'Les données source ont changé. Confirme avoir vérifié le brouillon avant de le sauvegarder.'
      : 'Confirme que tu as vérifié chaque information, puis enregistre cette version.';
    if (!this.ui.confirm(question)) return;
    await this.api.post(this.path() + '/approve', { confirm: true, acknowledgeStale: stale, text: this.text() });
    await this.finish('CV ciblé enregistré. Aucun envoi effectué.');
  };
  protected readonly dismiss = async (): Promise<void> => {
    if (!this.ui.confirm('Écarter cette proposition sans modifier tes CV ni tes offres ?')) return;
    await this.api.post(this.path() + '/dismiss', { confirm: true });
    await this.finish('Brouillon écarté.');
  };
  private async finish(message: string): Promise<void> {
    this.ui.close();
    await this.store.refresh();
    await this.done()();
    this.ui.toast(message);
  }
}
