import { computed, inject, Injectable, signal } from '@angular/core';
import { Api } from './api';
import { Bootstrap, DossierSummary, Job, Mail, Payload } from './models';
import { Session } from './session';

/** État commun à tous les écrans. Une seule source : la réponse du serveur. */
@Injectable({ providedIn: 'root' })
export class Store {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly bootstrap = signal<Bootstrap | null>(null);
  private reads = 0;

  readonly ready = computed(() => this.bootstrap() !== null);
  /** À n'utiliser que dans un écran : le menu n'affiche les écrans qu'une fois l'espace chargé. */
  readonly data = computed(() => this.bootstrap()!);
  readonly jobs = computed(() => this.data().jobs);
  readonly profile = computed(() => this.data().profile);
  private readonly jobIndex = computed(() => new Map(this.jobs().map((j) => [j.id, j])));

  readonly mails = signal<Mail[]>([]);
  readonly activity = signal<Payload | null>(null);
  readonly activityFilters = signal<Record<string, string>>({});
  readonly notifications = signal<Payload | null>(null);
  readonly mailBadge = computed(() => this.mails().filter((m) => m.category !== 'Autre' && !m.linkedJob).length);

  readonly localInference = computed(() => ['local', 'hybrid'].includes(this.data()['inference']?.settings?.mode));
  readonly aiReady = computed(() => this.localInference() || !!this.data()['ai']?.configured);

  /** Relit l'espace. Si deux lectures se croisent, seule la dernière demandée compte. */
  async refresh(): Promise<Bootstrap> {
    const read = ++this.reads;
    const data = await this.api.get<Bootstrap>('/api/bootstrap');
    if (read !== this.reads) return data;
    const known = this.session.profileId();
    if (known && known !== data.profile.id && !this.switching) {
      // Changé dans un autre onglet : on garde l'écran tel quel et l'utilisateur choisit.
      this.session.displacedBy.set(data.profile.label);
      return data;
    }
    this.session.csrf.set(data.csrf);
    this.session.profileId.set(data.profile.id);
    if (known && known !== data.profile.id) this.forgetProfile();
    this.bootstrap.set(data);
    return data;
  }
  private switching = false;
  /** Change de profil dans cet onglet : rien de l'ancien profil ne reste à l'écran. */
  async activateProfile(id: string): Promise<void> {
    await this.api.post('/api/profiles/activate', { id });
    await this.adoptProfile();
  }
  /** Reprend le profil que le serveur vient d'activer. */
  async adoptProfile(): Promise<void> {
    this.switching = true;
    try {
      await this.refresh();
    } finally {
      this.switching = false;
    }
    await Promise.all([this.loadMails(), this.loadActivity(), this.loadNotifications()]);
  }
  private forgetProfile(): void {
    this.mails.set([]);
    this.activity.set(null);
    this.activityFilters.set({});
    this.notifications.set(null);
  }

  async loadMails(): Promise<void> {
    this.mails.set((await this.api.get<{ messages: Mail[] }>('/api/mail')).messages);
  }
  async loadActivity(): Promise<void> {
    this.activity.set(await this.api.get('/api/activity', this.activityFilters()));
  }
  async loadNotifications(): Promise<void> {
    this.notifications.set(await this.api.get('/api/notifications'));
  }

  job(id: string | null | undefined): Job | undefined {
    return id ? this.jobIndex().get(id) : undefined;
  }
  dossierOf(jobId: string): DossierSummary | undefined {
    return this.data().applications.find((d) => d.jobId === jobId);
  }
  /** Envoie les changements avec les valeurs vues à l'écran : le serveur refuse d'écraser une modification faite ailleurs. */
  async patchJob(id: string, patch: Payload, seen: Payload = this.job(id) ?? {}): Promise<void> {
    const versioned = Object.keys(patch).filter((key) => key !== 'favorite');
    const expected = Object.fromEntries(versioned.map((key) => [key, seen[key] ?? '']));
    await this.api.patch('/api/jobs/' + encodeURIComponent(id), { ...patch, expected });
  }
  async updateJob(id: string, patch: Payload): Promise<void> {
    try {
      await this.patchJob(id, patch);
    } finally {
      await this.refresh();
    }
  }
}
