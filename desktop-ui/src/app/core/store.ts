import { computed, inject, Injectable, signal } from '@angular/core';
import { Api, Csrf } from './api';
import { Bootstrap, DossierSummary, Job, Mail, Payload } from './models';

/** État commun à tous les écrans. Une seule source : la réponse du serveur. */
@Injectable({ providedIn: 'root' })
export class Store {
  private readonly api = inject(Api);
  private readonly csrf = inject(Csrf);
  private readonly bootstrap = signal<Bootstrap | null>(null);

  readonly ready = computed(() => this.bootstrap() !== null);
  /** À n'utiliser que dans un écran : le menu n'affiche les écrans qu'une fois l'espace chargé. */
  readonly data = computed(() => this.bootstrap()!);
  readonly jobs = computed(() => this.data().jobs);
  readonly profile = computed(() => this.data().profile);

  readonly mails = signal<Mail[]>([]);
  readonly activity = signal<Payload | null>(null);
  readonly activityFilters = signal<Record<string, string>>({});
  readonly notifications = signal<Payload | null>(null);
  readonly mailBadge = computed(() => this.mails().filter((m) => m.category !== 'Autre' && !m.linkedJob).length);

  readonly localInference = computed(() => ['local', 'hybrid'].includes(this.data()['inference']?.settings?.mode));
  readonly aiReady = computed(() => this.localInference() || !!this.data()['ai']?.configured);

  async refresh(): Promise<Bootstrap> {
    const data = await this.api.get<Bootstrap>('/api/bootstrap');
    this.csrf.token.set(data.csrf);
    this.bootstrap.set(data);
    return data;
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
    return this.jobs().find((j) => j.id === id);
  }
  dossierOf(jobId: string): DossierSummary | undefined {
    return this.data().applications.find((d) => d.jobId === jobId);
  }
  async updateJob(id: string, patch: Payload): Promise<void> {
    await this.api.patch('/api/jobs/' + encodeURIComponent(id), patch);
    await this.refresh();
  }
}
