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
        <article jpKpi="Mémoire vive libre (Mio)" [value]="d['plan'].freeMiB"></article>
        <article jpKpi="Carte graphique (Mio)" [value]="d['plan'].vramMiB"></article>
        <article jpKpi="Mode de ce PC" [value]="tier()?.label ?? '—'"></article>
        <article jpKpi="Demandes en attente" [value]="d['pool'].waiting"></article>
      </section>
      <div [jpNotice]="d['state'].code === 'ready' ? 'green' : 'warn'" id="engine-state">
        {{ d['state'].message }} {{ d['state'].action }}
        @if (d['state'].code === 'approval') {
          @if (pending(); as c) {
            <button class="btn small-btn primary" [jpAct]="approvePending">Approuver {{ c['name'] }}</button>
          }
        }
      </div>
      <section jpPanel="Matériel">
        @for (g of d['gpus']; track $index) {
          <div
            [jpRow]="g.name"
            [detail]="
              g.vendor +
              ' · ' +
              (g.vramMiB ? round(g.vramMiB / 1024) + ' Go de mémoire graphique' : 'mémoire graphique non lue')
            "
          ></div>
        } @empty {
          <p class="hint">
            {{ d['gpus'] ? 'Aucune carte graphique lue sur ce PC.' : 'Lecture de la carte graphique en cours…' }}
          </p>
        }
        @for (m of d['loaded']; track m.name) {
          <div
            [jpRow]="m.name + ' · chargé'"
            [detail]="m.sizeMiB + ' Mio, dont ' + m.vramMiB + ' sur la carte · contexte ' + (m.context ?? '—')"
          >
            <span class="pill" [class]="m.gpuPercent > 90 ? 'green' : 'amber'">{{ m.gpuPercent }} % carte</span>
          </div>
        }
      </section>
      <section jpPanel="Choix du moteur">
        @for (reason of d['plan'].reasons; track reason) {
          <p class="hint">{{ reason }}</p>
        }
        <div class="split">
          <label class="field">Moteur<select [jpSelect]="modes" [(value)]="form().mode"></select></label>
          <label class="field"
            >Modèle installé<select [jpSelect]="models()" blank="Aucun" [(value)]="form().model"></select
          ></label>
          <label class="field"
            >Appels par jour et par agent<input type="number" min="1" max="2000" [(ngModel)]="form().localLimit"
          /></label>
          <label class="field"
            >Minutes de calcul par jour et par agent<input
              type="number"
              min="1"
              max="1440"
              [(ngModel)]="form().minutesPerDay"
          /></label>
          <label class="field"
            >Contexte (jetons)<select [jpSelect]="contexts" [(value)]="form().context"></select
          ></label>
          <label class="field"
            >Garder le modèle en mémoire (minutes)<input
              type="number"
              min="0"
              max="60"
              [(ngModel)]="form().keepMinutes"
          /></label>
        </div>
        <h3>Par agent</h3>
        <p class="hint">Laisse vide pour suivre les réglages ci-dessus.</p>
        @for (a of agentRows(); track a.role) {
          <div class="split" [attr.data-engine-agent]="a.role">
            <label class="field"
              >{{ a.name }} · modèle<select
                [jpSelect]="models()"
                blank="Comme ci-dessus"
                [(value)]="form().agents[a.role].model"
              ></select>
            </label>
            <label class="field"
              >{{ a.name }} · appels par jour<input
                type="number"
                min="1"
                max="2000"
                [placeholder]="a.use.limit"
                [(ngModel)]="form().agents[a.role].callsPerDay"
            /></label>
            <p class="small">
              Aujourd’hui : {{ a.use.calls }} / {{ a.use.limit }} appel(s){{
                a.use.failed ? ', dont ' + a.use.failed + ' sans réponse' : ''
              }}
              · {{ a.use.minutes }} / {{ a.use.minutesLimit }} min · {{ a.use.tokens }} jetons écrits
            </p>
          </div>
        }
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
      localLimit: (s.localLimit ?? 20) as number,
      minutesPerDay: (s.minutesPerDay ?? 60) as number,
      context: String(s.context ?? 2048),
      keepMinutes: (s.keepMinutes ?? 0) as number,
      agents: Object.fromEntries(
        Object.entries((s.agents ?? {}) as Record<string, Payload>).map(([role, x]) => [
          role,
          { model: (x['model'] ?? '') as string, callsPerDay: x['callsPerDay'] as number | null },
        ]),
      ),
    };
  });
  protected readonly contexts = ['1024', '2048', '4096', '8192', '16384', '32768'];
  protected readonly round = Math.round;
  protected readonly agentRows = computed(() => {
    const d = this.page.value();
    return Object.entries((d?.['agents'] ?? {}) as Record<string, string>).map(([role, name]) => ({
      role,
      name,
      use: d!['usage'][role] as Payload,
    }));
  });
  /** Modèle choisi mais pas encore approuvé : la seule étape qui manque au premier lancement. */
  protected readonly pending = computed(() =>
    ((this.page.value()?.['components'] ?? []) as Payload[]).find(
      (c) => c['name'] === this.page.value()?.['state'].model && c['state'] !== 'approuve',
    ),
  );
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
    await this.form.save((f) =>
      this.api.post('/api/inference/config', {
        ...f,
        model: f.model || undefined,
        localLimit: Number(f.localLimit),
        minutesPerDay: Number(f.minutesPerDay),
        context: Number(f.context),
        keepMinutes: Number(f.keepMinutes),
        agents: Object.fromEntries(
          Object.entries(f.agents).map(([role, x]) => [
            role,
            { model: x.model || null, callsPerDay: x.callsPerDay ? Number(x.callsPerDay) : null },
          ]),
        ),
      }),
    );
    await this.page.reload();
    this.ui.toast('Moteur enregistré.');
  };
  protected readonly measure = async (): Promise<void> => {
    if (!this.ui.confirm('Lancer un court exercice fictif avec le modèle local ?')) return;
    await this.api.post('/api/inference/measure', { confirm: true });
    await this.page.reload();
  };
  protected readonly approvePending = (): Promise<void> => this.approve(this.pending()!);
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
