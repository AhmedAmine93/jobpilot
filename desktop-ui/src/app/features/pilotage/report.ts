import { ADVICE_LABEL, offerOf, partsOf } from '../../../../../public/voice-call.mjs';
import { Component, computed, effect, ElementRef, inject, signal, untracked, viewChild } from '@angular/core';
import { Api } from '../../core/api';
import { Assistant } from '../../core/assistant';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';
import { ReportMetrics } from './report-metrics';
import { ReportSettings } from './report-settings';

/** Réponse en train d'arriver, tant qu'elle n'est pas enregistrée. */
interface Draft {
  question: string;
  text: string;
  advice: string;
  action: string;
}

@Component({
  selector: 'jp-report',
  imports: [KIT, ReportMetrics, ReportSettings],
  template: `
    <div
      jpHead="Reporting"
      desc="Parle-lui comme à un collègue : il connaît le travail de tes agents, répond avec des faits, donne son avis à part et n’agit que sur un ordre clair."
    >
      <button class="btn" [jpAct]="fresh">Nouvelle conversation</button>
      <button
        class="btn primary"
        type="button"
        [disabled]="assistant.inCall() || !assistant.voice()"
        (click)="assistant.start()"
      >
        Appeler
      </button>
    </div>
    @if (page.value(); as d) {
      @if (d['engine'].code !== 'ready') {
        <div [jpNotice]="d['engine'].code === 'rules' ? '' : 'warn'">
          {{ d['engine'].message }} {{ d['engine'].action }}
          <button class="btn small-btn" jpNav="engine">Moteur local</button>
        </div>
      }
      @for (a of d['attention']; track $index) {
        <div jpNotice="warn">
          {{ a.text }}
          @if (a.route) {
            <button class="btn small-btn" [jpNav]="a.route">Ouvrir</button>
          }
        </div>
      }
      <div class="talk">
        <section jpPanel="Conversations">
          @for (c of d['conversations']; track c.id) {
            <button
              class="talk-item"
              type="button"
              [class.selected]="c.id === assistant.current()"
              [attr.aria-current]="c.id === assistant.current() ? 'true' : null"
              (click)="open(c.id)"
            >
              <strong>{{ c.title }}</strong><small>{{ c.updatedAt | moment }}</small>
            </button>
          } @empty {
            <p class="hint">Aucune conversation.</p>
          }
        </section>
        <section [jpPanel]="title()">
          <div controls class="actions">
            @if (assistant.current()) {
              <button class="btn small-btn" [jpAct]="rename">Renommer</button>
              <button class="btn small-btn danger" [jpAct]="remove">Supprimer</button>
            }
          </div>
          <div class="chat-feed" role="log" aria-live="polite" #feed>
            @for (m of messages(); track m['id']) {
              @if (m['author'] === 'call') {
                <p class="hint">{{ m['text'] }} · {{ m['at'] | moment }}</p>
              } @else if (m['author'] === 'candidate') {
                <div class="bubble mine">{{ m['text'] }}</div>
              } @else {
                <div class="bubble">
                  @if (m['action']; as a) {
                    <p class="fact">
                      <span class="pill" [class]="a.ok ? 'green' : 'amber'">{{ a.ok ? 'Fait' : 'Pas fait' }}</span>
                      {{ a.label }}
                    </p>
                  }
                  @if (parts(m); as p) {
                    @if (p.facts) {
                      <div class="said">{{ p.facts }}</div>
                    }
                    @if (p.advice) {
                      <p class="fact">{{ adviceLabel }}</p>
                      <div class="said advice">{{ p.advice }}</div>
                    }
                  }
                  @for (s of m['suggestions'] ?? []; track $index) {
                    @if (offer(s); as o) {
                      <div class="actions">
                        <button
                          class="btn small-btn"
                          [class.primary]="s.ask && !o.closed"
                          [disabled]="o.closed"
                          [jpAct]="() => accept(m['id'], $index)"
                        >
                          {{ o.label }}
                        </button>
                      </div>
                    }
                  }
                  @if (m['links']?.length) {
                    <div class="actions">
                      @for (l of m['links']; track l.route) {
                        <button class="btn small-btn" [jpNav]="l.route">{{ l.label }}</button>
                      }
                    </div>
                  }
                  @for (n of m['notes'] ?? []; track $index) {
                    <p class="fact">{{ n }}</p>
                  }
                  <small
                    >{{ m['channel'] === 'voice' ? 'Appel · ' : '' }}{{ m['engine'] }} · {{ m['at'] | moment }}</small
                  >
                </div>
              }
            } @empty {
              @if (!draft()) {
                <p class="hint">Écris ce que tu veux savoir ou faire. Tu peux répondre, préciser, changer de sujet.</p>
              }
            }
            @if (draft(); as x) {
              <div class="bubble mine">{{ x.question }}</div>
              <div class="bubble" aria-busy="true">
                @if (x.action) {
                  <p class="fact">{{ x.action }}</p>
                }
                @if (x.text || !x.advice) {
                  <div class="said">{{ x.text || 'Reporting réfléchit…' }}</div>
                }
                @if (x.advice) {
                  <p class="fact">{{ adviceLabel }}</p>
                  <div class="said advice">{{ x.advice }}</div>
                }
              </div>
            }
          </div>
          @if (!messages().length && !draft()) {
            <div class="actions">
              @for (text of d['starters']; track text) {
                <button class="btn small-btn" type="button" (click)="send(text)">{{ text }}</button>
              }
            </div>
          }
          <div class="chat-form">
            <textarea
              rows="2"
              maxlength="2000"
              placeholder="Écris à Reporting…"
              aria-label="Message à Reporting"
              [(ngModel)]="question"
              (keydown.enter)="enter($event)"
            ></textarea>
            @if (draft()) {
              <button class="btn" type="button" (click)="stop()">Arrêter</button>
            } @else {
              <button class="btn primary" type="button" (click)="send(question())">Envoyer</button>
            }
          </div>
          <p class="hint">
            Reporting peut lancer ou suspendre des agents quand tu le demandes. Il ne peut ni envoyer un message, ni
            déposer une candidature, ni supprimer une donnée.
          </p>
        </section>
      </div>
      <details class="panel help">
        <summary>Voix, mémoire et synthèses</summary>
        <jp-report-settings [overview]="d" [done]="page.reload" />
      </details>
      <jp-report-metrics />
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Report {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly assistant = inject(Assistant);
  private readonly feed = viewChild<ElementRef<HTMLElement>>('feed');
  private writing: AbortController | null = null;

  protected readonly question = signal('');
  protected readonly draft = signal<Draft | null>(null);
  protected readonly parts = partsOf;
  protected readonly offer = offerOf;
  protected readonly adviceLabel = ADVICE_LABEL;
  private readonly opened = signal<Payload | null>(null);
  protected readonly page = live(() => this.api.get('/api/assistant'));
  protected readonly messages = computed((): Payload[] => this.opened()?.['messages'] ?? []);
  protected readonly title = computed(() => (this.opened()?.['title'] as string) ?? 'Nouvelle conversation');

  constructor() {
    // Conversation choisie, puis complétée par un appel : relue au bon moment.
    effect(() => {
      const id = this.assistant.current();
      this.assistant.changes();
      untracked(() => void this.read(id));
    });
    void this.assistant.loadVoice().catch(() => {});
  }
  /** Tant qu'une réponse arrive, la question est déjà à l'écran : seule la lecture finale remplace l'échange. */
  private async read(id: string, final = false): Promise<void> {
    if (!id) return this.opened.set(null);
    try {
      const conversation = await this.api.get('/api/assistant/conversations/' + encodeURIComponent(id));
      if (this.assistant.current() !== id || (this.draft() && !final)) return;
      this.opened.set(conversation);
      if (final) this.draft.set(null);
      this.bottom();
    } catch (error) {
      this.assistant.current.set('');
      this.ui.fail(error);
    }
  }
  private bottom(): void {
    setTimeout(() => this.feed()?.nativeElement.scrollTo({ top: 1e6 }));
  }
  protected open(id: string): void {
    this.stop();
    this.assistant.current.set(id);
  }
  protected readonly fresh = (): void => {
    this.stop();
    this.assistant.current.set('');
    this.question.set('');
  };
  protected enter(event: Event): void {
    if ((event as KeyboardEvent).shiftKey) return;
    event.preventDefault();
    void this.send(this.question());
    (event.target as HTMLTextAreaElement).value = '';
  }
  protected async send(text: string): Promise<void> {
    if (!text.trim() || this.draft()) return;
    this.draft.set({ question: text.trim(), text: '', advice: '', action: '' });
    this.question.set('');
    this.bottom();
    const mine = (this.writing = new AbortController());
    const change = (part: (x: Draft) => Partial<Draft>): void =>
      this.draft.update((x) => (x ? { ...x, ...part(x) } : x));
    try {
      const id = await this.assistant.ensure();
      await this.assistant.ask(
        id,
        text.trim(),
        (event) => {
          if (event.type === 'text')
            change((x) =>
              event.kind === 'avis' ? { advice: (x.advice + event.text).trimStart() } : { text: x.text + event.text },
            );
          if (event.type === 'restart') change(() => ({ text: '', advice: '' }));
          if (event.type === 'action') change(() => ({ action: ((event as Payload)['action']?.label ?? '') + '…' }));
          if (event.type === 'error') this.ui.toast(event.error!, true);
          this.bottom();
        },
        mine.signal,
      );
    } catch (error) {
      if (!mine.signal.aborted) {
        this.ui.fail(error);
        this.question.set(text);
      }
    } finally {
      await this.read(this.assistant.current(), true);
      this.draft.set(null);
      void this.page.reload();
    }
  }
  protected stop(): void {
    this.writing?.abort();
  }
  protected async accept(messageId: string, index: number): Promise<void> {
    try {
      await this.api.post('/api/assistant/messages/' + encodeURIComponent(messageId) + '/accept', {
        index,
        confirm: true,
      });
    } finally {
      // Même refusée, la proposition a changé d'état : l'écran le montre.
      await this.read(this.assistant.current());
    }
  }
  private readonly at = (): string => '/api/assistant/conversations/' + encodeURIComponent(this.assistant.current());
  protected readonly rename = async (): Promise<void> => {
    const title = this.ui.prompt('Nom de la conversation', this.title());
    if (!title?.trim()) return;
    await this.api.patch(this.at(), { title });
    await this.read(this.assistant.current());
    await this.page.reload();
  };
  protected readonly remove = async (): Promise<void> => {
    if (!this.ui.confirm('Supprimer cette conversation ? Elle ne pourra pas être retrouvée.')) return;
    await this.api.delete(this.at(), { confirm: true });
    this.assistant.current.set('');
    await this.page.reload();
  };
}
