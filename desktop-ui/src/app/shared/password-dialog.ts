import { A11yModule } from '@angular/cdk/a11y';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Reauth } from '../core/reauth';

/** Au-dessus de tout, même d'une fenêtre ouverte : l'action en cours attend la réponse. */
@Component({
  selector: 'jp-password-dialog',
  imports: [A11yModule, FormsModule],
  template: `
    <div class="overlay blocking"></div>
    <div
      class="dialog blocking"
      role="dialog"
      aria-modal="true"
      aria-label="Mot de passe local"
      cdkTrapFocus
      cdkTrapFocusAutoCapture
      (keydown.escape)="cancel()"
    >
      <form class="dialog-body stack" (ngSubmit)="submit()">
        <h2>{{ reauth.create() ? 'Choisis un mot de passe local' : 'Mot de passe local' }}</h2>
        @if (reauth.create()) {
          <p class="hint">
            Il protège les actions sensibles sur ce PC. Dix caractères au moins ; une phrase convient bien. Note-le en
            lieu sûr : JobPilot ne peut pas te le renvoyer.
          </p>
        }
        <label class="field"
          >Nécessaire pour {{ reauth.action()
          }}<input
            type="password"
            name="password"
            [autocomplete]="reauth.create() ? 'new-password' : 'current-password'"
            required
            [(ngModel)]="password"
        /></label>
        @if (reauth.create()) {
          <label class="field"
            >Répète-le<input type="password" name="again" autocomplete="new-password" required [(ngModel)]="again"
          /></label>
        }
        <p role="alert" class="hint">{{ error() }}</p>
        <div class="actions">
          <button class="btn primary" type="submit" [disabled]="busy()">Continuer</button>
          <button class="btn" type="button" (click)="cancel()">Annuler</button>
        </div>
      </form>
    </div>
  `,
})
export class PasswordDialog {
  protected readonly reauth = inject(Reauth);
  protected password = '';
  protected again = '';
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected async submit(): Promise<void> {
    if (this.reauth.create() && this.password !== this.again) {
      this.error.set('Les deux mots de passe sont différents.');
      return;
    }
    this.busy.set(true);
    this.error.set((await this.reauth.submit(this.password)) ?? '');
    this.password = this.again = '';
    this.busy.set(false);
  }
  protected cancel(): void {
    this.reauth.finish(false);
  }
}
