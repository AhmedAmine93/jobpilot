import { Component, computed, inject } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Session } from '../../core/session';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const blank = () => ({ current: '', password: '', again: '', closeSessions: false });

/** Mot de passe local, chiffrement, garde de la clé et isolation des documents. */
@Component({
  selector: 'jp-protection',
  imports: [KIT],
  template: `
    @if (page.value(); as d) {
      <div class="split">
        <section jpPanel="Mot de passe local">
          <p class="muted">
            Obligatoire pour exporter, supprimer, associer un appareil, relier une messagerie ou modifier une clé.
            Oublié, il s’efface depuis ce PC avec la commande de maintenance.
          </p>
          @if (d['password']) {
            <label class="field"
              >Mot de passe actuel<input type="password" autocomplete="current-password" [(ngModel)]="form.current"
            /></label>
          }
          <label class="field"
            >Nouveau mot de passe local (10 caractères au moins)<input
              type="password"
              autocomplete="new-password"
              [(ngModel)]="form.password"
          /></label>
          <label class="field"
            >Répète-le<input type="password" autocomplete="new-password" [(ngModel)]="form.again"
          /></label>
          @if (d['password']) {
            <label class="check"
              ><input type="checkbox" [(ngModel)]="form.closeSessions" />Déconnecter aussi mes téléphones et mes autres
              PC</label
            >
          }
          <div class="actions">
            <button class="btn primary" [jpAct]="savePassword">
              {{ d['password'] ? 'Changer le mot de passe' : 'Activer le mot de passe' }}
            </button>
            @if (d['password'] && !d['passwordRequired']) {
              <button class="btn" [jpAct]="removePassword">Retirer le mot de passe</button>
            }
          </div>
        </section>
        <section jpPanel="Chiffrement de tes données">
          <div jpRow="Base et CV d’origine" [detail]="encryptionText()">
            <span class="pill" [class]="d['encryption'].active ? 'green' : 'amber'">{{
              d['encryption'].active ? 'Chiffrés' : 'En clair'
            }}</span>
          </div>
          @if (d['encryption'].failed) {
            <div jpNotice="warn">
              Le dernier changement n’a pas abouti. Tes données sont intactes, dans leur état précédent.
            </div>
          }
          <button class="btn" [jpAct]="toggleEncryption">
            {{ d['encryption'].active ? 'Remettre en clair' : 'Chiffrer mes données' }}
          </button>
          <div jpRow="Clé de chiffrement" [detail]="keyText()">
            <span class="pill" [class]="d['key'].mode === 'file' ? 'amber' : 'green'">{{
              d['key'].mode === 'file' ? 'Dans le dossier' : 'Protégée'
            }}</span>
          </div>
          @if (d['key'].mode !== 'password' && d['key'].systemReady) {
            <button class="btn" [jpAct]="moveKey">
              {{ d['key'].mode === 'file' ? 'Confier la clé au système' : 'Remettre la clé dans le dossier' }}
            </button>
          }
        </section>
        <section jpPanel="Lecture des documents">
          <div jpRow="Isolation" [detail]="d['documents'].label">
            <span class="pill" [class]="d['documents'].files ? 'green' : 'amber'">{{
              d['documents'].files ? 'Complète' : 'Partielle'
            }}</span>
          </div>
          <div
            jpRow="Antivirus"
            [detail]="
              d['documents'].antivirus
                ? d['documents'].antivirus + ' contrôle chaque document reçu, sur ce PC'
                : 'Aucun antivirus détecté : les documents sont seulement isolés'
            "
          >
            <span class="pill" [class]="d['documents'].antivirus ? 'green' : 'amber'">{{
              d['documents'].antivirus ? 'Actif' : 'Absent'
            }}</span>
          </div>
          <p class="muted">
            Un document reçu est ouvert dans un programme à part. En mode strict, le choix par défaut, les outils que ce
            système ne peut pas isoler complètement ne sont pas lancés : un PDF est lu par le lecteur intégré, une image
            est refusée. Sous Linux, installer bubblewrap rend l’isolation complète.
          </p>
          <button class="btn" [jpAct]="toggleStrict">
            {{ d['documents'].strict ? 'Quitter le mode strict' : 'Activer le mode strict' }}
          </button>
        </section>
      </div>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Protection {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  private readonly session = inject(Session);
  protected form = blank();
  protected readonly page = live(() => this.api.get('/api/protection'));
  protected readonly encryptionText = computed(() => {
    const { active, pending } = this.page.value()!['encryption'];
    if (pending) return 'Changement prévu au prochain démarrage de JobPilot';
    return active ? 'Illisibles sans la clé' : 'Lisibles par tout programme de ta session';
  });
  protected readonly keyText = computed(() => {
    const { mode, system } = this.page.value()!['key'];
    if (mode === 'system') return system;
    return mode === 'password'
      ? 'Mot de passe maître demandé au démarrage'
      : 'À côté des données : une copie de tout le dossier serait lisible';
  });

  private async send(what: string, body: object, done: string): Promise<void> {
    await this.api.post('/api/protection/' + what, body);
    await this.page.reload();
    this.ui.toast(done);
  }
  protected readonly savePassword = async (): Promise<void> => {
    const { current, password, again, closeSessions } = this.form;
    if (password !== again) throw new Error('Les deux mots de passe sont différents.');
    await this.send('password', { current, password, closeSessions }, 'Mot de passe enregistré.');
    this.session.unlock.set('');
    this.form = blank();
  };
  protected readonly removePassword = async (): Promise<void> => {
    if (!this.ui.confirm('Retirer le mot de passe local ? Les actions sensibles ne seront plus protégées.')) return;
    await this.send('password', { current: this.form.current, remove: true }, 'Mot de passe retiré.');
    this.form = blank();
  };
  protected readonly toggleEncryption = async (): Promise<void> => {
    const wanted = !this.page.value()!['encryption'].active;
    const question = wanted
      ? 'Chiffrer la base et les CV au prochain démarrage ? Fais d’abord une sauvegarde : sans la clé, rien ne pourra être relu.'
      : 'Remettre la base et les CV en clair au prochain démarrage ?';
    if (!this.ui.confirm(question)) return;
    await this.send('encryption', { wanted, confirm: true }, 'Prévu au prochain démarrage.');
  };
  protected readonly moveKey = async (): Promise<void> => {
    const mode = this.page.value()!['key'].mode === 'file' ? 'system' : 'file';
    if (!this.ui.confirm('Changer l’endroit où la clé est gardée ?')) return;
    await this.send('key', { mode, confirm: true }, 'Clé déplacée.');
  };
  protected readonly toggleStrict = async (): Promise<void> => {
    const { strict, files } = this.page.value()!['documents'];
    const question =
      'Ce système n’isole pas complètement ces outils : un document piégé pourrait lire tes fichiers. Les autoriser quand même ?';
    if (strict && !files && !this.ui.confirm(question)) return;
    await this.send('documents', { strict: !strict }, 'Choix enregistré.');
  };
}
