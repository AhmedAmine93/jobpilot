import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Session } from './session';

/** Demande le mot de passe local quand le serveur l'exige, puis laisse repartir l'action refusée. */
@Injectable({ providedIn: 'root' })
export class Reauth {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private answer: ((ok: boolean) => void) | null = null;
  /** Action en attente, affichée dans la fenêtre. */
  readonly action = signal<string | null>(null);
  /** Première fois : le mot de passe est à choisir, puis il sert tout de suite. */
  readonly create = signal(false);

  ask(action: string, create = false): Promise<boolean> {
    this.answer?.(false);
    this.create.set(create);
    this.action.set(action);
    return new Promise((resolve) => (this.answer = resolve));
  }
  /** Message d'erreur, ou null si le mot de passe est accepté. */
  async submit(password: string): Promise<string | null> {
    try {
      if (this.create()) {
        await firstValueFrom(this.http.post('/api/protection/password', { password }));
        this.create.set(false);
      }
      const { token } = await firstValueFrom(this.http.post<{ token: string }>('/api/protection/unlock', { password }));
      this.session.unlock.set(token);
      this.finish(true);
      return null;
    } catch (error) {
      return (error as HttpErrorResponse).error?.error ?? 'JobPilot ne répond pas.';
    }
  }
  finish(ok: boolean): void {
    this.action.set(null);
    this.answer?.(ok);
    this.answer = null;
  }
}
