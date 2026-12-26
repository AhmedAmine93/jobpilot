import { DOCUMENT, inject, Injectable, Injector, signal, Type } from '@angular/core';
import { Drafts, IN_DIALOG } from './drafts';

export interface Dialog {
  component: Type<unknown>;
  inputs: Record<string, unknown>;
  injector: Injector;
}

/** Messages, confirmations et fenêtre modale. */
@Injectable({ providedIn: 'root' })
export class Ui {
  private readonly document = inject(DOCUMENT);
  private readonly drafts = inject(Drafts);
  private readonly injector = Injector.create({
    providers: [{ provide: IN_DIALOG, useValue: true }],
    parent: inject(Injector),
  });
  private timer: ReturnType<typeof setTimeout> | undefined;

  readonly message = signal<{ text: string; error: boolean } | null>(null);
  readonly dialog = signal<Dialog | null>(null);

  toast(text: string, error = false): void {
    this.message.set({ text, error });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.message.set(null), 5200);
  }
  fail(error: unknown): void {
    this.toast(error instanceof Error ? error.message : String(error), true);
  }
  confirm(question: string): boolean {
    return this.document.defaultView!.confirm(question);
  }
  prompt(question: string, value = ''): string | null {
    return this.document.defaultView!.prompt(question, value);
  }
  /** Remplace la fenêtre en cours, après accord si une saisie y serait perdue. */
  open(component: Type<unknown>, inputs: Record<string, unknown> = {}): void {
    if (this.drafts.mayLeave(true)) this.dialog.set({ component, inputs, injector: this.injector });
  }
  /** Ferme après une action terminée. */
  close(): void {
    this.dialog.set(null);
  }
  /** Fermeture demandée par l'utilisateur : une saisie en cours est protégée. */
  dismiss(): void {
    if (this.drafts.mayLeave(true)) this.close();
  }
  async copy(text: string, message: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    this.toast(message);
  }
}
