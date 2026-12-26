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
        <h2>Mot de passe local</h2>
        <label class="field"
          >Nécessaire pour {{ reauth.action()
          }}<input type="password" name="password" autocomplete="current-password" required [(ngModel)]="password"
        /></label>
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
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected async submit(): Promise<void> {
    this.busy.set(true);
    this.error.set((await this.reauth.submit(this.password)) ?? '');
    this.password = '';
    this.busy.set(false);
  }
  protected cancel(): void {
    this.reauth.finish(false);
  }
}
