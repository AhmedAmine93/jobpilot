import { DOCUMENT, inject, Injectable, signal, Type } from '@angular/core';

export interface Dialog {
  component: Type<unknown>;
  inputs: Record<string, unknown>;
}

/** Messages, confirmations et fenêtre modale. */
@Injectable({ providedIn: 'root' })
export class Ui {
  private readonly document = inject(DOCUMENT);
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
  open(component: Type<unknown>, inputs: Record<string, unknown> = {}): void {
    this.dialog.set({ component, inputs });
  }
  close(): void {
    this.dialog.set(null);
  }
  async copy(text: string, message: string): Promise<void> {
    await navigator.clipboard.writeText(text);
    this.toast(message);
  }
}
