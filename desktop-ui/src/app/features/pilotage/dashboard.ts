import { Component, computed, inject } from '@angular/core';
import { CATEGORIES } from '../../../../../public/core.mjs';
import { Job } from '../../core/models';
import { Store } from '../../core/store';
import { KIT, today } from '../../shared/kit';
import { OfferTable } from '../jobs/offer-table';

const OPEN = ['À étudier', 'À reprendre', 'À préparer'];
const CLOSED = ['Refus', 'Archivée', 'Offre reçue'];
const SENT = ['Candidature envoyée', 'Réponse reçue', 'Entretien', 'Offre reçue'];

@Component({
  selector: 'jp-dashboard',
  imports: [KIT, OfferTable],
  template: `
    @if (!store.data().onboarded) {
      <div class="notice"><button class="btn primary" jpNav="pilotage">Configurer mon espace</button></div>
    }
    <div
      [jpHead]="'Bonjour, ' + (store.profile().name || 'Candidat') + ' 👋'"
      desc="Voici le point sur ta recherche d’emploi."
    >
      <div class="date-chip">{{ date }}</div>
    </div>
    <section class="aurora-hero" aria-label="Centre de pilotage">
      <div>
        <span class="aurora-eyebrow">JOBPILOT · ESPACE PRIVÉ</span>
        <h2>Ta recherche, sous contrôle.</h2>
        <p>Consulte tes agents, tes opportunités et les décisions qui nécessitent ton attention.</p>
        <div class="aurora-actions">
          <button class="btn primary" jpNav="pilotage">Centre de pilotage</button>
          <button class="btn" jpNav="room">Salle des agents</button>
          <button class="btn" jpNav="watcher">Guetteur</button>
        </div>
      </div>
      <div class="aurora-orb" aria-hidden="true"></div>
    </section>
    <div class="grid-cards">
      <article
        jpMetric="Offres dans ta base"
        [value]="store.jobs().length"
        note="Base locale · ajoute ou importe des offres"
        icon="◫"
      ></article>
      <article
        jpMetric="Priorités à traiter"
        [value]="stats().priority"
        note="Consultables · indice ≥ 70"
        icon="◎"
      ></article>
      <article
        jpMetric="Candidatures suivies"
        [value]="stats().sent"
        note="Envois et étapes confirmés"
        icon="✈"
      ></article>
      <article
        jpMetric="Relances dues"
        [value]="stats().due"
        [note]="stats().interviews + ' entretien(s) en cours'"
        icon="◷"
      ></article>
    </div>
    <div class="dashboard-grid">
      <section jpPanel="Répartition des offres">
        <button controls class="btn ghost" jpNav="jobs">Explorer</button>
        <div>
          @for (line of categories(); track line.name) {
            <div class="category-line">
              <span>{{ line.name }}</span>
              <div class="bar"><span [style.width.%]="line.share"></span></div>
              <b>{{ line.count }}</b>
            </div>
          }
        </div>
      </section>
      <section jpPanel="Pipeline de recrutement">
        <button controls class="btn ghost" jpNav="pipeline">Suivre</button>
        <div>
          @for (step of pipeline(); track step.label) {
            <div class="status-row">
              <div class="status-group">
                <i class="status-marker" [class]="step.tone"></i><span>{{ step.label }}</span>
              </div>
              <strong>{{ step.count }}</strong>
            </div>
          }
        </div>
      </section>
    </div>
    @if (store.data()['outlook'].connected) {
      <div jpNotice="green">
        Outlook connecté : {{ store.data()['outlook'].account || 'compte Microsoft' }}. Dernière synchronisation :
        {{ store.data()['outlook'].lastSync | day }}
      </div>
    } @else {
      <div jpNotice>
        Connecte Outlook depuis les paramètres pour détecter les réponses des recruteurs. Aucune candidature n’est
        envoyée automatiquement.
      </div>
    }
    <section jpPanel="Offres prioritaires" [flush]="true">
      <button controls class="btn ghost" jpNav="jobs">Toutes les offres</button>
      <jp-offer-table [offers]="top()" [compact]="true" />
    </section>
  `,
})
export class Dashboard {
  protected readonly store = inject(Store);
  protected readonly date = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  private readonly count = (test: (job: Job) => boolean) => this.store.jobs().filter(test).length;

  protected readonly stats = computed(() => ({
    sent: this.count((j) => !!j.appliedAt || SENT.includes(j.status)),
    interviews: this.count((j) => j.status === 'Entretien'),
    priority: this.count((j) => j.availability === 'Consultable' && j.index >= 70 && OPEN.includes(j.status)),
    due: this.count((j) => !!j.nextAction && j.nextAction <= today() && !CLOSED.includes(j.status)),
  }));
  protected readonly top = computed(() =>
    this.store
      .jobs()
      .filter((j) => OPEN.includes(j.status))
      .sort(
        (a, b) =>
          Number(b.availability === 'Consultable') - Number(a.availability === 'Consultable') || b.index - a.index,
      )
      .slice(0, 8),
  );
  protected readonly categories = computed(() => {
    const lines = CATEGORIES.map((name) => ({ name, count: this.count((j) => j.category === name) }));
    const highest = Math.max(1, ...lines.map((l) => l.count));
    return lines.map((l) => ({ ...l, share: (l.count / highest) * 100 }));
  });
  protected readonly pipeline = computed(() =>
    [
      { label: 'À étudier / préparer', statuses: OPEN, tone: '' },
      { label: 'Candidatures envoyées', statuses: ['Candidature envoyée'], tone: 'sent' },
      { label: 'Réponses reçues', statuses: ['Réponse reçue'], tone: 'reply' },
      { label: 'Entretiens', statuses: ['Entretien'], tone: 'interview' },
      { label: 'Offres reçues', statuses: ['Offre reçue'], tone: 'offer' },
      { label: 'Refus / archivées', statuses: ['Refus', 'Archivée'], tone: 'refused' },
    ].map((step) => ({ ...step, count: this.count((j) => step.statuses.includes(j.status)) })),
  );
}
