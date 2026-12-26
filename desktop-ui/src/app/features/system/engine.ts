import { Component, computed, inject } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const STATES: Record<string, string> = {
  absent: 'Non installé',
  inconnu: 'Empreinte illisible',
  'a-approuver': 'À approuver',
  approuve: 'Approuvé',
  modifie: 'Modifié depuis ton accord',
};

/** Moteur IA de ce PC : ce qui peut tourner maintenant, avec quelle mémoire, et ce que tu as approuvé. */
@Component({
  selector: 'jp-engine',
  imports: [KIT],
  template: `
    <div jpHead="Moteur local" desc="Un modèle d’IA est facultatif : les règles répondent toujours sans lui."></div>
    @if (page.value(); as d) {
      <section class="aurora-report-grid" aria-label="État du moteur">
        <article jpKpi="Réponses données par" [value]="usesModel() ? 'Modèle local' : 'Règles'"></article>
        <article jpKpi="Mémoire libre (Mio)" [value]="d['plan'].freeMiB"></article>
        <article jpKpi="Mode de ce PC" [value]="tier()?.label ?? '—'"></article>
        <article jpKpi="Demandes en attente" [value]="d['pool'].waiting"></article>
      </section>
      <section jpPanel="Choix du moteur">
        @if (!d['reachable']) {
          <p class="hint">Ollama ne répond pas sur ce PC. Les règles restent actives.</p>
        }
        @for (reason of d['plan'].reasons; track reason) {
          <p class="hint">{{ reason }}</p>
        }
        <div class="split">
          <label class="field">Moteur<select [jpSelect]="modes" [(value)]="form().mode"></select></label>
          <label class="field"
            >Modèle installé<select [jpSelect]="models()" blank="Aucun" [(value)]="form().model"></select
          ></label>
          <label class="field"
            >Appels par jour<input type="number" min="1" max="10" [(ngModel)]="form().localLimit"
          /></label>
        </div>
        <jp-conflict [form]="form" />
        <div class="actions">
          <button class="btn primary" [jpAct]="save">Enregistrer</button>
          <button class="btn" [jpAct]="measure">Mesurer sur ce PC</button>
          <button class="btn" [jpAct]="page.reload">Actualiser</button>
        </div>
        <p class="muted">
          La mesure utilise un exercice fictif. Aucun appel payant, aucun téléchargement. Si la mémoire manque pendant
          un calcul, il est arrêté et les règles prennent le relais.
        </p>
      </section>
      <section jpPanel="Modes selon la mémoire">
        @for (t of d['tiers']; track t.id) {
          <div [jpRow]="t.label + (t.current ? ' · ce PC' : '')" [detail]="tierDetail(t)">
            <span class="pill" [class.green]="t.basis === 'mesuré'">{{
              t.basis === 'mesuré' ? 'Mesuré ici' : 'Hypothèse'
            }}</span>
          </div>
        }
      </section>
      <section jpPanel="Où part le travail">
        @for (p of d['placement']; track p.place) {
          <div [jpRow]="p.place" [detail]="p.tasks.join(', ')"></div>
        }
        <p class="muted">Un autre PC ne reçoit que des listes de compétences. Ni CV, ni message, ni clé.</p>
      </section>
      <section jpPanel="Composants installés">
        <p class="muted">
          Vérifie la source et la licence avant d’approuver. Un modèle non approuvé, ou remplacé depuis, n’est jamais
          chargé.
        </p>
        @for (c of d['components']; track c.id) {
          <div [jpRow]="c.name + ' · ' + c.use" [detail]="componentDetail(c)">
            <div class="actions">
              <span class="pill" [class.green]="c.state === 'approuve'" [class.rose]="c.state === 'modifie'">{{
                states[c.state]
              }}</span>
              <a class="btn small-btn" target="_blank" rel="noopener noreferrer" [href]="c.source | safe">Source</a>
              @if (c.state === 'a-approuver' || c.state === 'modifie') {
                <button class="btn small-btn" [jpAct]="() => approve(c)">Approuver {{ c.name }}</button>
              }
              @if (c.state === 'approuve') {
                <button class="btn small-btn" [jpAct]="() => revoke(c)">Retirer l’accord</button>
              }
            </div>
          </div>
        }
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Engine {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly states = STATES;
  protected readonly modes = [
    ['rules', 'Règles seulement'],
    ['local', 'Modèle local, règles en secours'],
  ] as const;
  protected readonly page = live(() => this.api.get('/api/inference/engine'));
  protected readonly form = editable(() => {
    const s = this.page.value()?.['settings'] ?? {};
    return {
      mode: s.mode === 'rules' || !s.mode ? 'rules' : (s.mode as string),
      model: (s.model ?? '') as string,
      localLimit: (s.localLimit ?? 3) as number,
    };
  });
  protected readonly tier = computed(() => (this.page.value()?.['tiers'] as Payload[])?.find((t) => t['current']));
  protected readonly usesModel = computed(() => {
    const d = this.page.value();
    return d?.['settings'].mode !== 'rules' && d?.['plan'].engine === 'local';
  });
  protected readonly models = computed(() =>
    ((this.page.value()?.['components'] ?? []) as Payload[])
      .filter((c) => c['kind'] === 'Modèle')
      .map((c) => c['name'] as string),
  );
  protected tierDetail(t: Payload): string {
    const m = t['measured'];
    return [
      t['model']
        ? 'Modèle possible : ' + t['model']
        : t['modelMiB']
          ? 'Aucun modèle installé. Taille conseillée : ' + Math.round(t['modelMiB'] / 1024) + ' Go au plus'
          : 'Règles seulement',
      m && m.tokensPerSecond ? m.tokensPerSecond + ' jetons par seconde' : '',
      m && m.usedMiB ? m.usedMiB + ' Mio utilisés au plus' : '',
    ]
      .filter(Boolean)
      .join(' · ');
  }
  protected componentDetail(c: Payload): string {
    return 'Licence : ' + c['licence'] + (c['digest'] ? ' · Empreinte ' + c['digest'].slice(0, 12) : '');
  }
  protected readonly save = async (): Promise<void> => {
    await this.form.save((f) => this.api.post('/api/inference/config', { ...f, localLimit: Number(f.localLimit) }));
    await this.page.reload();
    this.ui.toast('Moteur enregistré.');
  };
  protected readonly measure = async (): Promise<void> => {
    if (!this.ui.confirm('Lancer un court exercice fictif avec le modèle local ?')) return;
    await this.api.post('/api/inference/measure', { confirm: true });
    await this.page.reload();
  };
  protected async approve(c: Payload): Promise<void> {
    if (!this.ui.confirm('Approuver ' + c['name'] + ' sous licence « ' + c['licence'] + ' » ?')) return;
    await this.api.post('/api/components/approve', { id: c['id'], digest: c['digest'], confirm: true });
    await this.page.reload();
  }
  protected async revoke(c: Payload): Promise<void> {
    if (!this.ui.confirm('Retirer ton accord pour ' + c['name'] + ' ?')) return;
    await this.api.post('/api/components/revoke', { id: c['id'], confirm: true });
    await this.page.reload();
  }
}
