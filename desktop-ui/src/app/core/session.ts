import { Injectable, signal } from '@angular/core';

/** Contexte joint à chaque appel : jeton anti-CSRF et profil affiché dans cet onglet. */
@Injectable({ providedIn: 'root' })
export class Session {
  readonly csrf = signal('');
  readonly profileId = signal('');
  /** Nom du profil activé dans un autre onglet. Tant qu'il est renseigné, le serveur refuse les appels d'ici. */
  readonly displacedBy = signal<string | null>(null);
}
