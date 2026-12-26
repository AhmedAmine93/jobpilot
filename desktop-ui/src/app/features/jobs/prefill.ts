import { Component, inject, input, OnInit, signal } from '@angular/core';
import { Api } from '../../core/api';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

/** Préremplir le formulaire d'un portail. JobPilot remplit, le candidat relit et envoie lui-même. */
@Component({
  selector: 'jp-prefill',
  imports: [KIT],
  template: `
    <div class="subsection">
      <h3>Préremplir un formulaire en ligne</h3>
      <p class="hint">
        Greenhouse et Lever. Une fenêtre s’ouvre sur ce PC, remplie avec ce dossier. Les questions personnelles restent
        vides. C’est toi qui cliques sur envoyer.
      </p>
      @if (window(); as w) {
        <div jpNotice>
          {{ w['portal'] }} :
          {{ w['released'] ? 'tu peux envoyer depuis la fenêtre.' : 'rempli, envoi encore bloqué.' }}
        </div>
        @if (w['toComplete'].length) {
          <p>À compléter dans la fenêtre : {{ w['toComplete'].join(', ') }}</p>
        }
        @if (w['refused'].length) {
          <p>Refusé par le formulaire : {{ w['refused'].join(', ') }}</p>
        }
        @if (w['captcha']) {
          <p class="hint">Ce portail affiche un contrôle anti-robot : à résoudre toi-même.</p>
        }
        <div class="actions">
          @if (!w['released']) {
            <button class="btn primary" [jpAct]="release">J’ai relu : débloquer l’envoi</button>
          }
          <button class="btn" [jpAct]="close">Fermer la fenêtre</button>
          <button class="btn" [jpAct]="refresh">Actualiser</button>
        </div>
      } @else {
        <label class="field">Lien du formulaire<input type="url" [(ngModel)]="url" /></label>
        <button class="btn" [jpAct]="preview">Lire le formulaire</button>
        @if (plan(); as p) {
          @for (f of p['fields']; track f.index) {
            <div [jpRow]="f.label || 'Champ sans libellé'" [detail]="f.value || f.reason">
              <span class="pill" [class.green]="f.value">{{ f.value ? f.source : 'Vide' }}</span>
            </div>
          }
          <button class="btn primary" [jpAct]="fill">Ouvrir et remplir</button>
        }
      }
    </div>
  `,
})
export class Prefill implements OnInit {
  readonly path = input.required<string>();
  readonly offer = input('');
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected url = '';
  protected readonly plan = signal<Payload | null>(null);
  protected readonly window = signal<Payload | null>(null);

  ngOnInit(): void {
    if (/greenhouse\.io|lever\.co/.test(this.offer())) this.url = this.offer();
    void this.refresh().catch(() => null);
  }
  private show(state: Payload): void {
    this.window.set(state['open'] ? state : null);
  }
  protected readonly refresh = async (): Promise<void> => this.show(await this.api.get(this.path() + '/prefill'));
  protected readonly preview = async (): Promise<void> => {
    if (!this.ui.confirm('Lire ce formulaire ? Rien n’y sera écrit.')) return;
    this.plan.set(await this.api.post(this.path() + '/prefill', { url: this.url.trim(), authorized: true }));
  };
  protected readonly fill = async (): Promise<void> => {
    if (!this.ui.confirm('Ouvrir la fenêtre et y écrire exactement ces valeurs ? Rien ne sera envoyé.')) return;
    const body = { digest: this.plan()!['digest'], confirm: true };
    this.plan.set(null);
    this.show(await this.api.post(this.path() + '/prefill-fill', body));
  };
  protected readonly release = async (): Promise<void> => {
    if (!this.ui.confirm('As-tu relu tout le formulaire ? Après ton accord, la fenêtre pourra envoyer.')) return;
    this.show(await this.api.post(this.path() + '/prefill-release', { confirm: true }));
    this.ui.toast('Envoie depuis la fenêtre, puis déclare ton dépôt ici.');
  };
  protected readonly close = async (): Promise<void> => this.show(await this.api.post(this.path() + '/prefill-close'));
}
