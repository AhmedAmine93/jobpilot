import { Injectable, signal } from '@angular/core';

/** Contexte joint à chaque appel : jeton anti-CSRF et profil affiché dans cet onglet. */
@Injectable({ providedIn: 'root' })
export class Session {
  readonly csrf = signal('');
  readonly profileId = signal('');
  /** Accès de quelques minutes obtenu avec le mot de passe local. Gardé en mémoire, propre à cet onglet. */
  readonly unlock = signal('');
  /** Le serveur n'ouvre plus que le dépannage : l'espace du candidat ne s'affiche pas. */
  readonly support = signal(false);
  /** Nom du profil activé dans un autre onglet. Tant qu'il est renseigné, le serveur refuse les appels d'ici. */
  readonly displacedBy = signal<string | null>(null);
}
