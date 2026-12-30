import { Component, inject, input } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { Assistant } from '../../core/assistant';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

/** Voix, synthèses et mémoire de Reporting. */
@Component({
  selector: 'jp-report-settings',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    <section jpPanel="Voix">
      @if (voice(); as v) {
        @if (v['ready']) {
          <div jpNotice="green">
            Voix prête sur ce PC : écoute par {{ v['hear'].label }},
            {{ v['say'] ? 'lecture par ' + v['say'].label : 'lecture par la voix de l’appareil' }}. Rien n’est envoyé
            sur Internet, aucun son n’est gardé.
          </div>
        } @else {
          <div jpNotice="warn">
            Les appels ont besoin d’un module local. Ferme JobPilot, lance
            <code>{{ v['command'] }}</code> puis rouvre-le.
          </div>
        }
        @if (v['problem']) {
          <div jpNotice="warn">{{ v['problem'] }}</div>
        }
        <label class="check"
          ><input type="checkbox" [disabled]="!v['ready']" [(ngModel)]="talk().enabled" /> Autoriser JobPilot à
          transcrire ma voix sur ce PC pendant un appel</label
        >
        <label class="check"
          ><input type="checkbox" [disabled]="!v['ready']" [(ngModel)]="talk().calls" /> Reporting peut m’appeler
          lorsqu’un agent est bloqué, une fois par heure au plus</label
        >
        <label class="field">Vitesse de lecture<select [jpSelect]="speeds" [(value)]="talk().speed"></select> </label>
        <button class="btn small-btn" [jpAct]="saveVoice">Enregistrer la voix</button>
      } @else {
        <p class="hint">Lecture en cours…</p>
      }
    </section>
    <section jpPanel="Ce que Reporting retient">
      <p class="hint">
        Tes préférences, écrites par toi. Reporting ne retient rien de lui-même. Une clé ou un mot de passe est refusé.
      </p>
      @for (m of overview()['memories']; track m.id) {
        <div [jpRow]="m.text">
          <button class="btn small-btn" [jpAct]="() => forget(m.id)">Oublier</button>
        </div>
      }
      <div class="chat-form">
        <input
          maxlength="300"
          placeholder="Ex. Je préfère les postes à Saint-Denis"
          aria-label="Préférence à retenir"
          [(ngModel)]="note"
          (keydown.enter)="keep.click()"
        />
        <button #keep class="btn" [jpAct]="remember">Retenir</button>
      </div>
    </section>
    <section jpPanel="Synthèses et conservation">
      <label class="field"
        >Synthèse périodique (notification locale)<select [jpSelect]="digests" [(value)]="settings().digest"></select>
      </label>
      <label class="field"
        >Conserver les échanges (jours)<input type="number" min="1" max="365" [(ngModel)]="settings().retentionDays"
      /></label>
      <div class="actions">
        <button class="btn small-btn" [jpAct]="saveSettings">Enregistrer</button>
        <button class="btn small-btn danger" [jpAct]="clear">Effacer toutes les conversations</button>
      </div>
    </section>
  `,
})
export class ReportSettings {
  readonly overview = input.required<Payload>();
  readonly done = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected note = '';
  protected readonly digests = [
    ['off', 'Aucune'],
    ['daily', 'Chaque jour'],
    ['weekly', 'Chaque semaine'],
  ] as const;
  protected readonly speeds = [
    ['0.85', 'Lente'],
    ['1', 'Normale'],
    ['1.15', 'Rapide'],
    ['1.3', 'Très rapide'],
  ] as const;
  private readonly assistant = inject(Assistant);
  protected readonly voice = this.assistant.voice;
  protected readonly talk = editable(() => {
    const s: Payload = this.voice()?.['settings'] ?? {};
    return { enabled: !!s['enabled'], calls: !!s['calls'], speed: String(s['speed'] ?? 1) };
  });
  protected readonly settings = editable(() => {
    const s: Payload = this.overview()['settings'];
    return { digest: s['digest'] as string, retentionDays: s['retentionDays'] as number };
  });

  protected readonly saveVoice = async (): Promise<void> => {
    this.voice.set(await this.talk.save((f) => this.api.patch('/api/voice', { ...f, speed: Number(f.speed) })));
    this.ui.toast('Voix enregistrée.');
  };
  protected readonly remember = async (): Promise<void> => {
    if (!this.note.trim()) throw new Error('Écris ce que Reporting doit retenir.');
    await this.api.post('/api/assistant/memories', { text: this.note });
    this.note = '';
    await this.done()();
  };
  protected async forget(id: string): Promise<void> {
    await this.api.delete('/api/assistant/memories/' + encodeURIComponent(id));
    await this.done()();
  }
  protected readonly clear = async (): Promise<void> => {
    if (!this.ui.confirm('Effacer toutes tes conversations avec Reporting ? Elles ne pourront pas être retrouvées.'))
      return;
    await this.api.post('/api/reporting/clear', { confirm: true });
    this.assistant.current.set('');
    await this.done()();
  };
  protected readonly saveSettings = async (): Promise<void> => {
    const before = this.overview()['settings'].digest;
    const { digest } = this.settings();
    if (digest !== 'off' && digest !== before && !this.ui.confirm('Recevoir cette synthèse dans les notifications ?'))
      return;
    await this.settings.save((f) =>
      this.api.patch('/api/reporting/settings', { ...f, retentionDays: Number(f.retentionDays), confirm: true }),
    );
    await this.done()();
    this.ui.toast('Réglages enregistrés.');
  };
}
