import { Component, computed, input } from '@angular/core';

/** Lignes ajoutées et retirées entre deux textes. Une ligne déplacée ne compte pas. */
export function lineChanges(before: string, after: string): { added: string[]; removed: string[] } {
  const lines = (text: string) =>
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  const missing = (from: string[], other: string[]) => {
    const left = new Map<string, number>();
    for (const line of other) left.set(line, (left.get(line) ?? 0) + 1);
    return from.filter((line) => {
      const count = left.get(line) ?? 0;
      if (count) left.set(line, count - 1);
      return !count;
    });
  };
  const [old, fresh] = [lines(before), lines(after)];
  return { added: missing(fresh, old), removed: missing(old, fresh) };
}

@Component({
  selector: 'jp-changes',
  template: `
    @let c = changes();
    <details>
      <summary>
        Différences avec le CV source : {{ c.added.length }} ligne(s) ajoutée(s), {{ c.removed.length }} retirée(s)
      </summary>
      @for (line of c.added; track $index) {
        <p class="small"><span class="pill green">Ajoutée</span> {{ line }}</p>
      }
      @for (line of c.removed; track $index) {
        <p class="small"><span class="pill rose">Retirée</span> {{ line }}</p>
      }
      @if (!c.added.length && !c.removed.length) {
        <p class="hint">Même contenu que le CV source.</p>
      }
    </details>
  `,
})
export class Changes {
  readonly before = input.required<string>();
  readonly after = input.required<string>();
  protected readonly changes = computed(() => lineChanges(this.before(), this.after()));
}
