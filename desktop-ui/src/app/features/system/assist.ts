import { Component, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { Files } from '../../core/files';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Session } from '../../core/session';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';
import { Journal } from './journal';

const SERVICES: Record<string, [string, string]> = {
  ok: ['Conforme', 'green'],
  warning: ['À surveiller', 'amber'],
  error: ['À corriger', 'rose'],
  optional: ['Facultatif', ''],
  unknown: ['Inconnu', ''],
};

@Component({
  selector: 'jp-assist',
  imports: [KIT, Journal],
  template: `
    <div
      jpHead="Assistance"
      desc="Comprendre, réparer et surveiller ton installation. Rien n’est exécuté à ta place."
    ></div>
    <div class="split">
      <section jpPanel="Agent Documentation">
        <label class="field"
          >Ta question sur JobPilot<input
            maxlength="240"
            placeholder="Ex. Comment restaurer une sauvegarde ?"
            [(ngModel)]="question"
            (keydown.enter)="submit.click()"
        /></label>
        <button #submit class="btn primary" [jpAct]="ask">Chercher</button>
        @if (answer(); as a) {
          @if (a['accepted']) {
            @for (r of a['results']; track r.title) {
              <div class="subsection">
                <h3>{{ r.title }}</h3>
                <p>{{ r.excerpt }}</p>
                <small>{{ r.file }} · version {{ a['version'] }}</small>
                @if (r.screen && !support()) {
                  <button class="btn small-btn" [jpNav]="r.screen">Ouvrir l’écran</button>
                }
              </div>
            }
          } @else {
            <p class="notice">{{ a['message'] }}</p>
          }
        }
      </section>
      <section jpPanel="Agent Maintenance">
        @if (maintenance.value(); as m) {
          @for (s of m['services']; track s.id) {
            <div [jpRow]="s.id" [detail]="s.detail">
              @if (s.proposal; as p) {
                <details more>
                  <summary>{{ p.title }}</summary>
                  @for (step of p.steps; track $index) {
                    <p class="small">{{ step }}</p>
                  }
                  <p class="small">Retour arrière : {{ p.rollback }}</p>
                  <small>{{ p.doc }}</small>
                </details>
              }
              <span class="pill" [class]="services[s.state][1]">{{ services[s.state][0] }}</span>
            </div>
          }
        } @else {
          <jp-wait [source]="maintenance" />
        }
      </section>
      <section jpPanel="Agent Diagnostic · 7 jours">
        @if (diagnostic.value(); as d) {
          @for (g of d['groups']; track g.label) {
            @let cause = d['causes'][g.cause];
            <div class="subsection">
              <div [jpRow]="g.label" [detail]="g.count + ' fois · dernière : ' + (g.lastAt | moment)">
                <span class="pill amber">{{ cause.label }}</span>
              </div>
              <details>
                <summary>Que faire ?</summary>
                @for (step of cause.procedure; track $index) {
                  <p class="small">{{ step }}</p>
                }
                <p class="small">{{ cause.escalate }}</p>
              </details>
            </div>
          } @empty {
            <p class="hint">Aucune erreur sur la période.</p>
          }
          <button class="btn small-btn" [jpAct]="exportBundle">Exporter le diagnostic (sans donnée personnelle)</button>
        } @else {
          <jp-wait [source]="diagnostic" />
        }
      </section>
      <section jpPanel="Agent Cybersécurité">
        @if (security.value(); as s) {
          <p class="small">{{ s['notice'] }}</p>
          @for (a of s['alerts']; track a.id) {
            <div [jpRow]="a.label + ' (' + a.count + ')'" [detail]="a.advice">
              <div class="actions">
                <span class="pill" [class]="a.state === 'open' ? (a.severity === 'critical' ? 'rose' : 'amber') : ''">{{
                  a.state === 'open' ? 'Ouverte' : 'Close'
                }}</span>
                @if (a.state === 'open' && !support()) {
                  <button class="btn small-btn" [jpAct]="() => close(a.id)">Clore</button>
                }
              </div>
            </div>
          } @empty {
            <p class="hint">Aucune alerte.</p>
          }
          <div class="actions">
            <button class="btn small-btn" [jpAct]="() => update('scan')">Analyser maintenant</button>
            @if (!support()) {
              <button class="btn small-btn" [jpAct]="togglePolicy">
                {{
                  s['policy'].pauseOnCritical
                    ? 'Ne plus suspendre automatiquement'
                    : 'Suspendre la file en cas d’alerte critique'
                }}
              </button>
            }
          </div>
        } @else {
          <jp-wait [source]="security" />
        }
      </section>
    </div>
    @if (!support()) {
      <section jpPanel="Mode support">
        <p>
          Pour te faire dépanner sur ce PC sans montrer ta recherche d’emploi. Offres, CV, mails et réglages se ferment
          dans tous les onglets ; il reste la santé du service, les journaux et cette aide.
        </p>
        @if (door.value(); as d) {
          @if (d['passwordSet']) {
            <details>
              <summary>Ce que le support pourra faire</summary>
              <ul>
                @for (right of d['rights']; track right) {
                  <li>{{ right }}</li>
                }
              </ul>
            </details>
            <form class="filter-row" (submit)="$event.preventDefault()">
              <label class="field">Durée<select [jpSelect]="durations" [(value)]="minutes"></select></label>
              <label class="field"
                >Ton mot de passe local<input
                  type="password"
                  name="password"
                  autocomplete="current-password"
                  [(ngModel)]="password"
              /></label>
              <button class="btn" [jpAct]="openSupport">Ouvrir le mode support</button>
            </form>
            <p class="hint">À la fin du temps, tout reste fermé jusqu’à ce que tu redonnes ce mot de passe.</p>
          } @else {
            <div jpNotice>Choisis d’abord un mot de passe local : lui seul referme le mode support.</div>
            <button class="btn" jpNav="security">Choisir un mot de passe</button>
          }
        } @else {
          <jp-wait [source]="door" />
        }
      </section>
      <jp-journal />
    }
  `,
})
export class Assist {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly files = inject(Files);
  protected readonly support = inject(Session).support;
  protected readonly services = SERVICES;
  protected readonly question = signal('');
  protected readonly answer = signal<Payload | null>(null);
  protected readonly maintenance = live(() => this.api.get('/api/support/maintenance'));
  protected readonly diagnostic = live(() => this.api.get('/api/support/diagnostic'));
  protected readonly security = live(() => this.api.get('/api/support/security'));

  protected readonly door = live(() => this.api.get('/api/support/session'));
  protected readonly durations = [
    ['15', '15 minutes'],
    ['30', '30 minutes'],
    ['60', '1 heure'],
    ['120', '2 heures'],
  ] as const;
  protected readonly minutes = signal<string>('30');
  protected readonly password = signal('');

  protected readonly openSupport = async (): Promise<void> => {
    const body = { open: true, minutes: Number(this.minutes()), password: this.password() };
    this.password.set('');
    await this.api.post('/api/support/session', body);
    location.reload();
  };
  protected readonly ask = async (): Promise<void> => {
    this.answer.set(await this.api.post('/api/support/ask', { question: this.question() }));
  };
  protected readonly exportBundle = async (): Promise<void> =>
    this.files.json('Diagnostic-JobPilot.json', await this.api.get('/api/support/bundle'));
  protected async update(operation: string, body: Payload = {}): Promise<void> {
    this.security.set(await this.api.post('/api/support/security/' + operation, { ...body, confirm: true }));
  }
  protected async close(id: string): Promise<void> {
    if (this.ui.confirm('Clore cette alerte après vérification ?')) await this.update('close', { id });
  }
  protected readonly togglePolicy = async (): Promise<void> => {
    if (!this.ui.confirm('Modifier la politique de confinement ?')) return;
    await this.update('policy', { pauseOnCritical: !this.security.value()!['policy'].pauseOnCritical });
  };
}
