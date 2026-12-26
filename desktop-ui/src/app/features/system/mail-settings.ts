import { Component, computed, inject } from '@angular/core';
import { Api } from '../../core/api';
import { editable } from '../../core/editable';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

/** Connexions Outlook, Gmail et IMAP. Les secrets saisis ne sont jamais réaffichés. */
@Component({
  selector: 'jp-mail-settings',
  host: { class: 'part' },
  imports: [KIT],
  template: `
    <div class="settings-grid">
      <section jpPanel="Microsoft Outlook">
        <span controls class="pill" [class]="outlook()['connected'] ? 'green' : 'amber'">{{
          outlook()['connected'] ? 'Connecté' : 'Non connecté'
        }}</span>
        <p>Connexion Microsoft OAuth avec consentement. Aucun mot de passe n’est demandé ou enregistré.</p>
        <label class="field"
          >ID d’application Microsoft (client ID)<input
            placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
            [(ngModel)]="outlookForm().clientId"
        /></label>
        <label class="field"
          >Type de compte Microsoft<select [jpSelect]="accountTypes" [(value)]="outlookForm().accountType"></select
        ></label>
        <label class="check"
          ><input type="checkbox" [(ngModel)]="outlookForm().send" /> Autoriser aussi l’envoi de mails après validation
          manuelle (Mail.Send).</label
        >
        <label class="check"
          ><input type="checkbox" [(ngModel)]="outlookForm().calendar" /> Autoriser la lecture seule des disponibilités
          Outlook (Calendars.ReadBasic, reconnexion requise)</label
        >
        <label class="check"
          ><input type="checkbox" [(ngModel)]="outlookForm().auto" /> Synchroniser automatiquement jusqu’à 300 mails
          récents de réception toutes les 5 minutes pendant que le serveur fonctionne.</label
        >
        <div class="actions">
          <button class="btn" [jpAct]="saveOutlook">Enregistrer</button>
          <button class="btn primary" [jpAct]="connectOutlook">Se connecter à Microsoft</button>
          @if (outlook()['connected']) {
            <button class="btn" [jpAct]="testOutlook">Tester la connexion</button>
            <button class="btn danger" [jpAct]="disconnectOutlook">Déconnecter</button>
          }
        </div>
        <details>
          <summary>Comment obtenir un identifiant Microsoft ?</summary>
          <ol class="steps">
            <li>
              Ouvre
              <a href="https://entra.microsoft.com/" target="_blank" rel="noopener noreferrer">Microsoft Entra</a> et
              crée une inscription d’application compatible avec ton type de compte (personnel ou organisationnel selon
              le cas).
            </li>
            <li>
              Dans Authentification, ajoute une plateforme application mobile et bureau, URI de redirection
              <strong>http://localhost:{{ port }}/oauth/callback</strong>. Configure-la comme client public.
            </li>
            <li>
              Dans Autorisations API, ajoute les permissions déléguées Microsoft Graph <strong>User.Read</strong> et
              <strong>Mail.Read</strong>, éventuellement <strong>Mail.Send</strong>.
            </li>
            <li>Copie l’ID application ici, puis clique sur « Se connecter à Microsoft » pour autoriser l’accès.</li>
          </ol>
          <p class="hint">
            Cette procédure requiert la création d’une inscription Microsoft. La connexion n’est pas active avant ton
            consentement.
          </p>
        </details>
      </section>
      <section jpPanel="Gmail · lecture OAuth">
        <p>
          Lecture seule des 50 messages récents de réception.
          {{ gmail()['connected'] ? 'Connecté à ' + gmail()['account'] : 'Non connecté' }}
        </p>
        <label class="field">ID client Google<input [(ngModel)]="gmailForm().clientId" /></label>
        <label class="field"
          >Secret client Google<input
            type="password"
            autocomplete="off"
            [placeholder]="gmail()['configured'] ? 'Enregistré (non affiché)' : 'Secret OAuth'"
            [(ngModel)]="secrets.gmail"
        /></label>
        <label class="check"
          ><input type="checkbox" [(ngModel)]="gmailForm().auto" /> Synchroniser toutes les 15 minutes</label
        >
        <label class="check"
          ><input type="checkbox" [(ngModel)]="gmailForm().calendar" /> Autoriser les disponibilités Google Calendar
          (reconnexion requise)</label
        >
        <div class="actions">
          <button class="btn" [jpAct]="saveGmail">Enregistrer</button>
          <button class="btn primary" [jpAct]="connectGmail">Connecter Gmail</button>
          @if (gmail()['connected']) {
            <button class="btn danger" [jpAct]="disconnectGmail">Déconnecter</button>
          }
        </div>
        <details>
          <summary>Configuration Google Cloud</summary>
          <p>
            Active Gmail API, configure un écran de consentement et un client OAuth de type application Web avec cette
            URI exacte :
            <strong>{{ gmail()['redirect'] || 'http://localhost:' + port + '/oauth/gmail/callback' }}</strong>. Ajoute
            ton compte comme testeur si nécessaire. L’autorisation Gmail demandée est gmail.readonly ; active aussi
            Google Calendar API et autorise calendar.freebusy uniquement si tu souhaites consulter l’agenda.
          </p>
        </details>
        @if (gmail()['error']) {
          <div jpNotice="warn">{{ gmail()['error'] }}</div>
        }
      </section>
      <section jpPanel="Autres messageries · IMAP TLS">
        <p>
          Lecture des 50 messages récents via IMAP, sans envoi et sans téléchargement durable des pièces jointes.
          Modules optionnels nécessaires (voir README).
        </p>
        <label class="field"
          >Fournisseur<select [jpSelect]="store.data()['imapProviders'] ?? []" [(value)]="imapForm().provider"></select
        ></label>
        <label class="field">Adresse / identifiant<input [(ngModel)]="imapForm().user" /></label>
        <label class="field"
          >Mot de passe d’application<input
            type="password"
            autocomplete="off"
            [placeholder]="imap()['configured'] ? 'Enregistré (non affiché)' : 'Mot de passe d’application'"
            [(ngModel)]="secrets.imap"
        /></label>
        <label class="check"
          ><input type="checkbox" [(ngModel)]="imapForm().auto" /> Synchroniser toutes les 15 minutes</label
        >
        <div class="actions">
          <button class="btn primary" [jpAct]="saveImap">Enregistrer</button>
          @if (imap()['configured']) {
            <button class="btn danger" [jpAct]="disconnectImap">Déconnecter</button>
          }
        </div>
        <p class="hint">
          N’utilise pas ton mot de passe principal si le fournisseur propose des mots de passe d’application. Certains
          comptes n’autorisent que OAuth : utilise alors leur connecteur dédié s’il existe. Connexion TLS obligatoire.
        </p>
        @if (imap()['error']) {
          <div jpNotice="warn">{{ imap()['error'] }}</div>
        }
      </section>
    </div>
  `,
})
export class MailSettings {
  private readonly api = inject(Api);
  private readonly ui = inject(Ui);
  protected readonly store = inject(Store);
  protected readonly port = location.port;
  protected readonly accountTypes = [
    ['consumers', 'Personnel (Outlook / Hotmail)'],
    ['common', 'Personnel ou professionnel / scolaire'],
  ] as const;
  protected readonly secrets = { gmail: '', imap: '' };
  protected readonly outlook = computed((): Payload => this.store.data()['outlook']);
  protected readonly gmail = computed((): Payload => this.store.data()['gmail'] ?? {});
  protected readonly imap = computed((): Payload => this.store.data()['imap'] ?? {});
  protected readonly outlookForm = editable(() => {
    const o = this.outlook();
    return {
      clientId: (o['clientId'] || '') as string,
      send: !!o['send'],
      calendar: !!o['calendar'],
      auto: !!o['auto'],
      accountType: (o['accountType'] || 'consumers') as string,
    };
  });
  protected readonly gmailForm = editable(() => {
    const g = this.gmail();
    return { clientId: (g['clientId'] || '') as string, auto: !!g['auto'], calendar: !!g['calendar'] };
  });
  protected readonly imapForm = editable(() => {
    const i = this.imap();
    return { provider: (i['provider'] || 'yahoo') as string, user: (i['user'] || '') as string, auto: !!i['auto'] };
  });

  private async change(url: string, body: Payload, message: string): Promise<void> {
    await this.finish(this.api.post('/api/' + url, body), message);
  }
  private async finish(request: Promise<unknown>, message: string): Promise<void> {
    await request;
    await this.store.refresh();
    this.ui.toast(message);
  }
  private sendOutlook(): Promise<unknown> {
    return this.outlookForm.save((f) => this.api.post('/api/outlook/config', { ...f, clientId: f.clientId.trim() }));
  }
  private async sendGmail(): Promise<void> {
    await this.gmailForm.save((f) => this.api.post('/api/gmail/config', { ...f, clientSecret: this.secrets.gmail }));
    this.secrets.gmail = '';
  }
  protected readonly saveOutlook = (): Promise<void> =>
    this.finish(this.sendOutlook(), 'Configuration Outlook enregistrée.');
  protected readonly connectOutlook = async (): Promise<void> => {
    await this.sendOutlook();
    location.href = (await this.api.post('/api/outlook/connect'))['url'];
  };
  protected readonly testOutlook = async (): Promise<void> => {
    this.ui.toast('Connexion vérifiée : ' + (await this.api.post('/api/outlook/test'))['account']);
  };
  protected readonly disconnectOutlook = async (): Promise<void> => {
    const question =
      'Déconnecter Outlook et effacer les messages synchronisés ? Les messages importés manuellement et les candidatures seront conservés.';
    if (this.ui.confirm(question)) await this.change('outlook/disconnect', {}, 'Outlook déconnecté.');
  };
  protected readonly saveGmail = (): Promise<void> => this.finish(this.sendGmail(), 'Configuration Gmail enregistrée.');
  protected readonly connectGmail = async (): Promise<void> => {
    await this.sendGmail();
    location.href = (await this.api.post('/api/gmail/connect'))['url'];
  };
  protected readonly disconnectGmail = async (): Promise<void> => {
    if (this.ui.confirm('Déconnecter Gmail et effacer ses messages synchronisés ?'))
      await this.change('gmail/disconnect', {}, 'Gmail déconnecté.');
  };
  protected readonly saveImap = async (): Promise<void> => {
    const request = this.imapForm.save((f) => this.api.post('/api/imap/config', { ...f, password: this.secrets.imap }));
    await this.finish(request, 'Configuration IMAP enregistrée.');
    this.secrets.imap = '';
  };
  protected readonly disconnectImap = async (): Promise<void> => {
    if (this.ui.confirm('Retirer l’accès IMAP et ses messages synchronisés ?'))
      await this.change('imap/config', { remove: true }, 'IMAP déconnecté.');
  };
}
