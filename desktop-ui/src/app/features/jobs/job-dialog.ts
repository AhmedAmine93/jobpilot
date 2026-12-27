import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { CATEGORIES, STATUSES } from '../../../../../public/core.mjs';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { Drafts } from '../../core/drafts';
import { editable } from '../../core/editable';
import { chosen, Files, safeFilename } from '../../core/files';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { Changes } from '../../shared/changes';
import { KIT } from '../../shared/kit';
import { OfferHealth, OfferOrigin } from './offer-parts';

type Kind = 'candidature' | 'relance';
const compose = (letter: Payload, kind: Kind, to: string) => ({
  subject: letter['subject'] as string,
  body: letter['body'] as string,
  kind,
  to,
  versionId: '',
  sendId: crypto.randomUUID() as string,
});

@Component({
  selector: 'jp-job-dialog',
  imports: [KIT, Changes, OfferHealth, OfferOrigin],
  template: `
    @let j = job();
    @let a = analysis();
    <div [jpDialogHead]="j.title" [desc]="j.company + ' · ' + j.location">
      <div above class="chips">
        <span class="pill blue">{{ j.category }}</span> <span [jpStatus]="j.status"></span>
      </div>
      <div class="tabbar" role="tablist">
        @for (t of tabs; track t[0]) {
          <button
            type="button"
            role="tab"
            [class.active]="tab() === t[0]"
            [attr.aria-selected]="tab() === t[0]"
            (click)="tab.set(t[0])"
          >
            {{ t[1] }}
          </button>
        }
      </div>
    </div>
    <div class="dialog-body">
      @switch (tab()) {
        @case ('overview') {
          <div class="details">
            @for (d of facts(); track d[0]) {
              <div class="detail">
                <small>{{ d[0] }}</small><strong>{{ d[1] || 'Non indiqué' }}</strong>
              </div>
            }
          </div>
          <jp-offer-origin [offer]="j" />
          <jp-offer-health [job]="j" />
          <div class="link-block">
            <a [jpOffer]="j"></a>
            <button class="btn" [jpNav]="'negotiation'" [jpQuery]="{ offre: j.id }">Enregistrer une proposition</button>
            <button class="btn primary" [jpNav]="'interviews'" [jpQuery]="{ offre: j.id }">
              Préparer un entretien
            </button>
            <button class="btn" [jpAct]="() => store.updateJob(j.id, { favorite: !j.favorite })">
              {{ j.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris' }}
            </button>
          </div>
          <p class="hint">{{ j.availability }}{{ linkHint() }}</p>
          @if (j['previous']) {
            <div jpNotice="warn">Suivi précédent : {{ j['previous'] }}</div>
          }
          <div class="divider"></div>
          <div class="stack">
            <label class="field"
              >Statut de la candidature<select [jpSelect]="statuses" [(value)]="edit().status"></select
            ></label>
            <div class="split">
              <label class="field">Date d’envoi<input type="date" [(ngModel)]="edit().appliedAt" /></label>
              <label class="field">Date de relance<input type="date" [(ngModel)]="edit().nextAction" /></label>
              <label class="field">Date d’entretien<input type="date" [(ngModel)]="edit().interview" /></label>
              <label class="field"
                >Contact recruteur<input type="email" placeholder="email@entreprise.fr" [(ngModel)]="edit().contact"
              /></label>
            </div>
            <label class="field"
              >Points d’adéquation importés<input
                placeholder="Compétences explicites, séparées par des virgules"
                [(ngModel)]="edit().skills"
            /></label>
            <label class="field"
              >Descriptif complet de l’offre (à coller ici)<textarea
                placeholder="Colle le texte de l’annonce pour obtenir une analyse plus précise…"
                [(ngModel)]="edit().description"
              ></textarea>
            </label>
            <label class="field"
              >Notes, conditions à vérifier<textarea
                placeholder="Résultat du contact, interlocuteur, salaire, préparation…"
                [(ngModel)]="edit().notes"
              ></textarea>
            </label>
            <div class="actions">
              <jp-conflict [form]="edit" />
              <button class="btn primary" [jpAct]="save">Enregistrer les modifications</button>
              <button class="btn" [jpAct]="prepare">Préparer cette candidature</button>
            </div>
          </div>
        }
        @case ('cv') {
          @if (a['coverageAssessment']; as c) {
            <div jpNotice>
              Objectif : {{ a['coverageGoal'] }} % des mots-clés reconnus. {{ coverageText(c) }} {{ c.note }}
            </div>
          }
          <div class="subsection">
            <div class="status-row">
              <h3>Profil source</h3>
              <span class="pill blue">{{ a['profileLabel'] || 'CV principal' }}</span>
            </div>
            <p class="hint">
              Compare tes CV ; le meilleur indice reste une indication. Aucun profil n’est changé automatiquement.
            </p>
            <div class="list-grid">
              @for (p of a['profileOptions'] ?? []; track p.id) {
                <div
                  [jpRow]="p.label"
                  [detail]="(p.family || 'Tous métiers') + ' · ' + p.matched + ' en commun · ' + p.gaps + ' à vérifier'"
                >
                  <div class="actions">
                    <span [jpScore]="p.index"></span>
                    @if (best() === p.id) {
                      <span class="pill green">Meilleur indice</span>
                    }
                    @if (p.id === a['profileId']) {
                      <span class="pill blue">Utilisé</span>
                    } @else {
                      <button class="btn small-btn" [jpAct]="() => useProfile(p.id)">Utiliser</button>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
          <div class="subsection">
            <div class="status-row">
              <h3>Indice de compatibilité</h3>
              <span [jpScore]="a['index']"></span>
            </div>
            <div [jpMeter]="a['index']"></div>
            <p class="hint">
              {{ a['coverage'] ?? 0 }}% des mots-clés reconnus dans le CV source · objectif 90 % si les compétences sont
              justifiées · {{ a['matched'].length }} compétence(s) reconnue(s) en commun · {{ a['gaps'].length }} à
              vérifier.
              {{ a['limited'] ? 'Analyse limitée au résumé importé.' : 'Analyse du descriptif ajouté.' }} Indice
              indicatif, pas une probabilité.
            </p>
          </div>
          <div class="subsection">
            <h3>Compétences correspondantes</h3>
            <div class="chips">
              @for (s of a['matched']; track s) {
                <span class="pill green">{{ s }}</span>
              } @empty {
                Aucun mot-clé reconnu.
              }
            </div>
          </div>
          <div class="subsection">
            <h3>Exigences non retrouvées dans le CV</h3>
            <div class="chips">
              @for (s of a['gaps']; track s) {
                <span class="pill amber">{{ s }}</span>
              } @empty {
                Aucun écart identifié par le moteur local.
              }
            </div>
          </div>
          <div class="subsection">
            <h3>Preuves du CV à mettre en avant</h3>
            <ul>
              @for (s of a['evidence']; track $index) {
                <li>{{ s }}</li>
              }
            </ul>
          </div>
          <div class="subsection">
            <h3>Améliorations proposées</h3>
            <ul>
              @for (s of a['advice']; track $index) {
                <li>{{ s }}</li>
              }
            </ul>
          </div>
          <div class="section">
            <h3>CV ciblé modifiable</h3>
            <textarea class="profile-editor" aria-label="CV ciblé" [(ngModel)]="draft"></textarea>
            <p class="hint">
              La version locale ajoute une synthèse ciblée au CV source. Elle ne modifie pas les dates ni les
              expériences. Relis et corrige avant envoi.
            </p>
            @if (mine()) {
              <jp-changes [before]="store.profile().cv" [after]="draft()" />
            } @else {
              <div jpNotice="warn">
                Tu compares avec « {{ a['profileLabel'] }} », qui n’est pas le profil actif. Active-le pour enregistrer
                une version, préparer un dossier ou utiliser l’IA.
              </div>
            }
            <div class="actions">
              @if (mine()) {
                <button class="btn primary" [jpAct]="saveVersion">Enregistrer cette version</button>
              } @else {
                <button class="btn primary" [jpAct]="activate">Activer ce profil</button>
              }
              <button class="btn" [jpAct]="() => files.save(cvName() + '.txt', draft())">Télécharger TXT</button>
              <button class="btn" [jpAct]="() => files.pdf(cvName(), draft())">Télécharger PDF</button>
              <button class="btn" [jpAct]="() => files.print(draft())">Imprimer</button>
            </div>
          </div>
          <div class="subsection">
            <h3>Analyse IA avancée</h3>
            <p class="hint">
              @if (store.localInference()) {
                Ollama sélectionne les extraits existants sans inventer de faits ; lettre et analyse restent locales.
              } @else if (store.data()['ai'].configured) {
                Chaque appel cloud nécessite ton consentement.
              } @else {
                Configure Ollama dans Agents IA ou une clé API dans Paramètres.
              }
            </p>
            <div class="actions">
              <button class="btn" [disabled]="!store.aiReady() || !mine()" [jpAct]="() => generate('analysis')">
                Analyse IA
              </button>
              <button class="btn" [disabled]="!store.aiReady() || !mine()" [jpAct]="() => generate('cv')">
                CV IA ciblé
              </button>
              <button class="btn ghost" jpNav="settings">Configurer</button>
            </div>
            @if (aiText()) {
              <div class="mail-text">{{ aiText() }}</div>
            }
          </div>
        }
        @case ('apply') {
          @let mail = message();
          <div class="subsection">
            <h3>Dossier de candidature versionné</h3>
            <p class="hint">
              Prépare le CV, la lettre et les réponses ; valide sur le PC ou le compagnon. Le dossier centralise la
              preuve de dépôt et évite un nouvel envoi initial.
            </p>
            <button class="btn primary" [jpAct]="() => dialogs.startDossier(j.id, a['profileId'])">
              {{ store.dossierOf(j.id) ? 'Ouvrir le dossier' : 'Préparer un dossier' }}
            </button>
          </div>
          <div jpNotice>
            Les portails d’emploi exigent souvent un compte et une validation. Ouvre l’annonce et confirme l’envoi
            seulement après l’avoir réalisée. Aucun formulaire externe n’est soumis automatiquement.
          </div>
          <div class="actions section">
            <a [jpOffer]="j"></a>
            <button class="btn primary" [jpAct]="confirmApplied">Marquer envoyée après dépôt</button>
          </div>
          <div class="subsection">
            <h3>Courriel personnalisé</h3>
            <p class="hint">Modifie le brouillon, confirme le destinataire et ajoute ton CV si nécessaire.</p>
            <div class="actions">
              <button
                class="btn"
                type="button"
                [class.primary]="mail.kind === 'candidature'"
                (click)="switchLetter('candidature')"
              >
                Candidature
              </button>
              <button
                class="btn"
                type="button"
                [class.primary]="mail.kind === 'relance'"
                (click)="switchLetter('relance')"
              >
                Relance
              </button>
              <button class="btn" [disabled]="!store.aiReady() || !mine()" [jpAct]="() => generate('letter')">
                Lettre IA
              </button>
            </div>
            <div class="stack">
              <label class="field"
                >Destinataire<input type="email" placeholder="Adresse du recruteur" [(ngModel)]="mail.to"
              /></label>
              <label class="field">Objet<input [(ngModel)]="mail.subject" /></label>
              <label class="field">Message<textarea rows="10" [(ngModel)]="mail.body"></textarea></label>
              <label class="field"
                >CV enregistré à joindre (PDF)<select
                  [jpSelect]="versions()"
                  blank="Aucun CV enregistré joint"
                  [(value)]="mail.versionId"
                ></select>
              </label>
              <div class="actions">
                <button class="btn small-btn" [jpAct]="previewVersion">Télécharger pour vérifier</button>
              </div>
              <p class="hint">
                Une version enregistrée de cette offre sera convertie en PDF à l’envoi. Tu peux aussi joindre un fichier
                à la place.
              </p>
              <label class="field"
                >Ou pièce jointe manuelle (PDF / DOCX / TXT, max. 3 Mo)<input
                  type="file"
                  accept=".pdf,.docx,.txt"
                  (change)="attachment.set(chosen($event))"
              /></label>
              <label class="check"
                ><input type="checkbox" [(ngModel)]="confirmed" /> Je confirme que le destinataire, le message et la
                pièce jointe sont exacts et j’autorise cet envoi.</label
              >
              <div class="actions">
                <button class="btn" [jpAct]="() => ui.copy(mail.subject + '\\n\\n' + mail.body, 'Message copié.')">
                  Copier le message
                </button>
                <button class="btn" [jpAct]="mailto">Ouvrir dans mon client mail</button>
                <button class="btn primary" [disabled]="!canSend()" [jpAct]="send">Envoyer avec Outlook</button>
              </div>
              @if (!canSend()) {
                <p class="hint">
                  Envoi Outlook indisponible : connecte le compte et autorise Mail.Send dans Paramètres. Le client mail
                  externe reste utilisable.
                </p>
              }
            </div>
          </div>
        }
        @case ('history') {
          <div class="list-grid">
            @for (e of history(); track $index) {
              <div [jpRow]="e['detail']" [detail]="e['kind']">
                <small>{{ e['created'] | day }}</small>
              </div>
            } @empty {
              <div jpEmpty="Aucun événement" desc="Les actions confirmées apparaîtront ici."></div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class JobDialog {
  readonly id = input.required<string>();
  readonly initial = input.required<Payload>();
  readonly start = input('overview');
  private readonly api = inject(Api);
  protected readonly ui = inject(Ui);
  protected readonly files = inject(Files);
  protected readonly store = inject(Store);
  protected readonly dialogs = inject(Dialogs);
  protected readonly statuses = STATUSES;
  protected readonly categories = CATEGORIES;
  protected readonly chosen = chosen;
  protected readonly tabs = [
    ['overview', 'Fiche & suivi'],
    ['cv', 'CV & analyse'],
    ['apply', 'Candidater / relancer'],
    ['history', 'Historique'],
  ] as const;

  protected readonly tab = linkedSignal(() => this.start());
  protected readonly job = computed(() => this.store.job(this.id())!);
  protected readonly analysis = linkedSignal(() => this.initial());
  protected readonly draft = linkedSignal<string>(() => this.initial()['cv']);
  protected readonly message = linkedSignal(
    () => compose(this.initial()['letter'], 'candidature', this.job()['contact'] || ''),
    {
      equal: () => false,
    },
  );
  protected readonly aiText = signal('');
  protected readonly attachment = signal<File | null>(null);
  protected readonly confirmed = signal(false);

  protected readonly edit = editable(() => {
    const j = this.job();
    const text = (key: string): string => j[key] || '';
    return {
      status: j.status,
      appliedAt: text('appliedAt'),
      nextAction: text('nextAction'),
      interview: text('interview'),
      contact: text('contact'),
      description: text('description'),
      skills: text('skills'),
      notes: text('notes'),
    };
  });
  constructor() {
    // Le CV ciblé et le courriel ne sont pas enregistrés tout seuls : on prévient avant de les perdre.
    const drafts = inject(Drafts);
    drafts.track(() => this.draft() !== this.keptDraft());
    drafts.track(() =>
      ['candidature', 'relance'].every((k) => this.message().body !== this.letterOf(k as Kind)['body']),
    );
  }
  private readonly keptDraft = linkedSignal<string>(() => this.initial()['cv']);
  private letterOf(kind: Kind): Payload {
    return this.analysis()[kind === 'candidature' ? 'letter' : 'followup'];
  }

  protected readonly facts = computed(() => {
    const j = this.job();
    return [
      ['Contrat', j['contract']],
      ['Expérience', j['experience']],
      ['Rémunération', j['salary']],
      ['Télétravail', j['remote']],
      ['Horaires', j['hours']],
      ['Source', j['source']],
      ...(j['published'] ? [['Publication', new Date(j['published']).toLocaleDateString('fr-FR')]] : []),
    ];
  });
  protected readonly linkHint = computed(() =>
    this.job()['linkType'] === 'source probable'
      ? ' · Correspondance de lien non confirmée.'
      : this.job()['linkType'] === 'search'
        ? ' · Lien de recherche, pas une annonce vérifiée.'
        : '',
  );
  protected readonly best = computed(
    () => (this.analysis()['profileOptions'] ?? []).find((p: Payload) => p['hasText'])?.id,
  );
  protected readonly history = computed(() => this.store.data().events.filter((e) => e['job_id'] === this.id()));
  protected readonly versions = computed(() =>
    this.store
      .data()
      .versions.filter((v) => v.job_id === this.id() && v.profile_id === this.store.profile().id)
      .map(
        (v) => [v.id, `${v.profile_label} — ${v.label} · ${new Date(v.created).toLocaleDateString('fr-FR')}`] as const,
      ),
  );
  protected readonly canSend = computed(
    () => this.store.data()['outlook'].connected && this.store.data()['outlook'].send,
  );
  protected readonly cvName = computed(() => 'CV_' + safeFilename(this.job().company));

  /** Le CV affiché est celui du profil actif. Sinon c'est une comparaison : elle se lit, et n'écrit rien. */
  protected readonly mine = computed(() => this.analysis()['profileId'] === this.store.profile().id);
  protected readonly activate = async (): Promise<void> => {
    await this.store.activateProfile(this.analysis()['profileId']);
    this.ui.toast('Profil activé.');
  };

  protected coverageText(c: Payload): string {
    return {
      unknown: 'Exigences non reconnues.',
      met: 'Objectif atteint dans le CV source.',
      missing: 'Objectif non atteignable avec les acquis déclarés : ' + c['missing'].join(', ') + '.',
      'review-evidence': 'Acquis déclarés à vérifier avant de les ajouter au CV.',
    }[c['state'] as string]!;
  }
  private analyze(profileId: string): Promise<Payload> {
    return this.api.get('/api/analysis/' + encodeURIComponent(this.id()), { profileId });
  }

  private setDraft(cv: string): void {
    this.draft.set(cv);
    this.keptDraft.set(cv);
  }
  protected readonly save = async (): Promise<void> => {
    await this.edit.save((value, base) => this.store.patchJob(this.id(), value, base));
    await this.store.refresh();
    this.message().to = this.job()['contact'] || '';
    const previous = this.analysis();
    const next = await this.analyze(previous['profileId'] || '');
    if (this.draft() === previous['cv']) this.setDraft(next['cv']);
    this.analysis.set(next);
    this.ui.toast('Modifications enregistrées.');
  };
  protected readonly prepare = async (): Promise<void> => {
    const early = ['À étudier', 'À reprendre', 'À préparer'].includes(this.job().status);
    if (!early && !this.ui.confirm('Cette candidature a déjà progressé. La remettre à préparer ?')) return;
    await this.store.updateJob(this.id(), { status: 'À préparer' });
    this.tab.set('cv');
    this.ui.toast('Candidature ajoutée au pipeline.');
  };
  protected async useProfile(profileId: string): Promise<void> {
    const question =
      'Utiliser ce profil et régénérer le brouillon de CV ainsi que le courriel pour cette offre ? Les modifications non enregistrées seront perdues.';
    if (!this.ui.confirm(question)) return;
    const next = await this.analyze(profileId);
    this.analysis.set(next);
    this.setDraft(next['cv']);
    this.message.set(compose(next['letter'], 'candidature', this.message().to));
    this.aiText.set('');
    this.ui.toast('Profil source sélectionné.');
  }
  protected readonly saveVersion = async (): Promise<void> => {
    const j = this.job();
    const body = {
      jobId: j.id,
      profileId: this.analysis()['profileId'],
      label: 'CV ' + j.company + ' — ' + j.title,
      text: this.draft(),
    };
    await this.api.post('/api/versions', body);
    await this.store.refresh();
    this.keptDraft.set(this.draft());
    this.ui.toast('Version enregistrée.');
  };
  protected async generate(mode: 'analysis' | 'cv' | 'letter'): Promise<void> {
    const question = this.store.localInference()
      ? 'Utiliser le moteur local pour cette génération ? Aucune donnée envoyée à OpenAI.'
      : 'Autoriser l’envoi du CV et des données de cette offre à l’API OpenAI pour cette génération ? L’appel peut être facturé.';
    if (!this.ui.confirm(question)) return;
    const body = { jobId: this.id(), profileId: this.analysis()['profileId'], mode, confirm: true };
    const { text } = await this.api.post<{ text: string }>('/api/ai/generate', body);
    if (mode === 'cv') this.draft.set(text);
    else if (mode === 'letter') this.message.update((m) => ({ ...m, body: text }));
    else this.aiText.set(text);
    this.ui.toast('Génération terminée. Relis les propositions.');
  }
  protected readonly confirmApplied = async (): Promise<void> => {
    if (
      !this.ui.confirm('Confirmes-tu avoir effectivement déposé cette candidature sur le portail ou envoyé le mail ?')
    )
      return;
    await this.store.updateJob(this.id(), { status: 'Candidature envoyée' });
    this.ui.toast('Candidature enregistrée comme envoyée.');
  };
  protected switchLetter(kind: Kind): void {
    this.message.set(compose(this.letterOf(kind), kind, this.message().to));
  }
  protected readonly mailto = (): void => {
    const m = this.message();
    location.href = `mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
    this.ui.toast('Vérifie l’envoi dans ton client mail, puis confirme la candidature.');
  };
  protected readonly previewVersion = async (): Promise<void> => {
    if (!this.message().versionId) throw new Error('Choisis un CV enregistré à vérifier.');
    const v = await this.api.get('/api/versions/' + encodeURIComponent(this.message().versionId));
    await this.files.pdf(v['label'], v['text']);
  };
  protected readonly send = async (): Promise<void> => {
    const m = this.message();
    const file = this.attachment();
    if (!this.confirmed()) throw new Error('Coche la confirmation explicite pour envoyer.');
    if (file && m.versionId) throw new Error('Choisis une version enregistrée ou un fichier, pas les deux.');
    const version = this.store.data().versions.find((v) => v.id === m.versionId);
    const attached = version ? version.label + ' (' + version.profile_label + ')' : file?.name || 'aucune';
    if (!this.ui.confirm('Envoyer maintenant ce mail à ' + m.to + ' ? Pièce jointe : ' + attached)) return;
    const attachment = file ? { name: file.name, type: file.type, base64: await this.files.base64(file) } : undefined;
    const mail = { ...m, jobId: this.id(), attachment, confirm: true };
    await this.api.post('/api/outlook/send', mail).catch((e: Error) => {
      const retry =
        /^Tentative précédente/.test(e.message) &&
        this.ui.confirm(e.message + ' Confirmer que tu as vérifié et envoyer ?');
      if (!retry) throw e;
      return this.api.post('/api/outlook/send', { ...mail, checkedPrevious: true });
    });
    await this.store.refresh();
    this.confirmed.set(false);
    this.message.set({ ...m, versionId: '', sendId: crypto.randomUUID() });
    this.ui.toast('Envoi accepté par Outlook. Livraison à vérifier dans les éléments envoyés.');
  };
}
