import { HttpClient, HttpErrorResponse, HttpInterceptorFn, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Observable } from 'rxjs';
import { Payload } from './models';

/** Jeton anti-CSRF fourni par le serveur au chargement. */
@Injectable({ providedIn: 'root' })
export class Csrf {
  readonly token = signal('');
}

export const csrfInterceptor: HttpInterceptorFn = (request, next) =>
  next(request.method === 'GET' ? request : request.clone({ setHeaders: { 'X-Jobpilot-CSRF': inject(Csrf).token() } }));

export type Query = Record<string, string | number | null | undefined>;

/** Accès à l'API locale. Toute erreur devient une Error portant le message français du serveur. */
@Injectable({ providedIn: 'root' })
export class Api {
  private readonly http = inject(HttpClient);

  get<T = Payload>(url: string, query: Query = {}): Promise<T> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(query))
      if (value !== null && value !== undefined && value !== '') params = params.set(key, value);
    return this.send(this.http.get<T>(url, { params }));
  }
  post<T = Payload>(url: string, body: unknown = {}): Promise<T> {
    return this.send(this.http.post<T>(url, body));
  }
  patch<T = Payload>(url: string, body: unknown): Promise<T> {
    return this.send(this.http.patch<T>(url, body));
  }
  delete<T = Payload>(url: string, body?: unknown): Promise<T> {
    return this.send(this.http.delete<T>(url, { body }));
  }
  /** Fichier binaire (PDF, DOCX, ZIP). */
  async blob(url: string, body: unknown): Promise<Blob> {
    return this.send(this.http.post(url, body, { responseType: 'blob' }));
  }

  private async send<T>(request: Observable<T>): Promise<T> {
    try {
      return await firstValueFrom(request);
    } catch (error) {
      throw new Error(await messageOf(error));
    }
  }
}

async function messageOf(error: unknown): Promise<string> {
  if (!(error instanceof HttpErrorResponse)) return error instanceof Error ? error.message : String(error);
  if (error.status === 0) return 'JobPilot ne répond pas : vérifie que le serveur tourne sur ce PC.';
  let body = error.error;
  if (body instanceof Blob)
    try {
      body = JSON.parse(await body.text());
    } catch {
      body = null;
    }
  return body?.error || 'Erreur ' + error.status;
}
