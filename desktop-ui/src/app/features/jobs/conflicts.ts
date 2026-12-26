import { Component, input } from '@angular/core';
import { Payload } from '../../core/models';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-conflict-list',
  template: `
    <p class="hint">
      Aucune fusion ni création automatique pour ces références. Vérifie les offres existantes et importe de nouveau
      avec les identifiants corrects.
    </p>
    <ul>
      @for (c of rows(); track $index) {
        <li>{{ c['title'] }} · {{ c['company'] }} ({{ c['candidateCount'] }} correspondances)</li>
      }
    </ul>
  `,
})
export class ConflictList {
  readonly rows = input.required<Payload[]>();
}

@Component({
  selector: 'jp-conflicts-dialog',
  imports: [KIT, ConflictList],
  template: `
    <div
      jpDialogHead="Conflits d’identification"
      [desc]="result()['conflicts'] + ' offre(s) à examiner, jusqu’à 10 affichées.'"
    ></div>
    <div class="dialog-body"><jp-conflict-list [rows]="result()['conflictDetails'] ?? []" /></div>
  `,
})
export class ConflictsDialog {
  readonly result = input.required<Payload>();
}
