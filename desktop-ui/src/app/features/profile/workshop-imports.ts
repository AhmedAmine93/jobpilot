import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { Api } from '../../core/api';
import { chosen, extension, Files } from '../../core/files';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

/** Import d'offres et de CV depuis un fichier, toujours relu avant enregistrement. */
@Component({
  selector: 'jp-workshop-imports',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    <section jpPanel="Importer des offres">
      <div jpNotice>
        CSV, JSON, XLSX, HTML ou Markdown ; les fichiers restent sur le PC. Vérifie le mapping et les résultats avant
        import.
      </div>
      <input
        type="file"
        accept=".csv,.json,.xlsx,.html,.md"
        aria-label="Fichier d’offres"
        (change)="offersFile = chosen($event)"
      />
      <label class="field"
        >Mapping facultatif (JSON : champ → index de colonne)<textarea rows="3" [(ngModel)]="mapping"></textarea>
      </label>
      <button class="btn primary" [jpAct]="previewOffers">Prévisualiser</button>
      @if (offers(); as o) {
        <div jpNotice>
          {{ o['rows'].length }} lignes reconnues, {{ o['invalid'] }} non valides.
          {{ o['needsMapping'] ? 'Mapping titre/entreprise obligatoire.' : '' }}
        </div>
        @if (o['headers']?.length) {
          <p>Colonnes : {{ columns(o['headers']) }}</p>
        }
        <label class="field"
          >Offres à vérifier et compléter (JSON)<textarea rows="8" [(ngModel)]="rows"></textarea>
        </label>
        <button class="btn primary" [jpAct]="importOffers">Importer les lignes relues</button>
      }
    </section>
    <section jpPanel="Importer ou exporter un CV">
      <div jpNotice>
        PDF, DOCX et image JPG/PNG. OCR local facultatif (Poppler/Tesseract installés séparément). Vérifie le contenu
        avant de remplacer le texte du profil.
      </div>
      <input
        type="file"
        accept=".docx,.pdf,.png,.jpg,.jpeg"
        aria-label="Fichier de CV"
        (change)="cvFile = chosen($event)"
      />
      <label class="check"><input type="checkbox" [(ngModel)]="ocr" /> Autoriser l’OCR local (première page PDF)</label>
      <button class="btn primary" [jpAct]="previewCv">Extraire pour relecture</button>
      @if (document(); as d) {
        <div jpNotice>{{ d['warning'] || d['error'] || 'Extraction locale.' }}</div>
      }
      <label class="field">Texte à contrôler / éditer<textarea rows="10" [(ngModel)]="text"></textarea></label>
      <label class="field"
        >Mise en page CV (PDF / DOCX)<select
          [jpSelect]="[
            ['standard', 'Standard'],
            ['compact', 'Compact'],
          ]"
          [(value)]="layout"
        ></select>
      </label>
      <div class="actions">
        <button class="btn" [jpAct]="exportDocx">Export DOCX</button>
        <button class="btn" [jpAct]="() => files.pdf('CV-JobPilot', text(), layout())">Export PDF</button>
        <button class="btn primary" [jpAct]="confirmCv">Confirmer le CV relu</button>
      </div>
    </section>
  `,
})
export class WorkshopImports {
  readonly reload = input.required<() => Promise<void>>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly files = inject(Files);
  protected readonly chosen = chosen;
  protected offersFile: File | null = null;
  protected cvFile: File | null = null;
  protected mapping = '{}';
  protected ocr = false;
  protected readonly layout = signal('standard');
  protected readonly offers = signal<Payload | null>(null);
  protected readonly rows = linkedSignal(() => JSON.stringify(this.offers()?.['rows'] ?? [], null, 2));
  protected readonly document = signal<Payload | null>(null);
  protected readonly text = linkedSignal<string>(() => this.document()?.['text'] || this.store.profile().cv || '');

  protected columns(headers: string[]): string {
    return headers.map((h, i) => i + ' = ' + h).join(' · ');
  }
  protected readonly previewOffers = async (): Promise<void> => {
    const base64 = await this.files.base64(this.offersFile);
    const body = { base64, format: extension(this.offersFile), mapping: JSON.parse(this.mapping || '{}') };
    this.offers.set(await this.api.post('/api/workshop/import-preview', body));
  };
  protected readonly importOffers = async (): Promise<void> => {
    const jobs = JSON.parse(this.rows());
    if (!Array.isArray(jobs)) throw new Error('La liste d’offres doit être un tableau JSON.');
    if (!this.ui.confirm('Importer uniquement ces offres relues ?')) return;
    const r = await this.api.post('/api/jobs/import', { jobs });
    this.offers.set(null);
    await this.reload()();
    this.ui.toast(`${r['added']} importées · ${r['duplicates']} doublons · ${r['invalid']} invalides`);
  };
  protected readonly previewCv = async (): Promise<void> => {
    const base64 = await this.files.base64(this.cvFile);
    const format = extension(this.cvFile) === 'jpeg' ? 'jpg' : extension(this.cvFile);
    const body = { profileId: this.store.profile().id, base64, format, ocr: this.ocr };
    this.document.set(await this.api.post('/api/workshop/document-preview', body));
  };
  protected readonly confirmCv = async (): Promise<void> => {
    if (!this.ui.confirm('Remplacer le texte source de ce profil avec le texte relu ?')) return;
    const p = this.store.profile();
    const d = this.document();
    if (d && (d['profileId'] !== p.id || d['profileVersion'] !== p.version))
      throw new Error('Le profil a changé : réimporte le document.');
    const body = { profileId: p.id, expectedVersion: p.version, text: this.text(), confirm: true };
    await this.api.post('/api/workshop/document-confirm', body);
    this.document.set(null);
    await this.reload()();
    this.ui.toast('Texte du profil confirmé.');
  };
  protected readonly exportDocx = async (): Promise<void> => {
    this.files.save(
      'CV-JobPilot.docx',
      await this.api.blob('/api/workshop/docx', { text: this.text(), layout: this.layout() }),
    );
  };
}
