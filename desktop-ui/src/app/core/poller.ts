import { inject, Injectable } from '@angular/core';
import { Session } from './session';
import { Store } from './store';
import { Ui } from './ui';

/** Lecture locale périodique de l'activité et des alertes. Aucun service distant. */
@Injectable({ providedIn: 'root' })
export class Poller {
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  private readonly session = inject(Session);
  private seen: Set<string> | null = null;
  private running = false;
  private started = false;

  start(): void {
    if (this.started) return;
    this.started = true;
    setInterval(() => void this.tick(), 4000);
    void this.tick();
  }
  async tick(): Promise<void> {
    if (this.running || document.hidden || this.session.displacedBy() !== null) return;
    this.running = true;
    try {
      await this.store.loadActivity();
      await this.store.loadNotifications();
      const unread: string[] = (this.store.notifications()?.['items'] ?? [])
        .filter((x: { read_at?: string }) => !x.read_at)
        .map((x: { event_id: string }) => x.event_id);
      const fresh = this.seen ? unread.filter((id) => !this.seen!.has(id)) : [];
      this.seen = new Set(unread);
      if (fresh.length) this.ui.toast(fresh.length + ' nouvelle(s) alerte(s) JobPilot.');
    } catch {
      // Le prochain passage réessaiera ; les écrans affichent déjà les erreurs de leurs propres appels.
    } finally {
      this.running = false;
    }
  }
}
