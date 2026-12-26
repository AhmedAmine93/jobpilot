import { NgComponentOutlet } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { normalize } from '../../../public/core.mjs';
import { Dialogs } from './core/dialogs';
import { MENU, Screen, SCREENS } from './core/menu';
import { Poller } from './core/poller';
import { Store } from './core/store';
import { Ui } from './core/ui';
import { KIT } from './shared/kit';

const THEME = 'jobpilot-theme';

@Component({
  selector: 'jp-root',
  imports: [RouterOutlet, NgComponentOutlet, KIT],
  host: { '(document:keydown)': 'shortcut($event)' },
  template: `
    <div class="shell">
      <aside class="sidebar" id="sidebar" [class.open]="menuOpen()">
        <div class="brand">
          <div class="brand-mark">J</div>
          <div>JobPilot<small>Career OS · Aurora Glass</small></div>
        </div>
        <input
          class="screen-search"
          id="screen-search"
          type="search"
          placeholder="Rechercher un écran…"
          aria-label="Rechercher un écran"
          autocomplete="off"
          [value]="search()"
          (input)="search.set($any($event.target).value)"
        />
        <nav id="nav">
          @for (group of menu(); track group.group) {
            @if (!search()) {
              <div class="navgroup">{{ group.group }}</div>
            }
            @for (screen of group.screens; track screen.id) {
              <button
                [jpNav]="screen.id"
                [class.active]="screen.id === current()?.id"
                [attr.aria-current]="screen.id === current()?.id ? 'page' : null"
              >
                <span class="nav-icon">{{ screen.icon }}</span> {{ screen.label }}
                <span class="nav-count">{{ badge(screen) }}</span>
              </button>
            }
          }
        </nav>
        <div class="sidebar-bottom">
          <div class="workspace">
            <span class="avatar">{{ initials() }}</span>
            <div>
              <strong>{{ store.ready() ? store.profile().name || 'Candidat' : 'Mon espace' }}</strong>
              <small>Données sur cet ordinateur</small>
            </div>
            <span class="online"></span>
          </div>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="mobile-menu" type="button" aria-label="Menu" (click)="menuOpen.set(!menuOpen())">☰</button>
          <div class="breadcrumb">
            Mon espace <span>/</span> <strong id="crumb">{{ current()?.title }}</strong>
          </div>
          <div class="top-actions">
            <span class="mode-tag"><span class="online"></span>PC local</span>
            <button class="top-search" type="button" (click)="searchOffers()">
              <span>⌕</span> Rechercher une offre <kbd>Ctrl K</kbd>
            </button>
            <button class="btn primary" [disabled]="!store.ready()" [jpAct]="dialogs.addOffer">
              + Ajouter une offre
            </button>
            <button
              class="iconbtn"
              type="button"
              title="Thème clair ou sombre"
              aria-label="Changer le thème"
              (click)="dark.set(!dark())"
            >
              ◐
            </button>
            <button class="iconbtn" jpNav="notifications" title="Notifications" aria-label="Notifications">♢</button>
            <button class="iconbtn round" jpNav="candidate" title="Profil" aria-label="Profil">◉</button>
          </div>
        </header>
        <main id="content">
          @if (store.ready()) {
            <div class="content">
              @if (store.data().demo) {
                <div jpNotice="warn">
                  DÉMONSTRATION — données fictives et temporaires. Ne saisis aucune donnée personnelle ; aucune
                  candidature réelle ne sera envoyée par JobPilot.
                </div>
              }
              @if (current(); as screen) {
                <details class="panel help">
                  <summary>Aide sur cet écran</summary>
                  <p class="hint">{{ screen.help }}</p>
                  <button class="btn small-btn" jpNav="pilotage">Centre de pilotage</button>
                </details>
              }
              <router-outlet />
            </div>
          } @else if (failure()) {
            <div jpEmpty="Impossible de charger JobPilot" [desc]="failure()">
              <button class="btn" [jpAct]="start">Réessayer</button>
            </div>
          } @else {
            <section class="loading">Chargement de ton espace carrière…</section>
          }
        </main>
      </div>
    </div>
    @if (ui.dialog(); as dialog) {
      <div class="overlay" (click)="ui.close()"></div>
      <div class="dialog" role="dialog" aria-modal="true" aria-label="Détails">
        <ng-container *ngComponentOutlet="dialog.component; inputs: dialog.inputs" />
      </div>
    }
    @if (ui.message(); as message) {
      <div class="toast" role="status" [class.err]="message.error">{{ message.text }}</div>
    }
  `,
})
export class App {
  protected readonly store = inject(Store);
  protected readonly ui = inject(Ui);
  protected readonly dialogs = inject(Dialogs);
  private readonly router = inject(Router);
  private readonly poller = inject(Poller);

  protected readonly search = signal('');
  protected readonly menuOpen = signal(false);
  protected readonly failure = signal('');
  protected readonly dark = signal(readTheme());
  protected readonly current = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map((e) => SCREENS.get(e.urlAfterRedirects.split(/[/?]/)[1])),
    ),
  );
  protected readonly menu = computed(() => {
    const query = normalize(this.search());
    return MENU.map((g) => ({ ...g, screens: g.screens.filter((s) => !query || normalize(s.label).includes(query)) }));
  });
  protected readonly initials = computed(() =>
    ((this.store.ready() && this.store.profile().name) || 'JobPilot')
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase(),
  );

  constructor() {
    effect(() => {
      document.body.classList.toggle('dark', this.dark());
      saveTheme(this.dark());
    });
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => {
      this.menuOpen.set(false);
      this.ui.close();
    });
    void this.start();
  }

  protected readonly start = async (): Promise<void> => {
    try {
      const data = await this.store.refresh();
      document.title = data.demo ? 'JobPilot — Démonstration fictive' : 'JobPilot — Espace carrière';
      await this.store.loadMails();
      this.poller.start();
      this.failure.set('');
    } catch (error) {
      this.failure.set((error as Error).message);
    }
  };
  protected badge(screen: Screen): string | number {
    if (!this.store.ready()) return '';
    if (screen.badge === 'jobs') return this.store.jobs().length;
    if (screen.badge === 'mail') return this.store.mailBadge() || '';
    if (screen.badge === 'activity') return this.store.activity()?.['unread'] || '';
    if (screen.badge === 'notifications') return this.store.notifications()?.['unread'] || '';
    return '';
  }
  protected searchOffers(): void {
    this.ui.close();
    void this.router.navigate(['jobs'], { queryParams: { focus: Date.now() } });
  }
  protected shortcut(event: Event): void {
    const e = event as KeyboardEvent;
    if (e.key === 'Escape') this.ui.close();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.searchOffers();
    }
  }
}

function readTheme(): boolean {
  try {
    return localStorage.getItem(THEME) === 'dark';
  } catch {
    return false;
  }
}
function saveTheme(dark: boolean): void {
  try {
    localStorage.setItem(THEME, dark ? 'dark' : 'light');
  } catch {
    // Préférence non mémorisée : le thème reste appliqué pour cette page.
  }
}
