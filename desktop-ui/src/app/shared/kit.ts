import { Component, computed, Directive, inject, input, model, Pipe, PipeTransform, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { safeUrl } from '../../../../public/core.mjs';
import { Editable } from '../core/editable';
import { Live } from '../core/live';
import { Job } from '../core/models';
import { Ui } from '../core/ui';

/* Petits éléments communs. Ils s'appliquent à une balise existante pour garder un HTML simple et le design partagé. */

/** Date courte : 26/12/2026. */
@Pipe({ name: 'day' })
export class DayPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '—';
    return /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value.split('-').reverse().join('/')
      : new Date(value).toLocaleDateString('fr-FR');
  }
}
/** Date et heure. */
@Pipe({ name: 'moment' })
export class MomentPipe implements PipeTransform {
  transform(value: string | number | null | undefined): string {
    return value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
  }
}
/** Lien http(s) sûr, ou « # ». */
@Pipe({ name: 'safe' })
export class SafePipe implements PipeTransform {
  transform(value: unknown): string {
    return safeUrl(value) || '#';
  }
}
export const today = (): string => new Date().toLocaleDateString('en-CA');

/** Action asynchrone : bouton bloqué pendant l'appel, erreur affichée en bas de l'écran. */
@Directive({
  selector: 'button[jpAct]',
  host: {
    type: 'button',
    '(click)': 'run()',
    '[attr.aria-busy]': 'busy() || null',
    // Pas de « disabled » pendant l'action : le clavier perdrait sa place.
    '[attr.aria-disabled]': 'busy() || null',
    '[disabled]': 'disabled()',
  },
})
export class Act {
  readonly jpAct = input.required<() => unknown>();
  readonly disabled = input(false);
  protected readonly busy = signal(false);
  private readonly ui = inject(Ui);

  protected async run(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.jpAct()();
    } catch (error) {
      this.ui.fail(error);
    } finally {
      this.busy.set(false);
    }
  }
}

/** Ouvre un écran et ferme la fenêtre en cours. */
@Directive({ selector: 'button[jpNav]', host: { type: 'button', '[attr.data-nav]': 'jpNav()', '(click)': 'go()' } })
export class Nav {
  readonly jpNav = input.required<string>();
  readonly jpQuery = input<Record<string, string>>({});
  private readonly router = inject(Router);
  private readonly ui = inject(Ui);

  protected async go(): Promise<void> {
    const done = await this.router.navigate([this.jpNav()], { queryParams: this.jpQuery() });
    // null : l'écran était déjà ouvert, il reste à fermer la fenêtre.
    if (done === null) this.ui.dismiss();
  }
}

@Component({
  selector: 'div[jpHead]',
  host: { class: 'page-head' },
  template: `<div>
      <h1>{{ jpHead() }}</h1>
      <p>{{ desc() }}</p>
    </div>
    <div class="actions"><ng-content /></div>`,
})
export class Head {
  readonly jpHead = input.required<string>();
  readonly desc = input('');
}

/** Panneau : les éléments marqués « controls » vont dans l'en-tête, le reste dans le corps. */
@Component({
  selector: 'section[jpPanel]',
  host: { class: 'panel' },
  template: `<div class="panel-head">
      <h2>{{ jpPanel() }}</h2>
      <ng-content select="[controls]" />
    </div>
    <div [class]="flush() ? '' : 'panel-body stack'"><ng-content /></div>`,
})
export class Panel {
  readonly jpPanel = input.required<string>();
  /** Sans marge intérieure : pour un tableau ou une grille. */
  readonly flush = input(false);
}

@Component({
  selector: 'div[jpNotice]',
  host: { '[class]': "'notice ' + jpNotice()" },
  template: `<span class="note-icon">{{ jpNotice() === 'warn' ? '!' : 'ⓘ' }}</span>
    <p><ng-content /></p>`,
})
export class Notice {
  readonly jpNotice = input('');
}

@Component({
  selector: 'div[jpEmpty]',
  host: { class: 'empty' },
  template: `<div class="empty-icon">▧</div>
    <h3>{{ jpEmpty() }}</h3>
    <p>{{ desc() }}</p>
    <ng-content />`,
})
export class Empty {
  readonly jpEmpty = input.required<string>();
  readonly desc = input('');
}

@Component({
  selector: 'article[jpMetric]',
  host: { class: 'metric' },
  template: `<div class="metric-top">
      {{ jpMetric() }}<span class="metric-icon">{{ icon() }}</span>
    </div>
    <div class="metric-value">{{ value() }}</div>
    <div class="metric-note">{{ note() }}</div>`,
})
export class Metric {
  readonly jpMetric = input.required<string>();
  readonly value = input.required<string | number>();
  readonly note = input('');
  readonly icon = input('◫');
}

/** Ligne titre + détail, avec un état ou des boutons à droite. */
@Component({
  selector: 'div[jpRow]',
  host: { class: 'task-card' },
  template: `<div>
      <strong>{{ jpRow() }}</strong>
      @if (detail()) {
        <p class="small">{{ detail() }}</p>
      }
      <ng-content select="[more]" />
    </div>
    <ng-content />`,
})
export class Row {
  readonly jpRow = input.required<string>();
  readonly detail = input('');
}

const STATUS_TONES: Record<string, string> = {
  'Candidature envoyée': 'blue',
  'Réponse reçue': 'violet',
  Entretien: 'amber',
  'Offre reçue': 'green',
  Refus: 'rose',
  'À préparer': 'blue',
  'À reprendre': 'amber',
};
@Component({ selector: 'span[jpStatus]', host: { '[class]': 'tone()' }, template: `{{ jpStatus() }}` })
export class Status {
  readonly jpStatus = input.required<string>();
  protected readonly tone = computed(() => 'pill ' + (STATUS_TONES[this.jpStatus()] ?? ''));
}
@Component({ selector: 'span[jpScore]', host: { '[class]': 'tone()' }, template: `{{ jpScore() }} / 100` })
export class Score {
  readonly jpScore = input.required<number>();
  protected readonly tone = computed(
    () => 'score ' + (this.jpScore() >= 70 ? '' : this.jpScore() >= 48 ? 'mid' : 'low'),
  );
}

@Component({
  selector: 'a[jpOffer]',
  host: { class: 'btn', target: '_blank', rel: 'noopener noreferrer', '[href]': 'url()' },
  template: `{{ label() }}`,
})
export class OfferLink {
  readonly jpOffer = input.required<Job>();
  protected readonly url = computed(() => safeUrl(this.jpOffer()['url']) || '#');
  protected readonly label = computed(() => {
    const type = this.jpOffer()['linkType'];
    return type === 'source'
      ? 'Ouvrir l’annonce'
      : type === 'source probable'
        ? 'Lien probable · vérifier'
        : 'Rechercher l’annonce';
  });
}

/** En-tête d'une fenêtre, avec le bouton de fermeture. */
@Component({
  selector: 'div[jpDialogHead]',
  host: { class: 'dialog-header' },
  template: `<div class="dialog-top">
      <div>
        <ng-content select="[above]" />
        <h2>{{ jpDialogHead() }}</h2>
        <p>{{ desc() }}</p>
      </div>
      <button class="close" type="button" aria-label="Fermer" (click)="ui.dismiss()">×</button>
    </div>
    <ng-content />`,
})
export class DialogHead {
  readonly jpDialogHead = input.required<string>();
  readonly desc = input('');
  protected readonly ui = inject(Ui);
}

export type Choice = string | readonly [value: string, label: string];
/** Liste déroulante : <select [jpSelect]="choix" blank="Tous" [(value)]="filtre">. */
@Component({
  selector: 'select[jpSelect]',
  host: { '(change)': 'value.set($any($event.target).value)' },
  template: `@if (blank() !== null) {
      <option value="" [selected]="!value()">{{ blank() }}</option>
    }
    @for (choice of choices(); track choice[0]) {
      <option [value]="choice[0]" [selected]="choice[0] === value()">{{ choice[1] }}</option>
    }`,
})
export class Select {
  readonly jpSelect = input.required<readonly Choice[]>();
  readonly blank = input<string | null>(null);
  readonly value = model<string>('');
  protected readonly choices = computed(() => this.jpSelect().map((c) => (typeof c === 'string' ? [c, c] : c)));
}

/** Attente ou échec d'un chargement, avec un nouvel essai. */
@Component({
  selector: 'jp-wait',
  imports: [Act],
  template: `@if (source().failure()) {
      <div class="notice warn">
        <p>{{ source().failure() }}</p>
        <button class="btn small-btn" [jpAct]="source().reload">Réessayer</button>
      </div>
    } @else {
      <p class="hint" role="status">Chargement…</p>
    }`,
})
export class Wait {
  readonly source = input.required<Pick<Live<unknown>, 'failure' | 'reload'>>();
}

/** Barre de progression. */
@Component({
  selector: 'div[jpMeter]',
  host: { class: 'meter' },
  template: `<span [style.width.%]="jpMeter()"></span>`,
})
export class Meter {
  readonly jpMeter = input.required<number>();
}
/** Indicateur compact. */
@Component({
  selector: 'article[jpKpi]',
  host: { class: 'aurora-report-kpi' },
  template: `<small>{{ jpKpi() }}</small
    ><strong>{{ value() ?? '—' }}</strong>`,
})
export class Kpi {
  readonly jpKpi = input.required<string>();
  readonly value = input<string | number | null>();
}

/** Donnée modifiée ailleurs pendant la saisie : l'utilisateur choisit la version à garder. */
@Component({
  selector: 'jp-conflict',
  template: `@if (form().conflict()) {
    <div class="notice warn" role="alert">
      <div class="stack">
        <p>Cette fiche a été modifiée ailleurs pendant ta saisie. Rien n’a été écrasé.</p>
        <div class="actions">
          <button class="btn small-btn" type="button" (click)="form().keep()">Garder ma saisie</button>
          <button class="btn small-btn" type="button" (click)="form().reset()">Reprendre la version enregistrée</button>
        </div>
      </div>
    </div>
  }`,
})
export class Conflict {
  readonly form = input.required<Pick<Editable<unknown>, 'conflict' | 'keep' | 'reset'>>();
}

/** À importer dans chaque écran. */
export const KIT = [
  FormsModule,
  Conflict,
  Act,
  Nav,
  Head,
  Panel,
  Notice,
  Empty,
  Metric,
  Row,
  Status,
  Score,
  OfferLink,
  DialogHead,
  Select,
  Wait,
  Meter,
  Kpi,
  DayPipe,
  MomentPipe,
  SafePipe,
] as const;
