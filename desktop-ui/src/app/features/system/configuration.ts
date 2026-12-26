import { Component, inject } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const LEVELS: Record<string, string> = { bloquant: 'Bloquant', attention: 'À voir', info: 'Info' };

/** Compare deux valeurs d'un réglage et ne garde que les lignes qui changent. */
export function changes(before: unknown, after: unknown, path = ''): string[] {
  const object = (v: unknown): v is Payload => !!v && typeof v === 'object';
  if (object(before) || object(after)) {
    const a: Payload = object(before) ? before : {};
    const b: Payload = object(after) ? after : {};
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) =>
      changes(a[k], b[k], path ? path + ' › ' + k : k),
    );
  }
  if (before === after) return [];
  const show = (v: unknown) =>
    v === undefined || v === null || v === '' ? 'vide' : (typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 80);
  return [(path ? path + ' : ' : '') + show(before) + ' → ' + show(after)];
}

@Component({
  selector: 'jp-configuration',
  imports: [KIT],
  template: `
    <div jpHead="Configuration" desc="Tous les réglages, ce qui coince et ce qui a changé."></div>
    @if (page.value(); as d) {
      <section jpPanel="Diagnostic">
        @for (c of d['checks']; track c.text) {
          <div [jpRow]="c.text">
            <div class="actions">
              <span class="pill" [class.rose]="c.level === 'bloquant'">{{ levels[c.level] }}</span>
              <button class="btn small-btn" [jpNav]="c.screen">Ouvrir le réglage</button>
            </div>
          </div>
        } @empty {
          <p class="hint">Aucune incohérence trouvée dans tes réglages.</p>
        }
        <button class="btn" [jpAct]="page.reload">Vérifier à nouveau</button>
      </section>
      <div class="settings-grid">
        @for (s of d['sections']; track s.label) {
          <section [jpPanel]="s.label">
            @for (v of s.values; track v[0]) {
              <div [jpRow]="v[0]" [detail]="text(v[1])"></div>
            }
            <button class="btn small-btn" [jpNav]="s.screen">Modifier : {{ s.label }}</button>
          </section>
        }
      </div>
      <section jpPanel="Historique des changements">
        <p class="muted">
          Les clés et mots de passe n’y figurent jamais. Revenir en arrière repasse par les mêmes contrôles qu’un
          changement normal.
        </p>
        @for (h of d['history']; track h.id) {
          <div [jpRow]="h.label + ' · ' + (h.at | moment)" [detail]="diff(h)">
            @if (h.restorable) {
              <button class="btn small-btn" [jpAct]="() => restore(h)">Revenir à l’ancienne valeur</button>
            }
          </div>
        } @empty {
          <p class="hint">Aucun changement enregistré pour l’instant.</p>
        }
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Configuration {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly levels = LEVELS;
  protected readonly page = live(() => this.api.get('/api/configuration'));
  protected readonly text = (v: string | number): string => String(v);
  protected diff(h: Payload): string {
    const lines = changes(h['before'], h['after']);
    return lines.slice(0, 4).join(' · ') + (lines.length > 4 ? ' · et ' + (lines.length - 4) + ' autre(s)' : '');
  }
  protected async restore(h: Payload): Promise<void> {
    const question = h['opensSpending']
      ? 'Attention : ce retour autorise de nouveau des appels payants. Confirmer ?'
      : 'Revenir à l’ancienne valeur de « ' + h['label'] + ' » ?';
    if (!this.ui.confirm(question)) return;
    const body = { id: h['id'], confirm: true, paidConsent: h['opensSpending'] === true };
    await this.api.post('/api/configuration/restore', body);
    await this.page.reload();
    this.ui.toast('Réglage restauré.');
  }
}
