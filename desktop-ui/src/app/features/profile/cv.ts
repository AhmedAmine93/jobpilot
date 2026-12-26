import { Component, inject, input, linkedSignal, signal } from '@angular/core';
import { CATEGORIES } from '../../../../../public/core.mjs';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { chosen, Files } from '../../core/files';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { Changes } from '../../shared/changes';
import { KIT } from '../../shared/kit';

@Component({
  selector: 'jp-extraction',
  imports: [KIT],
  template: `
    @let ex = result()['extraction'];
    <div
      jpDialogHead="Extraction du CV PDF"
      [desc]="
        ex.ok
          ? 'Vérifie le texte extrait avant de remplacer le CV de ce profil.'
          : 'Le PDF a été conservé, mais aucun texte n’a été importé.'
      "
    ></div>
    <div class="dialog-body stack">
      @if (ex.ok) {
        <div class="chips">
          <span class="pill green">{{ ex.engine }}</span> <span class="pill">{{ ex.text.length }} caractères</span>
        </div>
        <div [jpNotice]="ex.truncated ? 'warn' : ''">
          {{ ex.warning || 'Vérifie le texte.' }}{{ ex.truncated ? ' Texte limité à 60 000 caractères.' : '' }}
        </div>
        <textarea class="profile-editor" aria-label="Texte extrait" [(ngModel)]="text"></textarea>
        <div class="actions">
          <button class="btn primary" [jpAct]="apply">Utiliser ce texte</button>
          <button class="btn" type="button" (click)="ui.dismiss()">Fermer sans modifier</button>
        </div>
      } @else {
        <div jpNotice="warn">{{ ex.error || 'Extraction impossible.' }}</div>
        <p class="hint">
          Tu peux toujours copier le texte du document dans le profil ou installer le moteur local, puis relancer
          l’extraction.
        </p>
        <button class="btn" type="button" (click)="ui.dismiss()">Fermer</button>
      }
    </div>
  `,
})
export class Extraction {
  readonly result = input.required<Payload>();
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  protected readonly ui = inject(Ui);
  protected readonly text = linkedSignal<string>(() => this.result()['extraction'].text ?? '');
  protected readonly apply = async (): Promise<void> => {
    if (!this.text().trim()) throw new Error('Le texte extrait est vide.');
    if (!this.ui.confirm('Remplacer le texte du CV de ce profil par le texte relu ?')) return;
    await this.api.patch('/api/profile', { id: this.result()['profileId'], cv: this.text() });
    this.ui.close();
    await this.store.refresh();
    this.ui.toast('Texte du CV mis à jour.');
  };
}

@Component({
  selector: 'jp-upload-cv',
  imports: [KIT],
  template: `
    <div
      jpDialogHead="Importer PDF original"
      desc="Ce document sera enregistré sur le profil actif. Le texte extrait restera à valider."
    ></div>
    <div class="dialog-body stack">
      @if (store.profile().hasOriginalPDF) {
        <div jpNotice="warn">Ce PDF remplacera le PDF source de ce profil.</div>
      }
      <input type="file" accept="application/pdf,.pdf" aria-label="Fichier PDF" (change)="file.set(chosen($event))" />
      <button class="btn primary" [jpAct]="save">Enregistrer et extraire</button>
    </div>
  `,
})
export class UploadCv {
  private readonly api = inject(Api);
  private readonly files = inject(Files);
  private readonly ui = inject(Ui);
  protected readonly store = inject(Store);
  protected readonly chosen = chosen;
  protected readonly file = signal<File | null>(null);
  protected readonly save = async (): Promise<void> => {
    const body = { profileId: this.store.profile().id, base64: await this.files.base64(this.file()) };
    const result = await this.api.post('/api/cv/original', body);
    await this.store.refresh();
    this.ui.open(Extraction, { result });
  };
}

@Component({
  selector: 'jp-new-profile',
  imports: [KIT],
  template: `
    <div jpDialogHead="Nouveau profil CV" desc="Crée un CV indépendant pour un autre métier."></div>
    <div class="dialog-body stack">
      <label class="field"
        >Nom du profil *<input placeholder="Support applicatif N2/N3" [(ngModel)]="form.label"
      /></label>
      <label class="field"
        >Famille de métier<select [jpSelect]="categories" blank="Tous métiers" [(value)]="form.family"></select
      ></label>
      <label class="check"
        ><input type="checkbox" [(ngModel)]="form.copy" /> Dupliquer le texte et les informations du profil actif (le
        PDF original reste séparé).</label
      >
      <button class="btn primary" [jpAct]="create">Créer le profil</button>
    </div>
  `,
})
export class NewProfile {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);
  protected readonly categories = CATEGORIES;
  protected readonly form = { label: '', family: '', copy: true };
  protected readonly create = async (): Promise<void> => {
    const { label, family, copy } = this.form;
    await this.api.post('/api/profiles', { label, family, copyFrom: copy ? this.store.profile().id : undefined });
    this.ui.close();
    // Le serveur active le profil qu'il vient de créer.
    await this.store.adoptProfile();
    this.ui.toast('Profil CV créé.');
  };
}

@Component({
  selector: 'jp-version-dialog',
  imports: [KIT, Changes],
  template: `
    @let v = version();
    <div
      [jpDialogHead]="v['label']"
      [desc]="(v['profile_label'] || 'CV principal') + ' · ' + (v['created'] | day)"
    ></div>
    <div class="dialog-body stack">
      <textarea class="profile-editor" aria-label="Version enregistrée" [(ngModel)]="text"></textarea>
      @if (v['profile_id'] === store.profile().id) {
        <jp-changes [before]="store.profile().cv" [after]="text()" />
      }
      <div class="actions">
        <button class="btn" [jpAct]="() => files.save('CV_cible.txt', text())">Télécharger TXT</button>
        <button class="btn" [jpAct]="() => files.pdf('CV_cible', text())">Télécharger PDF</button>
        <button class="btn" [jpAct]="() => files.print(text())">Imprimer</button>
      </div>
    </div>
  `,
})
export class VersionDialog {
  readonly version = input.required<Payload>();
  protected readonly files = inject(Files);
  protected readonly store = inject(Store);
  protected readonly text = linkedSignal<string>(() => this.version()['text']);
}

@Component({
  selector: 'jp-cv',
  imports: [KIT],
  template: `
    @let p = store.profile();
    <div jpHead="CV & documents" desc="Gère plusieurs CV métiers et choisis le profil utilisé pour tes analyses.">
      <button class="btn primary" [jpAct]="newProfile">+ Nouveau profil</button>
      @if (p.hasOriginalPDF) {
        <a class="btn" target="_blank" rel="noopener" [href]="'/api/cv/original?profileId=' + p.id">PDF original</a>
      }
      <button class="btn" [jpAct]="upload">Importer PDF</button>
      <button class="btn" [jpAct]="() => files.pdf('CV_source', form().cv)">Télécharger PDF</button>
      <button class="btn" [jpAct]="() => files.save('CV_source.txt', form().cv)">Télécharger texte</button>
      <button class="btn" [jpAct]="() => files.print(form().cv)">Imprimer</button>
    </div>
    <section jpPanel="Mes profils CV">
      <div class="preset-grid">
        @for (x of store.data().profiles; track x.id) {
          <div class="preset-card" [class.selected]="x.id === p.id">
            <div class="status-row">
              <strong>{{ x.label || 'CV principal' }}</strong>
              @if (x.id === p.id) {
                <span class="pill green">Actif</span>
              }
            </div>
            <p class="small">{{ x.family || 'Tous métiers' }}</p>
            <div class="chips">
              <span class="pill">{{ x.hasText || x.cv ? 'Texte renseigné' : 'Sans texte' }}</span>
              @if (x.hasOriginalPDF) {
                <span class="pill blue">PDF source</span>
              }
            </div>
            @if (x.id !== p.id) {
              <div class="actions"><button class="btn small-btn" [jpAct]="() => activate(x.id)">Activer</button></div>
            }
          </div>
        }
      </div>
    </section>
    <div class="split">
      <section [jpPanel]="p.label || 'CV principal'">
        <span controls class="pill">Profil actif</span>
        <div class="split">
          <label class="field">Nom du profil<input [(ngModel)]="form().label" /></label>
          <label class="field"
            >Famille de métier<select [jpSelect]="categories" blank="Tous métiers" [(value)]="form().family"></select
          ></label>
        </div>
        <label class="field">Nom du candidat<input [(ngModel)]="form().name" /></label>
        <label class="field">Titre<input [(ngModel)]="form().headline" /></label>
        <label class="field">Localisation<input [(ngModel)]="form().location" /></label>
        <label class="field">Texte du CV<textarea class="profile-editor" [(ngModel)]="form().cv"></textarea></label>
        <div class="actions">
          <jp-conflict [form]="form" />
          <button class="btn primary" [jpAct]="save">Enregistrer le CV</button>
          @if (p.hasOriginalPDF) {
            <button class="btn" [jpAct]="extract">Extraire à nouveau le PDF</button>
          }
        </div>
        <p class="hint">
          Les indices de la liste d’offres sont recalculés pour ce profil. Dans une offre, tu peux choisir un autre
          profil sans modifier le profil actif.
        </p>
      </section>
      <section jpPanel="Versions ciblées">
        <button controls class="btn ghost" jpNav="jobs">Créer depuis une offre</button>
        @for (v of store.data().versions; track v.id) {
          <div
            [jpRow]="v.label"
            [detail]="
              (v.profile_label || 'CV principal') +
              ' · ' +
              (store.job(v.job_id)?.company ?? '') +
              ' · ' +
              (v.created | day)
            "
          >
            <button class="btn small-btn" [jpAct]="() => openVersion(v.id)">Ouvrir</button>
          </div>
        } @empty {
          <div
            jpEmpty="Aucun CV ciblé enregistré"
            desc="Ouvre une offre, puis utilise l’onglet « CV & analyse » pour créer une version."
          ></div>
        }
      </section>
    </div>
  `,
})
export class Cv {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly files = inject(Files);
  protected readonly store = inject(Store);
  protected readonly categories = CATEGORIES;
  protected readonly form = editable(() => {
    const p = this.store.profile();
    return {
      id: p.id,
      label: p.label || 'CV principal',
      family: p.family || '',
      name: p.name || '',
      headline: (p['headline'] || '') as string,
      location: (p['location'] || '') as string,
      cv: p.cv || '',
    };
  });
  private mayLeave(question = 'Perdre les modifications non enregistrées du CV ?'): boolean {
    return !this.form.changed() || this.ui.confirm(question);
  }
  protected readonly save = async (): Promise<void> => {
    const expectedVersion = this.store.profile().version;
    await this.form.save((f) => this.api.patch('/api/profile', { ...f, expectedVersion }));
    await this.store.refresh();
    this.ui.toast('CV mis à jour. Indices recalculés.');
  };
  protected async activate(id: string): Promise<void> {
    if (!this.mayLeave()) return;
    await this.store.activateProfile(id);
    this.ui.toast('Profil activé. Indices recalculés.');
  }
  protected readonly newProfile = (): void => {
    if (this.mayLeave()) this.ui.open(NewProfile);
  };
  protected readonly upload = (): void => {
    if (this.mayLeave('Importer le PDF et ignorer les modifications non enregistrées ?')) this.ui.open(UploadCv);
  };
  protected readonly extract = async (): Promise<void> => {
    if (!this.mayLeave('Ignorer les modifications non enregistrées ?')) return;
    this.ui.open(Extraction, {
      result: await this.api.post('/api/cv/extract', { profileId: this.store.profile().id }),
    });
  };
  protected async openVersion(id: string): Promise<void> {
    this.ui.open(VersionDialog, { version: await this.api.get('/api/versions/' + encodeURIComponent(id)) });
  }
}
