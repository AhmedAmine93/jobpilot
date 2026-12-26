import { inject, Injectable } from '@angular/core';
import { normalize } from '../../../../public/core.mjs';
import { Api } from './api';
import { Ui } from './ui';

export const safeFilename = (name: string): string => normalize(name).replace(/ /g, '_').slice(0, 75) || 'cv';

/** Téléchargements, impression et lecture de fichiers choisis par l'utilisateur. */
@Injectable({ providedIn: 'root' })
export class Files {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);

  save(name: string, content: BlobPart, type = 'text/plain;charset=utf-8'): void {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type }));
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  json(name: string, value: unknown): void {
    this.save(name, JSON.stringify(value, null, 2), 'application/json');
  }
  async pdf(name: string, text: string, layout = 'standard'): Promise<void> {
    if (!text?.trim()) throw new Error('Ajoute le texte du CV avant de générer un PDF.');
    this.save(safeFilename(name) + '.pdf', await this.api.blob('/api/cv/pdf', { filename: name, text, layout }));
    this.ui.toast('PDF téléchargé. Vérifie-le avant de candidater.');
  }
  print(text: string): void {
    const page = Object.assign(document.createElement('div'), { className: 'print-only', textContent: text });
    document.body.append(page);
    window.print();
    page.remove();
  }
  /** Contenu en base64, 3 Mo maximum. */
  async base64(file: File | null | undefined): Promise<string> {
    if (!file || file.size > 3 * 1024 * 1024) throw new Error('Fichier requis (3 Mo maximum).');
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }
}
export const extension = (file: File | null | undefined): string => file?.name.split('.').at(-1)?.toLowerCase() ?? '';
export const chosen = (event: Event): File | null => (event.target as HTMLInputElement).files?.[0] ?? null;
