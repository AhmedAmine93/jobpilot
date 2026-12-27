import { Component, inject, input } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';
import { WorkshopEvidence } from './workshop-evidence';
import { WorkshopImports } from './workshop-imports';
import { WorkshopPrivacy } from './workshop-privacy';

/** Suivi : candidatures spontanées, échéances, relances et notes. */
@Component({
  selector: 'jp-workshop-followup',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    @let ws = workspace();
    <section jpPanel="Candidatures spontanées">
      <div jpNotice>
        Brouillons individuels, cinq par jour au maximum ; aucune recherche d’adresses ou envoi automatique.
      </div>
      <div class="split">
        <label class="field">Entreprise<input [(ngModel)]="contact.company" /></label>
        <label class="field">Métier ciblé<input [(ngModel)]="contact.role" /></label>
        <label class="field">Contact professionnel autorisé<input type="email" [(ngModel)]="contact.contact" /></label>
        <label class="field">Page officielle<input type="url" [(ngModel)]="contact.url" /></label>
      </div>
      <label class="field"
        >Raison de la prise de contact<textarea rows="4" [(ngModel)]="contact.reason"></textarea>
      </label>
      <button class="btn primary" [jpAct]="prepareContact">Préparer un brouillon</button>
      @for (d of ws['spontaneous']; track $index) {
        <details>
          <summary>{{ d.payload.company }} · {{ d.payload.role }}</summary>
          <p>{{ d.payload.subject }}</p>
          <pre class="wrap">{{ d.payload.body }}</pre>
        </details>
      }
    </section>
    <section jpPanel="Échéances et relances">
      <div class="filter-row">
        <label class="field">Type<select [jpSelect]="kinds" [(value)]="deadline.kind"></select></label>
        <label class="field">Intitulé<input [(ngModel)]="deadline.label" /></label>
        <label class="field">Date<input type="date" [(ngModel)]="deadline.due" /></label>
        <button class="btn primary" [jpAct]="addDeadline">Ajouter une échéance</button>
      </div>
      @for (d of ws['deadlines']; track d.id) {
        <div [jpRow]="d.label" [detail]="d.kind + ' · ' + d.due">
          <button class="btn small-btn" [jpAct]="() => complete(d.id, !d.done)">
            {{ d.done ? 'Rouvrir' : 'Terminer' }}
          </button>
        </div>
      }
      @for (j of ws['followups']; track j.jobId) {
        <div [jpRow]="j.title + ' · ' + j.company" detail="Relance possible">
          <button class="btn small-btn" [jpAct]="() => followUp(j.jobId)">Préparer le brouillon</button>
        </div>
      }
      @for (d of ws['followupDrafts']; track $index) {
        <details>
          <summary>Relance du {{ d.due }}</summary>
          <pre class="wrap"
            >{{ d.payload.subject }}
{{ d.payload.body }}</pre>
        </details>
      }
    </section>
    <section jpPanel="Mémoire contrôlable du profil">
      <div jpNotice>
        Notes factuelles privées, par référence et périmètre. Aucun raisonnement IA ni secret ; les notes ne partent pas
        vers OpenAI.
      </div>
      <label class="field">Note sur ce profil<textarea rows="4" [(ngModel)]="note.note"></textarea></label>
      <label class="field">Source / justificatif<input [(ngModel)]="note.source" /></label>
      <button class="btn" [jpAct]="addNote">Enregistrer une référence</button>
      @for (n of ws['notes']; track n.id) {
        <div [jpRow]="n.payload.note" [detail]="n.payload.source">
          <button class="btn small-btn" [jpAct]="() => removeNote(n.id)">Supprimer</button>
        </div>
      }
    </section>
  `,
})
export class WorkshopFollowup {
  readonly workspace = input.required<Payload>();
  readonly reload = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly kinds = ['entretien', 'formation', 'relance', 'candidature', 'autre'];
  protected contact = { company: '', role: '', contact: '', url: '', reason: '' };
  protected deadline = { kind: 'entretien', label: '', due: '' };
  protected note = { note: '', source: '' };

  private expected(): Payload {
    return { expectedVersion: this.store.profile().version, confirm: true };
  }
  protected readonly prepareContact = async (): Promise<void> => {
    if (!this.ui.confirm('Préparer ce brouillon individuel sans envoi ?')) return;
    await this.api.post('/api/workshop/spontaneous', { ...this.expected(), ...this.contact });
    this.contact = { company: '', role: '', contact: '', url: '', reason: '' };
    await this.reload()();
  };
  protected readonly addDeadline = async (): Promise<void> => {
    await this.api.post('/api/workshop/deadline', this.deadline);
    this.deadline = { kind: 'entretien', label: '', due: '' };
    await this.reload()();
  };
  protected async complete(id: string, done: boolean): Promise<void> {
    await this.api.patch('/api/workshop/deadline', { id, done });
    await this.reload()();
  }
  protected async followUp(jobId: string): Promise<void> {
    if (!this.ui.confirm('Préparer un brouillon local de relance, sans envoi ?')) return;
    await this.api.post('/api/workshop/followup', { ...this.expected(), jobId });
    await this.reload()();
  }
  protected readonly addNote = async (): Promise<void> => {
    await this.api.post('/api/workshop/note', { kind: 'profile', ...this.note });
    this.note = { note: '', source: '' };
    await this.reload()();
  };
  protected async removeNote(id: string): Promise<void> {
    if (!this.ui.confirm('Supprimer définitivement la note locale ?')) return;
    await this.api.delete('/api/workshop/note', { id, confirm: true });
    await this.reload()();
  }
}

/** Limites de ressources et d'appels des agents. */
@Component({
  selector: 'jp-workshop-budget',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    @let r = resource();
    <section jpPanel="Budgets et ressources des agents">
      <div jpNotice>{{ r['note'] }}</div>
      <p>RAM libre : {{ r['pressure'].freeMiB }} Mio · charge CPU/cœur : {{ r['pressure'].loadPerCore }}</p>
      <p>
        Disque libre : {{ r['pressure'].disk?.freeMiB ?? 'non mesuré' }} Mio · données :
        {{ r['pressure'].disk?.dataMiB ?? 'non mesuré' }} Mio
      </p>
      <p>{{ r['pressure'].reasons.join(' · ') || 'Pas de pression détectée.' }}</p>
      <div class="split">
        <label class="field"
          >RAM libre minimale (Mio)<input type="number" [(ngModel)]="form().minAvailableMiB"
        /></label>
        <label class="field"
          >Charge CPU maximale par cœur<input type="number" step="any" [(ngModel)]="form().maxLoadPerCore"
        /></label>
        <label class="field">Appels Ollama quotidiens<input type="number" [(ngModel)]="form().localCalls" /></label>
        <label class="field"
          >Appels OpenAI quotidiens (0 = bloqué)<input type="number" [(ngModel)]="form().cloudCalls"
        /></label>
        <label class="field"
          >Réserve estimée quotidienne de jetons OpenAI<input type="number" [(ngModel)]="form().cloudEstimatedTokens"
        /></label>
        <label class="field"
          >Disque libre minimal (Mio)<input type="number" [(ngModel)]="form().minFreeDiskMiB"
        /></label>
        <label class="field"
          >Taille maximale des données (Mio)<input type="number" [(ngModel)]="form().maxDataMiB"
        /></label>
        <label class="field"
          >Envois par jour, tous canaux (0 = bloqué)<input type="number" [(ngModel)]="form().sendsPerDay"
        /></label>
        <label class="field"
          >Tâches d’agents par jour et par profil<input type="number" [(ngModel)]="form().tasksPerDay"
        /></label>
        <label class="field"
          >Appels externes par jour et par service (0 = bloqué)<input type="number" [(ngModel)]="form().externalPerDay"
        /></label>
      </div>
      <label class="check"
        ><input type="checkbox" [(ngModel)]="consent" /> J’autorise explicitement une augmentation éventuelle des
        limites cloud.</label
      >
      <jp-conflict [form]="form" />
      <button class="btn primary" [jpAct]="save">Enregistrer les limites</button>
      @for (s of r['stats']; track s.provider) {
        <p>
          {{ s.provider }} : {{ s.calls }} appels · {{ s.reservedTokens ?? 0 }} réservés ·
          {{ s.reportedTokens ?? 'non mesuré' }} déclarés
        </p>
      }
      <button class="btn small-btn" jpNav="settings">Diagnostic des runtimes</button>
    </section>
  `,
})
export class WorkshopBudget {
  readonly resource = input.required<Payload>();
  readonly reload = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  protected consent = false;
  protected readonly form = editable(() => {
    const s = this.resource()['settings'];
    return {
      minAvailableMiB: s.minAvailableMiB as number,
      maxLoadPerCore: s.maxLoadPerCore as number,
      localCalls: s.localCalls as number,
      cloudCalls: s.cloudCalls as number,
      cloudEstimatedTokens: s.cloudEstimatedTokens as number,
      minFreeDiskMiB: s.minFreeDiskMiB as number,
      maxDataMiB: s.maxDataMiB as number,
      sendsPerDay: s.sendsPerDay as number,
      tasksPerDay: s.tasksPerDay as number,
      externalPerDay: s.externalPerDay as number,
    };
  });
  protected readonly save = async (): Promise<void> => {
    await this.form.save((f) =>
      this.api.post('/api/workshop/resources', { confirm: true, cloudConsent: this.consent, ...f }),
    );
    this.consent = false;
    await this.reload()();
  };
}

@Component({
  selector: 'jp-workshop',
  imports: [KIT, WorkshopImports, WorkshopEvidence, WorkshopFollowup, WorkshopBudget, WorkshopPrivacy],
  template: `
    <div jpHead="Atelier carrière" desc="Imports, preuves, candidatures assistées, suivi et confidentialité.">
      <button class="btn" [jpAct]="reload">Actualiser</button>
    </div>
    @if (page.value(); as w) {
      <section jpPanel="Connecteurs et autorisations">
        <div jpNotice>Gmail, Outlook et IMAP sont configurés dans Paramètres. Aucun secret n’est affiché ici.</div>
        <p>
          Outlook : {{ store.data()['outlook'].connected ? 'Connecté' : 'Non connecté' }} · Gmail :
          {{ store.data()['gmail']?.connected ? 'Connecté' : 'Non connecté' }} · IMAP :
          {{ store.data()['imap']?.configured ? 'Configuré' : 'Non configuré' }}
        </p>
        <div class="actions">
          <button class="btn small-btn" jpNav="settings">Configurer les fournisseurs</button>
          <button class="btn small-btn" jpNav="mail">Consulter la messagerie</button>
          <button class="btn small-btn" jpNav="agents">Choisir les agents</button>
        </div>
      </section>
      <section jpPanel="Sources emploi">
        @for (s of w['sourceRegistry']; track s.name) {
          <div [jpRow]="s.name" [detail]="s.methods.join(' · ')">
            <p more class="hint">
              {{ s.status }}
              @if (s.clause) {
                <br />{{ s.clause }}
              }
              @if (s.terms) {
                <br /><a target="_blank" rel="noopener noreferrer" [href]="s.terms | safe"
                  >Conditions de {{ s.name }}, lues le {{ s.checked | day }}</a
                >
              }
            </p>
            @if (s.url) {
              <a class="btn small-btn" target="_blank" rel="noopener noreferrer" [href]="s.url | safe">Ouvrir</a>
            }
          </div>
        }
        <div jpNotice>
          L’extension navigateur est disponible dans extension/ : installation développeur volontaire. Aucun dépôt
          automatique.
        </div>
      </section>
      <jp-workshop-imports [reload]="reload" />
      <jp-workshop-evidence [reference]="w['skillReference']" [reload]="reload" />
      <jp-workshop-followup [workspace]="w['workspace']" [reload]="reload" />
      <jp-workshop-budget [resource]="w['resource']" [reload]="reload" />
      <jp-workshop-privacy [privacy]="w['privacy']" [reload]="reload" />
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Workshop {
  private readonly api = inject(Api);
  protected readonly store = inject(Store);
  protected readonly page = live(() => this.api.get('/api/workshop'));
  protected readonly reload = async (): Promise<void> => {
    await this.store.refresh();
    await this.page.reload();
  };
}
