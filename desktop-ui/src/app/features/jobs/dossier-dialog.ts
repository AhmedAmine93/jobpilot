import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Api } from '../../core/api';
import { accepted, dossierAuthorization } from '../../core/contracts';
import { Dialogs } from '../../core/dialogs';
import { editable } from '../../core/editable';
import { Files, safeFilename } from '../../core/files';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT, today } from '../../shared/kit';
import { Prediction } from './prediction';
import { Prefill } from './prefill';

export const DOSSIER_STATES: Record<string, [string, string]> = {
  draft: ['À vérifier', 'amber'],
  approved: ['Dossier validé', 'green'],
  sending: ['Envoi en cours', 'amber'],
  accepted: ['Accepté par Outlook', 'green'],
  recorded: ['Dépôt déclaré', 'green'],
  uncertain: ['Envoi incertain', 'rose'],
};

/** Ajoute le contrôle qualité tant que le dossier peut encore changer ou partir. */
export async function withQuality(api: Api, dossier: Payload): Promise<Payload> {
  const pending = ['draft', 'approved'].includes(dossier['state']);
  return { ...dossier, quality: pending ? await api.get('/api/quality', { dossierId: dossier['id'] }) : null };
}

const parseQuestions = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const at = line.indexOf('|');
      return at < 0
        ? { question: line, answer: '' }
        : { question: line.slice(0, at).trim(), answer: line.slice(at + 1).trim() };
    });

@Component({
  selector: 'jp-dossier-dialog',
  imports: [KIT, Prediction, Prefill],
  template: `
    @let d = dossier();
    @let s = d['snapshot'];
    @if (past(); as r) {
      <div [jpDialogHead]="'Révision ' + r['revision']" [desc]="d['company'] + ' · ' + (r['createdAt'] | day)"></div>
      <div class="dialog-body stack">
        <h3>CV</h3>
        <textarea readonly rows="15" aria-label="CV de la révision">{{ r['snapshot'].cv }}</textarea>
        <h3>Lettre</h3>
        <textarea readonly rows="9" aria-label="Lettre de la révision">{{ r['snapshot'].body }}</textarea>
        <h3>Réponses</h3>
        @for (q of r['snapshot'].answers.concat(r['snapshot'].customQuestions); track $index) {
          <p>
            <strong>{{ q.question }}</strong> : {{ q.answer || 'Non renseignée' }}
          </p>
        }
        <button class="btn primary" type="button" (click)="past.set(null)">Retour au dossier</button>
      </div>
    } @else {
      <div
        [jpDialogHead]="s.job.title"
        [desc]="s.job.company + ' · ' + s.profile.label + ' · Révision ' + d['revision']"
      ></div>
      <div class="dialog-body stack">
        <div class="status-row">
          <span class="pill" [class]="state()[1]">{{ state()[0] }}</span>
          <span class="small">Modifié : {{ d['updatedAt'] | day }}</span>
        </div>
        @if (!mine()) {
          <div jpNotice="warn">
            Ce dossier appartient au profil « {{ s.profile.label }} ». Active ce profil pour le modifier ou l’envoyer.
          </div>
          <button class="btn primary" [jpAct]="activate">Activer ce profil</button>
        }
        @if (s.prediction) {
          <jp-prediction [prediction]="s.prediction" />
          @if (mine() && (d['state'] === 'accepted' || d['state'] === 'recorded')) {
            <div jpNotice>
              Apprentissage facultatif : déclare uniquement un résultat réellement constaté. Le silence du recruteur
              n’est pas un échec.
            </div>
            <label class="field"
              >Résultat de la candidature<select
                [jpSelect]="outcomes"
                blank="Sélectionner un résultat"
                [(value)]="outcome"
              ></select>
            </label>
            <button class="btn small-btn" [jpAct]="declareOutcome">Enregistrer le résultat</button>
          }
        }
        @if (mine() && d['pdfSha256'] && !d['stale']) {
          <button class="btn small-btn" [jpAct]="exportZip">Exporter le dossier ZIP privé</button>
        }
        @if (d['quality']; as q) {
          <div class="subsection">
            <h3>Contrôle Qualité</h3>
            <div [jpNotice]="q.verdict === 'blocked' ? 'warn' : ''">
              @switch (q.verdict) {
                @case ('blocked') {
                  Dossier bloqué : aucun envoi possible avant correction ou levée motivée.
                }
                @case ('review') {
                  Points à relire avant l’envoi.
                }
                @default {
                  Aucune anomalie détectée. Ce contrôle ne remplace pas ta relecture.
                }
              }
            </div>
            @for (f of q.findings; track f.key) {
              <div
                [jpRow]="f.label"
                [detail]="f.evidence + (f.resolution ? ' · Levée par toi : ' + f.resolution.reason : '')"
              >
                @if (mine() && f.severity === 'critical' && f.resolvable && !f.resolution) {
                  <button class="btn small-btn" [jpAct]="() => lift(f.key)">Lever avec un motif</button>
                }
              </div>
            }
            @if (q.positions.disagreement) {
              <div jpNotice="warn">Les agents ne sont pas d’accord : {{ positions(q) }}. C’est toi qui tranches.</div>
            }
          </div>
        }
        @if (d['blocked']) {
          <div jpNotice="warn">{{ d['blocked'] }}</div>
        }
        @if (d['stale']) {
          <div jpNotice="warn">
            Les informations de l’offre ou du profil ont changé. Régénère avant toute nouvelle validation ou tout envoi.
          </div>
        }
        @if (d['proof']; as p) {
          <div [jpNotice]="d['state'] === 'uncertain' ? 'warn' : ''">
            {{ proofs[p.state] ?? 'État incertain : ' }}{{ p.reference }}
          </div>
        }
        <div class="details">
          <div class="detail">
            <small>Index CV (indicatif)</small><strong>{{ s.analysis.index }} / 100</strong>
          </div>
          <div class="detail">
            <small>Compétences du CV reconnues</small
            ><strong>{{ s.analysis.matched.join(', ') || 'Aucune identifiée' }}</strong>
          </div>
          <div class="detail">
            <small>Écarts à vérifier</small><strong>{{ s.analysis.gaps.join(', ') || 'Aucun identifié' }}</strong>
          </div>
        </div>
        <div class="subsection">
          <h3>CV du dossier</h3>
          <label class="field"
            >Texte exact<textarea rows="14" maxlength="60000" [readonly]="!open()" [(ngModel)]="form().cv"></textarea>
          </label>
        </div>
        <div class="subsection">
          <h3>Lettre / courriel</h3>
          <label class="field"
            >Destinataire (uniquement si envoi par courriel)<input
              type="email"
              maxlength="250"
              [readonly]="!open()"
              [(ngModel)]="form().recipient"
          /></label>
          <label class="field">Objet<input maxlength="300" [readonly]="!open()" [(ngModel)]="form().subject" /></label>
          <label class="field"
            >Message<textarea rows="9" maxlength="15000" [readonly]="!open()" [(ngModel)]="form().body"></textarea>
          </label>
        </div>
        <div class="subsection">
          <h3>Réponses aux formulaires</h3>
          <p class="hint">
            Les blancs sont des informations inconnues. Complète seulement les faits que tu peux confirmer. Les
            questions complémentaires sont obligatoires pour ce dossier.
          </p>
          @for (q of s.answers; track q.id) {
            <label class="field"
              >{{ q.question }}{{ q.required ? ' *' : '' }}
              <textarea rows="2" maxlength="4000" [readonly]="!open()" [(ngModel)]="form().answers[q.id]"></textarea>
              <span class="hint">{{ q.source }}</span>
            </label>
          }
          <label class="field"
            >Questions complémentaires (une ligne : question | réponse)
            <textarea rows="5" maxlength="86000" [readonly]="!open()" [(ngModel)]="form().custom"></textarea>
          </label>
        </div>
        @if (open()) {
          <div jpNotice>
            Enregistre les corrections avant de valider. La validation crée une version CV et un PDF figé, mais ne
            transmet rien.
          </div>
          <jp-conflict [form]="form" />
          <div class="actions"><button class="btn primary" [jpAct]="save">Enregistrer une révision</button></div>
          <label class="check"
            ><input type="checkbox" [(ngModel)]="reviewed" /> J’ai vérifié le CV, la lettre et toutes les réponses
            obligatoires.</label
          >
          <button class="btn primary" [jpAct]="approve">Valider cette révision</button>
        }
        @if (mine() && (d['state'] === 'draft' || d['state'] === 'approved')) {
          <div class="actions">
            @if (d['state'] === 'approved' && !d['stale']) {
              <button class="btn" [jpAct]="reopen">Réouvrir pour corriger</button>
            }
            <button class="btn danger" [jpAct]="regenerate">Régénérer depuis le profil</button>
          </div>
        }
        @if (d['pdfSha256']) {
          <div class="subsection">
            <h3>Dossier validé</h3>
            <div class="actions">
              <a class="btn" download [href]="path() + '/pdf'">Télécharger le CV PDF</a>
              <button class="btn" [jpAct]="exportJson">Exporter les réponses et le dossier (JSON)</button>
              <button class="btn" [jpAct]="() => ui.copy(s.body, 'Lettre copiée.')">Copier la lettre</button>
              @if (s.job.url) {
                <a class="btn" target="_blank" rel="noopener noreferrer" [href]="s.job.url | safe"
                  >Ouvrir l’annonce originale</a
                >
              }
            </div>
            <p class="hint">
              Export privé ; il contient des informations de candidature. Ne le partage pas sur GitHub.
            </p>
          </div>
        }
        @if (mine() && d['state'] === 'approved') {
          <div class="subsection">
            <h3>Envoi Outlook</h3>
            <p class="hint">
              L’autorisation sera liée à cette révision, au PDF, au destinataire et au compte connecté. Une autre
              confirmation est nécessaire ; aucun rejeu automatique.
            </p>
            @if (d['canSend']) {
              <button class="btn primary" [jpAct]="send">Vérifier et autoriser l’envoi</button>
            } @else {
              <div jpNotice>
                Pour envoyer, configure Outlook Mail.Send, complète le destinataire et valide à nouveau le dossier si
                nécessaire.
              </div>
            }
          </div>
        }
        @if (mine() && d['state'] === 'approved' && !d['stale']) {
          <jp-prefill [path]="path()" [offer]="s.job.url" />
        }
        @if (mine() && (d['state'] === 'approved' || d['state'] === 'uncertain')) {
          <div class="subsection">
            <h3>
              {{ d['state'] === 'uncertain' ? 'Réconcilier la tentative incertaine' : 'Enregistrer un dépôt effectué' }}
            </h3>
            <p class="hint">
              À utiliser seulement après avoir réellement vérifié le dépôt ou l’envoi. Ceci est une déclaration, pas une
              preuve vérifiée par JobPilot.
            </p>
            <label class="field">Canal<select [jpSelect]="channels()" [(value)]="deposit.channel"></select></label>
            <label class="field">Date de dépôt<input type="date" [(ngModel)]="deposit.date" /></label>
            <label class="field"
              >Référence / description de la confirmation<textarea
                rows="3"
                maxlength="1000"
                [(ngModel)]="deposit.reference"
              ></textarea>
            </label>
            <button class="btn primary" [jpAct]="record">Déclarer la candidature déposée</button>
          </div>
        }
        <div class="subsection">
          <h3>Historique des révisions</h3>
          @for (r of d['history']; track r.revision) {
            <div class="task-card">
              <span>Révision {{ r.revision }} · {{ r.created_at | day }}</span>
              <button class="btn small-btn" [jpAct]="() => consult(r.revision)">Consulter</button>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class DossierDialog {
  readonly initial = input.required<Payload>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly files = inject(Files);
  private readonly dialogs = inject(Dialogs);
  protected readonly ui = inject(Ui);

  protected readonly dossier = linkedSignal(() => this.initial());
  protected readonly past = signal<Payload | null>(null);
  protected readonly reviewed = signal(false);
  protected readonly outcome = signal('');
  protected readonly deposit = { channel: 'portal', date: today(), reference: '' };
  protected readonly outcomes = [
    ['interview', 'Invitation à un entretien reçue'],
    ['rejected_before_interview', 'Refus explicite avant entretien'],
    ['withdraw', 'Retirer ce résultat de l’apprentissage'],
  ] as const;
  protected readonly proofs: Record<string, string> = {
    declared_by_candidate: 'Déclaration du candidat (non vérifiée) : ',
    accepted_by_provider: 'Acceptation Outlook : ',
  };

  protected readonly state = computed(() => DOSSIER_STATES[this.dossier()['state']] ?? [this.dossier()['state'], '']);
  protected readonly mine = computed(() => this.dossier()['profileId'] === this.store.profile().id);
  protected readonly open = computed(
    () => this.mine() && this.dossier()['state'] === 'draft' && !this.dossier()['stale'],
  );
  protected readonly path = computed(() => '/api/applications/' + encodeURIComponent(this.dossier()['id']));
  protected readonly channels = computed(() =>
    this.dossier()['state'] === 'uncertain'
      ? ([['email', 'Courriel']] as const)
      : ([
          ['portal', 'Portail emploi'],
          ['email', 'Courriel'],
          ['other', 'Autre canal autorisé'],
        ] as const),
  );
  protected readonly form = editable(() => {
    const s = this.dossier()['snapshot'];
    return {
      cv: s.cv as string,
      recipient: (s.recipient || '') as string,
      subject: s.subject as string,
      body: s.body as string,
      answers: Object.fromEntries(s.answers.map((q: Payload) => [q['id'], q['answer'] || ''])),
      custom: s.customQuestions
        .map((q: Payload) => q['question'] + ' | ' + q['answer'].replace(/\r?\n/g, ' '))
        .join('\n') as string,
    };
  });
  private expected(): Payload {
    return { expectedRevision: this.dossier()['revision'], digest: this.dossier()['digest'] };
  }
  protected positions(quality: Payload): string {
    return quality['positions'].rows.map((r: Payload) => r['role'] + ' ' + r['stance']).join(', ');
  }
  private async show(saved: Payload): Promise<void> {
    await this.store.refresh();
    this.reviewed.set(false);
    this.dossier.set(await withQuality(this.api, saved));
  }

  protected readonly activate = async (): Promise<void> => {
    await this.store.activateProfile(this.dossier()['profileId']);
    await this.dialogs.dossier(this.dossier()['id']);
  };
  protected readonly save = async (): Promise<void> => {
    const trim = (record: Record<string, string>) =>
      Object.fromEntries(Object.entries(record).map(([k, v]) => [k, v.trim()]));
    const saved = await this.form.save((f) =>
      this.api.patch(this.path(), {
        ...this.expected(),
        ...trim({ cv: f.cv, recipient: f.recipient, subject: f.subject, body: f.body }),
        answers: trim(f.answers),
        customQuestions: parseQuestions(f.custom),
      }),
    );
    await this.show(saved);
    this.ui.toast('Révision enregistrée.');
  };
  protected readonly approve = async (): Promise<void> => {
    if (this.form.changed()) throw new Error('Enregistre d’abord les modifications.');
    if (!this.reviewed()) throw new Error('Confirme la vérification des faits.');
    if (!this.ui.confirm('Valider cette version du dossier ? Aucun envoi ne sera effectué.')) return;
    await this.show(
      await this.api.post(this.path() + '/approve', { ...this.expected(), confirm: true, factsReviewed: true }),
    );
    this.ui.toast('Dossier validé.');
  };
  protected readonly reopen = async (): Promise<void> => {
    if (!this.ui.confirm('Réouvrir le dossier ? L’autorisation précédente sera annulée.')) return;
    await this.show(await this.api.post(this.path() + '/reopen', { ...this.expected(), confirm: true }));
  };
  protected readonly regenerate = async (): Promise<void> => {
    const question =
      'Régénérer depuis les données actuelles ? Les anciennes révisions restent consultables ; les réponses sont à relire.';
    if (!this.ui.confirm(question)) return;
    await this.show(await this.api.post(this.path() + '/regenerate', { ...this.expected(), confirm: true }));
  };
  protected readonly record = async (): Promise<void> => {
    if (
      !this.ui.confirm(
        'Confirme avoir réellement vérifié le dépôt ou l’envoi. JobPilot l’enregistre comme déclaration personnelle.',
      )
    )
      return;
    const channel = this.dossier()['state'] === 'uncertain' ? 'email' : this.deposit.channel;
    await this.show(
      await this.api.post(this.path() + '/record', { ...this.expected(), confirm: true, ...this.deposit, channel }),
    );
    this.ui.toast('Dépôt déclaré.');
  };
  protected readonly declareOutcome = async (): Promise<void> => {
    if (!this.outcome()) throw new Error('Sélectionne un résultat réel ou son retrait.');
    if (!this.ui.confirm('Confirme ce résultat réel ou son retrait de l’apprentissage local.')) return;
    const body = { ...this.expected(), profileId: this.dossier()['profileId'], outcome: this.outcome(), confirm: true };
    await this.api.post(this.path() + '/outcome', body);
    this.ui.toast('Apprentissage local mis à jour.');
  };
  protected readonly send = async (): Promise<void> => {
    const request = this.api.post(this.path() + '/authorize', { ...this.expected(), confirm: true });
    const a = dossierAuthorization(await request);
    const question = `Envoyer une seule fois depuis ${a.accountLabel} à ${a.recipient} ? Objet : ${a.subject}. CV PDF validé joint. Aucun réessai automatique.`;
    if (!this.ui.confirm(question)) return;
    const body = { authorizationId: a.authorizationId, digest: a.digest, confirm: true };
    const result = await this.api.post(this.path() + '/send', body);
    await this.show(result);
    const sent = accepted(result);
    this.ui.toast(sent ? 'Envoi accepté par Outlook.' : 'Envoi incertain : vérifie les éléments envoyés.', !sent);
  };
  protected async lift(finding: string): Promise<void> {
    const reason = this.ui.prompt('Pourquoi cette anomalie n’en est pas une ? (10 caractères minimum)');
    if (!reason) return;
    const d = this.dossier();
    await this.api.post('/api/quality/resolve', {
      dossierId: d['id'],
      expectedRevision: d['revision'],
      finding,
      reason,
      confirm: true,
    });
    await this.show(await this.api.get(this.path()));
  }
  protected readonly exportJson = (): void =>
    this.files.json('Dossier_JobPilot_' + safeFilename(this.dossier()['company']) + '.json', this.dossier());
  protected readonly exportZip = async (): Promise<void> => {
    const links = this.ui.prompt('Liens HTTPS de portfolio à inclure (un par ligne, facultatif)');
    if (links === null || !this.ui.confirm('Exporter le dossier approuvé dans une archive privée ?')) return;
    const body = {
      id: this.dossier()['id'],
      ...this.expected(),
      links: links.split(/\r?\n/).filter(Boolean),
      confirm: true,
    };
    this.files.save('dossier-jobpilot-prive.zip', await this.api.blob('/api/workshop/dossier-zip', body));
  };
  protected async consult(revision: number): Promise<void> {
    this.past.set(await this.api.get(this.path() + '/history', { revision }));
  }
}
