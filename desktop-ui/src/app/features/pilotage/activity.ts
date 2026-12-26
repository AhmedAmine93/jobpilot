import { Component, computed, inject } from '@angular/core';
import { Api } from '../../core/api';
import { Dialogs } from '../../core/dialogs';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { KIT } from '../../shared/kit';

const ACTORS = [
  'hunter',
  'availability',
  'analyst',
  'cv',
  'mail',
  'skills',
  'performance',
  'daily',
  'candidate',
  'connector',
  'system',
  'reply',
  'calendar',
  'application',
  'interview',
  'negotiation',
];
/** Écran à ouvrir selon l'objet de l'événement. */
const SCREENS: Record<string, [string, string]> = {
  mail: ['mail', 'Messagerie'],
  proposal: ['negotiation', 'Propositions'],
  interview: ['interviews', 'Préparation entretien'],
  certification: ['certifications', 'Certifications'],
  task: ['queue', 'File des agents'],
};

@Component({
  selector: 'jp-activity',
  imports: [KIT],
  template: `
    <div jpHead="Activité & notifications" desc="Journal local des étapes des agents, des offres et de la messagerie.">
      <button class="btn" [jpAct]="reload">Actualiser</button>
      <button class="btn primary" [jpAct]="readAll">Tout marquer comme lu</button>
    </div>
    <div jpNotice>
      {{ store.activity()?.['unread'] ?? 0 }} événement(s) non lu(s). Les messages sont des détections, une candidature
      déclarée n’est pas une preuve de dépôt. Actualisation automatique lorsque JobPilot est ouvert ; push Android/iOS à
      venir.
    </div>
    <section jpPanel="Filtres du journal">
      <div class="split">
        <label class="field">Agent<select [jpSelect]="actors" blank="Tous" [(value)]="filters.actor"></select></label>
        <label class="field">Type<select [jpSelect]="types()" blank="Tous" [(value)]="filters.type"></select></label>
      </div>
      <label class="field"
        >Offre / candidature (événements directement liés)
        <select [jpSelect]="jobs()" blank="Toutes" [(value)]="filters.entityId"></select>
      </label>
      <button class="btn" [jpAct]="apply">Appliquer</button>
    </section>
    <section jpPanel="Derniers événements">
      @for (e of events(); track e['event_id'] ?? $index) {
        <div class="activity-item" [class.unread]="!e['read']">
          <span class="activity-dot" [class]="e['severity']"></span>
          <div>
            <strong>{{ e['summary'] }}</strong>
            <p class="small">{{ e['actor'] }} · {{ e['occurred_at'] | moment }}</p>
            @if (!e['read']) {
              <span class="pill blue">Non lu</span>
            }
          </div>
          <div class="actions">
            @if (e['entity_kind'] === 'job' && store.job(e['entity_id'])) {
              <button class="btn small-btn" [jpAct]="() => dialogs.job(e['entity_id'])">Ouvrir l’offre</button>
            } @else if (e['entity_kind'] === 'draft') {
              <button class="btn small-btn" [jpAct]="() => dialogs.agentDraft(e['entity_id'])">
                Ouvrir le brouillon
              </button>
            } @else if (e['entity_kind'] === 'reply') {
              <button class="btn small-btn" [jpAct]="() => dialogs.reply(e['entity_id'])">Ouvrir la réponse</button>
            } @else if (screens[e['entity_kind']]; as target) {
              <button class="btn small-btn" [jpNav]="target[0]">{{ target[1] }}</button>
            }
          </div>
        </div>
      } @empty {
        <div jpEmpty="Aucune activité" desc="Les nouveaux événements seront conservés ici."></div>
      }
    </section>
    <p class="hint">60 événements récents. L’historique complet est conservé dans la sauvegarde locale.</p>
  `,
})
export class Activity {
  private readonly api = inject(Api);
  protected readonly store = inject(Store);
  protected readonly dialogs = inject(Dialogs);
  protected readonly actors = ACTORS;
  protected readonly screens = SCREENS;
  protected readonly filters = { actor: '', type: '', entityId: '', ...this.store.activityFilters() };
  protected readonly types = computed(() =>
    (this.store.notifications()?.['types'] ?? []).map((t: Payload) => [t['id'], t['label']] as const),
  );
  protected readonly jobs = computed(() => this.store.jobs().map((j) => [j.id, j.company + ' — ' + j.title] as const));
  protected readonly events = computed((): Payload[] => [...(this.store.activity()?.['events'] ?? [])].reverse());

  protected readonly reload = (): Promise<void> => this.store.loadActivity();
  protected readonly apply = (): Promise<void> => {
    this.store.activityFilters.set({ ...this.filters });
    return this.store.loadActivity();
  };
  protected readonly readAll = async (): Promise<void> => {
    const all = await this.api.get('/api/activity');
    await this.api.post('/api/activity/read', { through: all['latest'] || 0 });
    await this.store.loadActivity();
  };
}
