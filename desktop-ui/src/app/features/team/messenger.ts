import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const STATES: Record<string, string> = {
  working: 'En travail',
  queued: 'En attente',
  paused: 'En pause',
  idle: 'Au repos',
};

@Component({
  selector: 'jp-messenger',
  imports: [KIT],
  template: `
    <div jpHead="Messagerie agents" desc="Échange avec chaque agent ; les commandes restent limitées à son rôle."></div>
    @if (page.value(); as d) {
      <div class="split chat-split">
        <section jpPanel="Équipe">
          @for (agent of d['agents']; track agent.role) {
            <button
              class="mail-item"
              type="button"
              [class.active]="agent.role === role()"
              (click)="role.set(agent.role)"
            >
              <strong>{{ agent.label }}</strong>
              <p>{{ states[agent.state] ?? agent.state }}</p>
            </button>
          }
        </section>
        <section [jpPanel]="'Conversation avec ' + label(role())">
          <div #feed class="chat-feed" role="log">
            @for (m of messages(); track $index) {
              <div class="bubble" [class.mine]="m['sender'] === 'candidate'">
                {{ m['text']
                }}<small
                  >{{ m['sender'] === 'candidate' ? 'Toi' : label(m['sender']) }} ·
                  {{ m['occurred_at'] | moment }}</small
                >
              </div>
            } @empty {
              <p class="hint">Aucun échange avec cet agent pour le moment.</p>
            }
          </div>
          <div class="actions">
            @for (command of commands(); track command) {
              <button class="btn small-btn" [jpAct]="() => send(command)">{{ command }}</button>
            }
          </div>
          <div class="chat-form">
            <input
              maxlength="240"
              aria-label="Message à l’agent"
              [placeholder]="'Écris une commande, par exemple « ' + (commands()[0] ?? 'rapport') + ' »'"
              [(ngModel)]="text"
              (keydown.enter)="submit.click()"
            />
            <button #submit class="btn primary" [jpAct]="() => send(text())">Envoyer</button>
          </div>
        </section>
      </div>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Messenger {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly feed = viewChild<ElementRef<HTMLElement>>('feed');
  protected readonly states = STATES;
  protected readonly page = live(() => this.api.get('/api/room'));
  protected readonly role = signal('reporting');
  protected readonly text = signal('');
  protected readonly messages = computed((): Payload[] =>
    (this.page.value()?.['messages'] ?? []).filter(
      (m: Payload) => m['sender'] === this.role() || m['recipient'] === this.role(),
    ),
  );
  protected readonly commands = computed((): string[] =>
    (this.page.value()?.['commands']?.[this.role()] ?? []).slice(0, 6),
  );
  protected label(role: string): string {
    return this.page.value()?.['agents'].find((a: Payload) => a['role'] === role)?.label ?? role;
  }
  protected async send(message: string): Promise<void> {
    if (!message.trim()) return;
    const answer = await this.api.post('/api/room/ask', { role: this.role(), message: message.trim() });
    if (answer['accepted']) this.text.set('');
    else this.ui.toast(answer['message'], true);
    await this.page.reload();
    setTimeout(() => this.feed()?.nativeElement.scrollTo({ top: 1e6 }));
  }
}
