import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Api } from '../../core/api';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-prepare',
  imports: [KIT],
  template: `
    <div
      jpHead="Préparer un entretien"
      desc="Une fiche par offre : le CV envoyé, tes preuves, les écarts et les questions."
    ></div>
    @if (jobs().length) {
      <section jpPanel="Choisir l’offre">
        <div class="filter-row">
          <label class="field">Offre<select [jpSelect]="jobs()" [(value)]="job"></select></label>
          <label class="field"
            >Langue<select
              [jpSelect]="[
                ['fr', 'Français'],
                ['en', 'Anglais'],
              ]"
              [(value)]="language"
            ></select
          ></label>
          <button class="btn primary" [jpAct]="show">Préparer la fiche</button>
          <button class="btn" jpNav="interviews">S’entraîner</button>
        </div>
      </section>
    } @else {
      <p class="hint">Ajoute d’abord une offre.</p>
    }
    @if (sheet(); as p) {
      <div class="split">
        <section [jpPanel]="p['title']">
          @for (w of p['warnings']; track $index) {
            <p class="notice warn">{{ w }}</p>
          }
          <div
            [jpRow]="p['cv'].label"
            [detail]="
              p['cv'].exact
                ? 'Version transmise, révision ' + p['cv'].revision
                : 'CV actuel du profil : aucune version transmise n’est connue'
            "
          >
            <span class="pill" [class]="p['cv'].exact ? 'green' : 'amber'">{{
              p['cv'].exact ? 'Exact' : 'À vérifier'
            }}</span>
          </div>
          <div
            jpRow="Rendez-vous"
            [detail]="
              p['interview']
                ? (p['interview'].start | moment) + ' · dans ' + p['interview'].daysLeft + ' jour(s)'
                : 'Aucun créneau d’entretien citant cette entreprise dans l’agenda'
            "
          ></div>
          @if (p['job'].source) {
            <small>{{ p['labels'].source }} : {{ p['job'].source }}</small>
          }
        </section>
        <section [jpPanel]="p['labels'].strengths">
          @for (s of p['strengths']; track s.skill) {
            <div [jpRow]="s.skill" [detail]="s.evidence">
              <span class="pill">{{ s.importance }}</span>
            </div>
          } @empty {
            <p class="hint">Rien à signaler.</p>
          }
        </section>
        <section [jpPanel]="p['labels'].gaps">
          @for (g of p['gaps']; track g.skill) {
            <div [jpRow]="g.skill" [detail]="g.source">
              <span class="pill amber">{{ g.importance }}</span>
            </div>
          } @empty {
            <p class="hint">Rien à signaler.</p>
          }
        </section>
        <section [jpPanel]="p['labels'].questions">
          @for (q of p['questions']; track $index) {
            <div [jpRow]="q.prompt" [detail]="'Niveau ' + q.level + ' · ' + q.why.join(' ; ')"></div>
          } @empty {
            <p class="hint">Rien à signaler.</p>
          }
        </section>
        @for (key of ['ask', 'unknown']; track key) {
          <section [jpPanel]="p['labels'][key]">
            @for (line of p[key]; track $index) {
              <p>• {{ line }}</p>
            } @empty {
              <p class="hint">Rien à signaler.</p>
            }
          </section>
        }
      </div>
    }
  `,
})
export class Prepare {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  protected readonly jobs = computed(() =>
    [...this.store.jobs()]
      .sort((a, b) => Number(b.status === 'Entretien') - Number(a.status === 'Entretien'))
      .slice(0, 500)
      .map((j) => [j.id, (j.status === 'Entretien' ? '★ ' : '') + j.title + ' — ' + j.company] as const),
  );
  protected readonly job = linkedSignal<string>(() => this.jobs()[0]?.[0] ?? '');
  protected readonly language = signal('fr');
  protected readonly sheet = signal<Payload | null>(null);
  protected readonly show = async (): Promise<void> => {
    this.sheet.set(await this.api.get('/api/interviews/pack', { jobId: this.job(), language: this.language() }));
  };
}
