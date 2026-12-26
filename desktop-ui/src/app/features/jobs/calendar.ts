import { Component, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

interface Slot {
  start: string;
  end: string;
}
/** Convertit deux dates locales en intervalle UTC valide. */
export function utcSlot({ start, end }: Slot): Slot {
  if (!start || !end) throw new Error('Renseigne le début et la fin.');
  const from = new Date(start);
  const to = new Date(end);
  if (!(+from < +to)) throw new Error('Intervalle invalide.');
  return { start: from.toISOString(), end: to.toISOString() };
}

@Component({
  selector: 'jp-calendar',
  imports: [KIT],
  template: `
    <div
      jpHead="Disponibilités & agenda"
      desc="Consulte les conflits dans tes agendas et prépare les entretiens sans créer de rendez-vous externe."
    >
      <button class="btn" jpNav="settings">Paramètres des comptes</button>
      <button class="btn" [jpAct]="page.reload">Actualiser</button>
    </div>
    <div jpNotice>
      Fuseau de cette interface : {{ zone }}. Les heures sont stockées en UTC. Les synchronisations sont facultatives et
      ne lisent que les disponibilités des agendas principaux.
    </div>
    @if (page.value(); as c) {
      <section jpPanel="Agendas connectés">
        @for (s of c['sources']; track s.id) {
          <div class="status-row">
            <div>
              <strong>{{ s.id === 'google' ? 'Google Calendar' : 'Outlook Calendar' }}</strong>
              <p class="small">{{ sourceState(s, c) }}</p>
            </div>
            <button class="btn small-btn" [disabled]="!(s.enabled && s.connected)" [jpAct]="() => sync(s.id)">
              Consulter 7 jours
            </button>
          </div>
        }
        <p class="hint">
          La vérification ne tient compte que des lectures datant de moins de 15 minutes et couvrant le créneau demandé.
          Elle n’est pas une garantie de disponibilité.
        </p>
      </section>
      <section jpPanel="Vérifier un créneau">
        <div class="split">
          <label class="field">Début<input type="datetime-local" [(ngModel)]="query.start" /></label>
          <label class="field">Fin<input type="datetime-local" [(ngModel)]="query.end" /></label>
        </div>
        <button class="btn primary" [jpAct]="check">Vérifier</button>
        @if (result(); as r) {
          <div [jpNotice]="r['state'] === 'conflict' ? 'warn' : ''">
            {{ states[r['state']] ?? 'Disponibilité inconnue' }} · {{ r['start'] | moment }} → {{ r['end'] | moment }}
            @if (r['missing'].length) {
              · Sources à actualiser : {{ r['missing'].join(', ') }}
            }
          </div>
          @for (x of r['conflicts'] ?? []; track $index) {
            <p class="small">{{ x.source }} : {{ x.start | moment }} – {{ x.end | moment }}</p>
          }
        }
      </section>
      <section jpPanel="Créneau local ou entretien">
        <label class="field">Type<select [jpSelect]="kinds" [(value)]="block.kind"></select></label>
        <label class="field"
          >Libellé privé<input maxlength="150" placeholder="Entretien / indisponibilité" [(ngModel)]="block.label"
        /></label>
        <div class="split">
          <label class="field">Début<input type="datetime-local" [(ngModel)]="block.start" /></label>
          <label class="field">Fin<input type="datetime-local" [(ngModel)]="block.end" /></label>
        </div>
        <button class="btn primary" [jpAct]="add">Enregistrer le créneau</button>
        <p class="hint">
          Un entretien local génère un rappel dans les 30 minutes précédentes si le PC fonctionne. Aucun rendez-vous
          n’est créé sur Google ou Outlook.
        </p>
      </section>
      <section jpPanel="Créneaux locaux">
        @for (b of c['blocks']; track b.id) {
          <div [jpRow]="b.label" [detail]="(b.start | moment) + ' – ' + (b.end | moment)">
            <button class="btn small-btn danger" [jpAct]="() => remove(b.id)">Retirer</button>
          </div>
        } @empty {
          <div jpEmpty="Aucun créneau" desc="Ajoute tes indisponibilités et entretiens confirmés."></div>
        }
      </section>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Calendar {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  protected readonly page = live(() => this.api.get('/api/calendar'));
  protected readonly result = signal<Payload | null>(null);
  protected readonly query: Slot = { start: '', end: '' };
  protected readonly block = { kind: 'busy', label: '', start: '', end: '' };
  protected readonly kinds = [
    ['busy', 'Indisponibilité'],
    ['interview', 'Entretien confirmé par toi'],
  ] as const;
  protected readonly states: Record<string, string> = {
    conflict: 'Conflit détecté',
    'no-conflict-in-synced-calendars': 'Aucun conflit dans les agendas consultés',
  };

  protected sourceState(source: Payload, calendar: Payload): string {
    if (!source['enabled']) return 'Permission non autorisée';
    if (!source['connected']) return 'Reconnecte le compte';
    const last = calendar['snapshots']?.find((x: Payload) => x['provider'] === source['id']);
    if (!last) return 'Aucune lecture enregistrée';
    return `Dernière lecture : ${new Date(last.synced_at).toLocaleString('fr-FR')} · ${last.intervals.length} créneau(x) occupé(s)`;
  }
  protected async sync(provider: string): Promise<void> {
    const question = 'Consulter en lecture seule les disponibilités de ton agenda principal pour les 7 jours à venir ?';
    if (!this.ui.confirm(question)) return;
    this.page.set(await this.api.post('/api/calendar/sync', { provider, confirm: true }));
    this.result.set(null);
    this.ui.toast('Disponibilités synchronisées.');
  }
  protected readonly check = async (): Promise<void> => {
    this.result.set(await this.api.post('/api/calendar/check', utcSlot(this.query)));
  };
  protected readonly add = async (): Promise<void> => {
    await this.api.post('/api/calendar/blocks', {
      ...utcSlot(this.block),
      kind: this.block.kind,
      label: this.block.label,
    });
    Object.assign(this.block, { label: '', start: '', end: '' });
    this.result.set(null);
    await this.page.reload();
    this.ui.toast('Créneau enregistré localement.');
  };
  protected async remove(id: string): Promise<void> {
    if (!this.ui.confirm('Retirer ce créneau local ? Aucun calendrier externe ne sera modifié.')) return;
    await this.api.delete('/api/calendar/blocks/' + encodeURIComponent(id));
    this.result.set(null);
    await this.page.reload();
  }
}
