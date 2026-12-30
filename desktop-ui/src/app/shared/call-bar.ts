import { Component, computed, effect, inject, untracked } from '@angular/core';
import { PHASES } from '../../../../public/voice-call.mjs';
import { Assistant } from '../core/assistant';
import { Payload } from '../core/models';
import { KIT } from './kit';

/** Appel en cours ou entrant, visible sur tous les écrans tant que le micro peut servir. */
@Component({
  selector: 'jp-call-bar',
  imports: [KIT],
  template: `
    @if (call.ringing(); as ring) {
      <section class="call-bar" role="alertdialog" aria-label="Reporting t’appelle">
        <div class="call-who">
          <strong>Reporting t’appelle</strong>
          <small>Un agent est bloqué et attend une décision.</small>
        </div>
        <div class="actions">
          <button class="btn small-btn primary" type="button" [disabled]="!call.voice()" (click)="answer(ring)">
            Répondre
          </button>
          <button class="btn small-btn" type="button" (click)="call.settle(ring)">Plus tard</button>
        </div>
      </section>
    }
    @if (call.call(); as c) {
      <section class="call-bar" role="region" aria-label="Appel avec Reporting">
        <div class="call-who with-face">
          <span class="face" [attr.data-phase]="c.phase" aria-hidden="true"><i></i></span>
          <strong>
            <span class="mic" [class.on]="c.mic" [style.--level]="level()" aria-hidden="true"></span>
            Reporting
          </strong>
          <small role="status">{{ phases[c.phase] }} · {{ c.mic ? 'micro ouvert' : 'micro fermé' }}</small>
        </div>
        @if (c.heard) {
          <p class="call-line"><b>Toi :</b> {{ c.heard }}</p>
        }
        @if (c.answer) {
          <p class="call-line"><b>Reporting :</b> {{ c.answer }}</p>
        }
        @if (c.error) {
          <p class="call-line warn" role="alert">{{ c.error }}</p>
        }
        @if (c.voice === 'none' && c.phase !== 'ended') {
          <p class="call-line">Aucune voix installée : les réponses s’affichent ici, sans être lues.</p>
        }
        <div class="actions">
          @if (c.phase === 'ended') {
            <button class="btn small-btn" type="button" (click)="call.dismiss()">Fermer</button>
          } @else {
            <button class="btn small-btn" type="button" [attr.aria-pressed]="c.muted" (click)="call.mute(!c.muted)">
              {{ c.muted ? 'Rouvrir le micro' : 'Couper le micro' }}
            </button>
            @if (c.phase === 'speaking' || c.phase === 'thinking') {
              <button class="btn small-btn" type="button" (click)="call.interrupt()">L’interrompre</button>
            }
            <button class="btn small-btn danger" type="button" (click)="call.hangup()">Raccrocher</button>
          }
        </div>
      </section>
    }
  `,
})
export class CallBar {
  protected readonly call = inject(Assistant);
  protected readonly phases = PHASES;
  protected readonly level = computed(() => Math.min(1, (this.call.call()?.level ?? 0) * 8).toFixed(2));

  constructor() {
    effect(() => {
      if (this.call.ringing()) untracked(() => void this.call.loadVoice().catch(() => {}));
    });
  }
  protected answer(ring: Payload): void {
    this.call.start();
    void this.call.settle(ring);
  }
}
