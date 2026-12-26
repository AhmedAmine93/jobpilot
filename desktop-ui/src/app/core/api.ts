import { HttpClient, HttpErrorResponse, HttpInterceptorFn, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, firstValueFrom, Observable, retry, throwError, timeout, TimeoutError, timer } from 'rxjs';
import { Payload } from './models';
import { Reauth } from './reauth';
import { Session } from './session';

/** Erreur renvoyée par le serveur, avec son message français. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Action pour laquelle le serveur demande le mot de passe local. */
    readonly passwordFor: string | null = null,
    /** Aucun mot de passe n'existe encore : il faut d'abord le choisir. */
    readonly passwordToCreate = false,
  ) {
    super(message);
  }
}

/** Le jeton et le profil ne partent que vers l'API locale. */
export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) return next(request);
  const session = inject(Session);
  const headers: Record<string, string> = {};
  if (request.method !== 'GET') headers['X-Jobpilot-CSRF'] = session.csrf();
  if (session.profileId()) headers['X-Jobpilot-Profile'] = session.profileId();
  if (session.unlock()) headers['X-Jobpilot-Unlock'] = session.unlock();
  // Une connexion OAuth lancée d'ici doit revenir ici.
  if (request.url.endsWith('/connect')) headers['X-Jobpilot-Interface'] = 'app';
  return next(request.clone({ setHeaders: headers })).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.error?.code === 'profile-changed') session.displacedBy.set(error.error.activeLabel);
      if (error.error?.code === 'support-mode') enterSupport(session);
      return throwError(() => error);
    }),
  );
};

/** Un onglet resté ouvert sur l'espace du candidat est rechargé : rien de cet espace ne reste en mémoire. */
function enterSupport(session: Session): void {
  if (session.support()) return;
  if (session.profileId()) location.reload();
  else session.support.set(true);
}

export type Query = Record<string, string | number | null | undefined>;
const READ_LIMIT = 30_000;
const WRITE_LIMIT = 180_000;

/** Accès à l'API locale. Toute erreur devient une ApiError portant un message français. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);
  private readonly reauth = inject(Reauth);

  /** Lecture : un nouvel essai si le serveur était injoignable. */
  get<T = Payload>(url: string, query: Query = {}): Promise<T> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query))
      if (value !== null && value !== undefined && value !== '') params = params.set(key, value);
    const unreachable = (error: HttpErrorResponse): Observable<unknown> =>
      error.status === 0 ? timer(400) : throwError(() => error);
    const request = this.http
      .get<T>(url, { params })
      .pipe(timeout(READ_LIMIT), retry({ count: 1, delay: unreachable }));
    return this.withPassword(() => settle(request, 'Lecture trop longue. Réessaie.'));
  }
  post<T = Payload>(url: string, body: unknown = {}): Promise<T> {
    return this.write(this.http.post<T>(url, body));
  }
  patch<T = Payload>(url: string, body: unknown): Promise<T> {
    return this.write(this.http.patch<T>(url, body));
  }
  delete<T = Payload>(url: string, body?: unknown): Promise<T> {
    return this.write(this.http.delete<T>(url, { body }));
  }
  /** Fichier binaire (PDF, DOCX, ZIP). */
  blob(url: string, body: unknown): Promise<Blob> {
    return this.write(this.http.post(url, body, { responseType: 'blob' }));
  }
  /** Écriture : jamais rejouée. Sans réponse, le résultat est inconnu et l'utilisateur doit vérifier. */
  private write<T>(request: Observable<T>): Promise<T> {
    const late = 'Pas de réponse : l’action a peut-être abouti. Vérifie avant de recommencer.';
    return this.withPassword(() => settle(request.pipe(timeout(WRITE_LIMIT)), late));
  }
  /** Le serveur refuse avant d'agir : après le mot de passe, la même demande part donc pour la première fois. */
  private async withPassword<T>(send: () => Promise<T>): Promise<T> {
    try {
      return await send();
    } catch (error) {
      if (!(error instanceof ApiError) || !error.passwordFor) throw error;
      if (await this.reauth.ask(error.passwordFor, error.passwordToCreate)) return send();
      throw new ApiError('Action annulée : mot de passe non confirmé.', 403);
    }
  }
}

async function settle<T>(request: Observable<T>, late: string): Promise<T> {
  try {
    return await firstValueFrom(request);
  } catch (error) {
    if (error instanceof TimeoutError) throw new ApiError(late, 0);
    if (error instanceof HttpErrorResponse) {
      const { text, passwordFor, create } = await detailsOf(error);
      throw new ApiError(text, error.status, passwordFor, create);
    }
    throw error;
  }
}

async function detailsOf(
  error: HttpErrorResponse,
): Promise<{ text: string; passwordFor: string | null; create?: boolean }> {
  if (error.status === 0)
    return { text: 'JobPilot ne répond pas : vérifie que le serveur tourne sur ce PC.', passwordFor: null };
  let body = error.error;
  if (body instanceof Blob)
    try {
      body = JSON.parse(await body.text());
    } catch {
      body = null;
    }
  return {
    text: body?.error || 'Erreur ' + error.status,
    passwordFor: ['password-required', 'password-to-create'].includes(body?.code) ? body.action : null,
    create: body?.code === 'password-to-create',
  };
}
