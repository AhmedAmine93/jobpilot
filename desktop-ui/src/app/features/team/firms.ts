import { Component, computed, inject, input, signal } from '@angular/core';
import { Api } from '../../core/api';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

/** Cabinets de recrutement, chasseurs et agences, depuis l'annuaire public des entreprises. */
@Component({
  selector: 'jp-firms',
  imports: [KIT],
  template: `
    <section jpPanel="Cabinets et chasseurs">
      <p class="muted">
        Source : annuaire public des entreprises. On garde l’organisation, jamais le nom de ses dirigeants.
      </p>
      <div class="split">
        <label class="field">Département<input maxlength="3" placeholder="93" [(ngModel)]="departement" /></label>
        <label class="field">Type<select [jpSelect]="kinds()" blank="Tous" [(value)]="kind"></select></label>
        <label class="field">Nom (facultatif)<input [(ngModel)]="query" /></label>
      </div>
      <button class="btn" [jpAct]="search">Chercher des cabinets</button>
      @if (found(); as list) {
        @for (f of list; track f['siren']) {
          <div [jpRow]="f['name']" [detail]="f['kind'] + ' · ' + f['city']">
            <div class="actions">
              <a class="btn small-btn" target="_blank" rel="noopener noreferrer" [href]="f['source'] | safe">Fiche</a>
              @if (!followed(f)) {
                <button class="btn small-btn" [jpAct]="() => act('follow-firm', f)">Suivre {{ f['name'] }}</button>
              }
            </div>
          </div>
        } @empty {
          <p class="hint">Aucun cabinet trouvé avec ces critères.</p>
        }
      }
      <h3>Suivis</h3>
      @for (f of data()['firms']; track f.siren) {
        <div
          [jpRow]="f.name"
          [detail]="
            f.kind + ' · ' + f.city + ' · ' + f.publications + ' publication(s) · ' + f.contacts + ' contact(s)'
          "
        >
          <div class="actions">
            @if (f.opposed) {
              <span class="pill rose">Ne plus contacter</span>
            } @else {
              <button
                class="btn small-btn"
                [jpAct]="() => act('oppose-firm', f, 'Ne plus jamais contacter ce cabinet, ni aucun de ses contacts ?')"
              >
                Ne plus contacter
              </button>
              <button class="btn small-btn" [jpAct]="() => act('forget-firm', f, 'Ne plus suivre ce cabinet ?')">
                Ne plus suivre
              </button>
            }
          </div>
        </div>
      } @empty {
        <p class="hint">Aucun cabinet suivi.</p>
      }
    </section>
  `,
})
export class Firms {
  readonly data = input.required<Payload>();
  readonly done = input.required<() => Promise<unknown>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected departement = '';
  protected query = '';
  protected kind = '';
  protected readonly found = signal<Payload[] | null>(null);
  protected readonly kinds = computed(() => Object.entries(this.data()['firmKinds'] as Record<string, string>));
  protected followed(f: Payload): boolean {
    return (this.data()['firms'] as Payload[]).some((x) => x['siren'] === f['siren']);
  }
  private call(operation: string, body: Payload): Promise<Payload> {
    return this.api.post('/api/watcher/' + operation, { ...body, profileId: this.store.profile().id });
  }
  protected readonly search = async (): Promise<void> => {
    const { departement, query, kind } = this;
    this.found.set((await this.call('firms', { departement: departement.trim(), query, kind }))['firms']);
  };
  protected async act(operation: string, f: Payload, question = ''): Promise<void> {
    if (question && !this.ui.confirm(question)) return;
    await this.call(operation + '/' + f['siren'], { confirm: true });
    await this.done()();
  }
}
