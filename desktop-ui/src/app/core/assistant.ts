import { computed, inject, Injectable, signal } from '@angular/core';
import { Call, CallState, createCall, readEvents, ReplyEvent } from '../../../../public/voice-call.mjs';
import { Api, ApiError } from './api';
import { Payload } from './models';
import { Session } from './session';
import { Store } from './store';
import { Ui } from './ui';

const url = (id: string, op = ''): string => '/api/assistant/conversations/' + encodeURIComponent(id) + op;

/** Conversations avec Reporting, écrites et parlées. L'appel vit ici : changer d'écran ne le coupe pas. */
@Injectable({ providedIn: 'root' })
export class Assistant {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);

  /** Conversation ouverte, gardée d'un écran à l'autre. */
  readonly current = signal('');
  readonly call = signal<CallState | null>(null);
  readonly inCall = computed(() => !!this.call() && this.call()!.phase !== 'ended');
  /** État du module de voix, lu avant l'appel : le micro doit s'ouvrir dans le geste, sans attente. */
  readonly voice = signal<Payload | null>(null);
  /** Change à chaque message ajouté par l'appel : l'écran ouvert se relit. */
  readonly changes = signal(0);
  private active: Call | null = null;
  private readonly declined = signal<ReadonlySet<string>>(new Set());

  /** Reporting demande à te parler : jamais décroché tout seul. */
  readonly ringing = computed((): Payload | null => {
    if (this.inCall()) return null;
    const fresh = Date.now() - 15 * 60_000;
    return (
      (this.store.notifications()?.['items'] ?? []).find(
        (x: Payload) =>
          x['event_type'] === 'reporting.call.requested' &&
          !x['read_at'] &&
          Date.parse(x['occurred_at']) > fresh &&
          !this.declined().has(x['event_id']),
      ) ?? null
    );
  });

  async ensure(): Promise<string> {
    if (!this.current()) this.current.set((await this.api.post('/api/assistant/conversations'))['id']);
    return this.current();
  }
  /** Envoie un message et transmet la réponse au fil de l'eau. Interrompre `signal` arrête le calcul sur le PC. */
  async ask(
    id: string,
    text: string,
    onEvent: (event: ReplyEvent) => void,
    signal?: AbortSignal,
    channel: 'text' | 'voice' = 'text',
  ): Promise<void> {
    const response = await fetch(url(id, '/messages'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Jobpilot-CSRF': this.session.csrf(),
        'X-Jobpilot-Profile': this.session.profileId(),
        ...(this.session.unlock() ? { 'X-Jobpilot-Unlock': this.session.unlock() } : {}),
      },
      body: JSON.stringify({ text, channel }),
      signal,
    });
    if (!response.ok || !response.body) {
      const body = await response.json().catch(() => null);
      throw new ApiError(body?.error ?? 'Erreur ' + response.status, response.status);
    }
    await readEvents(response.body, onEvent);
  }

  async loadVoice(): Promise<void> {
    this.voice.set(await this.api.get('/api/voice'));
  }
  /** À appeler directement dans le geste « Appeler » : le navigateur n'ouvre le micro qu'à cette condition. */
  start(): void {
    const voice = this.voice();
    if (this.inCall() || !voice) return;
    if (!voice['ready']) return this.ui.toast('Module de voix absent : lance ' + voice['command'] + '.', true);
    const agree = !voice['settings'].enabled;
    if (agree && !this.ui.confirm('Autoriser JobPilot à transcrire ta voix sur ce PC pendant les appels ?')) return;
    let conversation = this.current();
    this.active = createCall({
      show: (state) => this.call.set(state),
      link: {
        warm: async () => {
          if (agree) this.voice.set(await this.api.patch('/api/voice', { enabled: true }));
          conversation ||= await this.ensure();
          return this.api.post('/api/voice/warm');
        },
        hear: (audio) => this.api.post<{ text: string }>('/api/voice/hear', { audio }),
        say: (text) => this.api.post<{ audio: string }>('/api/voice/say', { text }),
        ask: async (text, onEvent, signal) => {
          try {
            await this.ask(conversation, text, onEvent, signal, 'voice');
          } finally {
            this.changes.update((n) => n + 1);
          }
        },
        hangup: async (seconds) => {
          await this.api.post(url(conversation, '/call'), { seconds });
          this.changes.update((n) => n + 1);
        },
      },
    });
    void this.active.start({ pcVoice: !!voice['say'] });
  }
  hangup(): void {
    void this.active?.hangup();
  }
  mute(value: boolean): void {
    this.active?.mute(value);
  }
  interrupt(): void {
    this.active?.interrupt();
  }
  dismiss(): void {
    this.call.set(null);
  }
  /** Répondre ou refuser marque l'alerte comme lue : elle ne sonne plus. */
  async settle(ring: Payload): Promise<void> {
    this.declined.update((seen) => new Set([...seen, ring['event_id']]));
    try {
      await this.api.post('/api/notifications/read', { ids: [ring['event_id']] });
      await this.store.loadNotifications();
    } catch (error) {
      this.ui.fail(error);
    }
  }
}
