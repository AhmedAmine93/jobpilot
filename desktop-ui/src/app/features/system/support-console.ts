import { Component, computed, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Session } from '../../core/session';
import { KIT } from '../../shared/kit';
import { Assist } from './assist';
import { Journal } from './journal';
import { Ops } from './ops';

const TABS = [
  ['ops', 'Santé et incidents'],
  ['assist', 'Diagnostic et aide'],
  ['journal', 'Journaux'],
] as const;

/** Tout ce que voit le support. L'espace du candidat n'est pas chargé : le serveur le refuse. */
@Component({
  selector: 'jp-support-console',
  imports: [KIT, Ops, Assist, Journal],
  template: `
    <div class="main">
      <header class="topbar">
        <strong>JobPilot · mode support</strong>
        @if (open()) {
          <nav class="actions" aria-label="Console de support">
            @for (t of tabs; track t[0]) {
              <button
                class="btn"
                type="button"
                [class.primary]="tab() === t[0]"
                [attr.aria-current]="tab() === t[0] ? 'page' : null"
                (click)="tab.set(t[0])"
              >
                {{ t[1] }}
              </button>
            }
          </nav>
        }
      </header>
      <main id="content">
        <div class="content">
          @if (door.value(); as d) {
            <section [jpPanel]="open() ? 'Fermer le mode support' : 'Mode support terminé'">
              <p>
                @if (open()) {
                  Ouvert jusqu’au {{ d['until'] | moment }}. Offres, CV, mails et réglages sont fermés.
                } @else {
                  Le temps prévu est écoulé : tout est fermé. Le mot de passe local rouvre JobPilot.
                }
              </p>
              <form class="filter-row" (submit)="$event.preventDefault()">
                <label class="field"
                  >Mot de passe local du candidat<input
                    type="password"
                    name="password"
                    autocomplete="current-password"
                    [(ngModel)]="password"
                /></label>
                <button class="btn" [jpAct]="close">Rendre JobPilot au candidat</button>
              </form>
            </section>
            @if (open()) {
              @switch (tab()) {
                @case ('ops') {
                  <jp-ops />
                }
                @case ('assist') {
                  <jp-assist />
                }
                @case ('journal') {
                  <jp-journal />
                }
              }
            }
          } @else {
            <jp-wait [source]="door" />
          }
        </div>
      </main>
    </div>
  `,
})
export class SupportConsole {
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  protected readonly tabs = TABS;
  protected readonly tab = signal<(typeof TABS)[number][0]>('ops');
  protected readonly password = signal('');
  protected readonly door = live(async () => {
    const door = await this.api.get('/api/support/session');
    this.session.csrf.set(door['csrf']);
    if (door['state'] === 'off') location.reload();
    // Relu à la fin du temps prévu : la console se referme sans attendre un clic.
    const left = Date.parse(door['until']) - Date.now();
    if (door['state'] === 'open') setTimeout(() => void this.door.reload(), left + 500);
    return door;
  });
  protected readonly open = computed(() => this.door.value()?.['state'] === 'open');

  protected readonly close = async (): Promise<void> => {
    const body = { open: false, password: this.password() };
    this.password.set('');
    await this.api.post('/api/support/session', body);
    location.reload();
  };
}
