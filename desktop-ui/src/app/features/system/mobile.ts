import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Api } from '../../core/api';
import { live } from '../../core/live';
import { Payload } from '../../core/models';
import { Store } from '../../core/store';
import { Ui } from '../../core/ui';
import { KIT } from '../../shared/kit';

const SCOPES: Record<string, string> = {
  activity: 'Activité et alertes',
  career: 'Offres, suivi, sujets des mails et créneaux',
  profile: 'Lire et modifier le profil professionnel choisi',
  control: 'Contrôler la file et lancer les quatre agents locaux autorisés',
  approvals: 'Consulter et valider les brouillons de CV du profil associé',
  applications: 'Relire et valider les dossiers de candidature de ce profil (aucun envoi)',
  interview: 'Pratiquer les séances d’entretien du profil associé',
  negotiation: 'Lire les propositions chiffrées, comparaisons et brouillons de négociation du profil associé',
  watcher: 'Guetteur : relire et envoyer une prise de contact',
  learning: 'Consulter le plan de formation du profil et déclarer la progression (pas l’obtention)',
};

@Component({
  selector: 'jp-mobile',
  imports: [KIT],
  template: `
    <div
      jpHead="Compagnon mobile"
      desc="Associe ton téléphone à JobPilot via le réseau privé et gère ses autorisations."
    >
      <button class="btn primary" [jpAct]="page.reload">Actualiser</button>
    </div>
    @if (page.value(); as m) {
      @if (m['enabled']) {
        <div jpNotice>Canal HTTPS prêt : {{ m['origin'] }} · Accessible uniquement sur le réseau privé configuré.</div>
      } @else {
        <div jpNotice="warn">
          {{
            m['error'] ||
              'Canal mobile désactivé. Crée le certificat ci-dessous, puis démarre JobPilot avec JOBPILOT_MOBILE=1.'
          }}
        </div>
      }
      <section jpPanel="Connexion locale ou distante">
        <p>
          Pour utiliser JobPilot hors de chez toi, connecte le PC et le téléphone au même VPN privé (par exemple
          Tailscale). Choisis ensuite l’adresse IPv4 du VPN et crée le certificat pour cette adresse. Le même VPN doit
          rester actif, y compris à domicile.
        </p>
        <p class="hint">
          Une seule interface est écoutée. Changer d’adresse ou de nom peut nécessiter un nouveau certificat et une
          nouvelle association. Ne redirige aucun port sur ta box et n’utilise pas de tunnel public.
        </p>
        @if (vpnAddresses().length) {
          <p>
            Adresses compatibles avec le réseau VPN 100.64.0.0/10 : {{ vpnAddresses().join(', ') }}. Vérifie laquelle
            est celle de Tailscale avant de la sélectionner.
          </p>
        } @else {
          <p class="hint">
            Aucune adresse 100.64.0.0/10 détectée. Si tu utilises Tailscale, active-le sur le PC puis actualise. Un
            autre VPN peut utiliser une adresse privée classique.
          </p>
        }
        @if (m['enabled'] && m['origin']) {
          <button class="btn" [jpAct]="copyOrigin">Copier l’adresse de connexion</button>
        }
        <p class="hint">
          Le canal actif sur ce PC ne prouve pas que le téléphone peut le joindre. Vérifie la connexion en Wi-Fi puis en
          4G/5G. Ne contourne jamais un avertissement de certificat.
        </p>
      </section>
      <section jpPanel="Certificat et confiance du téléphone">
        @if (m['ownFiles']) {
          <p class="hint">Certificat fourni par tes propres fichiers TLS : son renouvellement est à ta charge.</p>
        } @else {
          @if (m['certificate']; as c) {
            @if (c['moved']) {
              <div jpNotice="warn">
                L’adresse {{ c['host'] }} n’est plus celle de ce PC. Crée un nouveau certificat, ou réserve cette
                adresse dans ta box.
              </div>
            }
            <div
              [jpRow]="c['origin']"
              [detail]="
                'Expire ' +
                (c['expiresAt'] | moment) +
                ' · renouvelé tout seul 30 jours avant · autorité valable jusqu’au ' +
                (c['authorityExpiresAt'] | moment)
              "
            ></div>
            <p class="hint">
              Une seule fois par téléphone : envoie-toi ce fichier, installe-le comme autorité de confiance et compare
              l’empreinte. Cette autorité ne vaut que pour l’adresse ci-dessus.
            </p>
            <p class="small">
              <code>{{ c['fingerprint'] }}</code>
            </p>
            <a class="btn" href="/api/mobile/authority" download="jobpilot-autorite.crt">Télécharger l’autorité</a>
          }
          <label class="field"
            >Adresse de ce PC<select [jpSelect]="m['addresses'] ?? []" [(value)]="host"></select
          ></label>
          <label class="field"
            >Nom facultatif (.local, .home.arpa ou .ts.net)<input
              autocomplete="off"
              placeholder="mon-pc.local"
              [(ngModel)]="hostname"
          /></label>
          <button class="btn" [disabled]="!(m['addresses'] ?? []).length" [jpAct]="certify">
            {{ m['certificate'] ? 'Remplacer le certificat' : 'Créer le certificat' }}
          </button>
        }
      </section>
      <section jpPanel="Nouvelle invitation">
        <label class="field">Profil associé<select [jpSelect]="profiles()" [(value)]="profile"></select></label>
        <p class="hint">
          L’activité est obligatoire. Les autres permissions sont facultatives et ne pourront pas être augmentées par le
          téléphone. Le compagnon ne montre que les dossiers, les notifications et les comptes explicitement rattachés à
          ce profil.
        </p>
        @for (s of scopes; track s[0]) {
          <label class="check"
            ><input type="checkbox" [disabled]="s[0] === 'activity'" [(ngModel)]="granted[s[0]]" /> {{ s[1] }}</label
          >
        }
        @if (invitation(); as i) {
          <div class="notice">
            <div>
              <strong>Invitation temporaire · expire {{ i['expiresAt'] | moment }}</strong>
              <p>
                Sur le téléphone, scanne le QR avec l’appareil photo ou avec JobPilot natif, ou ouvre cette adresse
                HTTPS et saisis le code. Ne le partage qu’avec ton propre appareil.
              </p>
              <p>
                <strong>{{ m['origin'] }}</strong>
              </p>
              <input readonly aria-label="Code temporaire" [value]="i['secret']" />
              <button class="btn small-btn" [jpAct]="() => ui.copy(i!['secret'], 'Code temporaire copié.')">
                Copier le code
              </button>
              @if (i['qr']) {
                <p>
                  <img
                    width="240"
                    height="240"
                    alt="Code QR temporaire pour le compagnon web ou natif"
                    [src]="i['qr']"
                  />
                </p>
              }
            </div>
          </div>
        }
        <div class="actions">
          <button class="btn primary" [disabled]="!m['enabled']" [jpAct]="invite">Créer une invitation (5 min)</button>
          <button class="btn small-btn" [jpAct]="cancel">Annuler l’invitation</button>
        </div>
      </section>
      <section jpPanel="Confirmation de l’appareil">
        @for (p of m['pending'] ?? []; track p.id) {
          <div class="task-card">
            <div class="stack">
              <strong>{{ p.label }}</strong>
              <span class="small">{{ rights(p.scopes) }}</span>
              <span class="small">Expire {{ p.expiresAt | moment }}</span>
              @if (p.state === 'approved') {
                <span class="pill green">Autorisé, connexion du téléphone en attente</span>
              } @else {
                <label class="field"
                  >Saisis le code à six chiffres affiché sur le téléphone. Vérifie le nom et les droits.<input
                    inputmode="numeric"
                    maxlength="6"
                    autocomplete="off"
                    placeholder="000000"
                    [(ngModel)]="comparison"
                /></label>
                <button class="btn primary" [jpAct]="() => approve(p.id)">Confirmer l’appareil</button>
              }
            </div>
          </div>
        } @empty {
          <div
            jpEmpty="Aucune demande en attente"
            desc="Actualise après avoir saisi l’invitation sur le téléphone."
          ></div>
        }
      </section>
      <section jpPanel="Appareils et sessions">
        @for (d of m['devices'] ?? []; track d.id) {
          <div
            [jpRow]="d.label"
            [detail]="
              rights(d.scopes) + ' · Dernière activité ' + (d.lastSeen | moment) + ' · expire ' + (d.expiresAt | moment)
            "
          >
            <div class="actions">
              <span class="pill" [class]="d.revoked || d.expired ? 'amber' : 'green'">{{
                d.revoked ? 'Révoqué' : d.expired ? 'Expiré' : 'Actif'
              }}</span>
              @if (d.pushSubscribed) {
                <button class="btn small-btn" [jpAct]="() => disablePush(d.id)">Désactiver push</button>
              }
              @if (!d.revoked && !d.expired) {
                <button class="btn danger small-btn" [jpAct]="() => revoke(d.id)">Révoquer</button>
              }
            </div>
          </div>
        } @empty {
          <div jpEmpty="Aucun appareil associé" desc="Crée une invitation puis confirme le téléphone."></div>
        }
      </section>
      <div jpNotice>
        {{
          m['push']?.available
            ? 'Push web disponible. Chaque téléphone doit l’autoriser dans Compte.'
            : m['push']?.reason || 'Push web désactivé sur le PC.'
        }}
      </div>
      <div jpNotice>
        Le compagnon ne fonctionne pas hors du réseau privé et ne peut ni valider une candidature à envoyer, ni envoyer
        un mail. Ne redirige aucun port sur Internet.
      </div>
    } @else {
      <jp-wait [source]="page" />
    }
  `,
})
export class Mobile {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  protected readonly ui = inject(Ui);
  protected readonly scopes = Object.entries(SCOPES);
  protected readonly granted: Record<string, boolean> = { activity: true };
  protected comparison = '';
  protected host = '';
  protected hostname = '';
  protected readonly page = live(() => this.api.get('/api/mobile/status'));
  protected readonly vpnAddresses = computed(() =>
    ((this.page.value()?.['addresses'] ?? []) as string[]).filter((address) => {
      const [a, b] = address.split('.').map(Number);
      return a === 100 && b >= 64 && b <= 127;
    }),
  );
  protected readonly profile = signal(this.store.profile().id);
  protected readonly profiles = computed(() =>
    (this.page.value()?.['profiles'] ?? []).map((p: Payload) => [p['id'] as string, p['label'] as string] as const),
  );
  private readonly created = signal<Payload | null>(null);
  private readonly now = signal(Date.now());
  protected readonly invitation = computed(() => {
    const i = this.created();
    return i && Date.parse(i['expiresAt']) > this.now() && !this.page.value()?.['pending']?.length ? i : null;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 5000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
  protected readonly copyOrigin = async (): Promise<void> => {
    const current = this.page.value();
    const origin = current?.['origin'];
    if (current?.['enabled'] && typeof origin === 'string' && origin) {
      await this.ui.copy(origin, 'Adresse HTTPS copiée.');
    }
  };
  protected rights(scopes: string[]): string {
    return scopes.map((s) => SCOPES[s] ?? s).join(' · ');
  }
  protected readonly invite = async (): Promise<void> => {
    const question = 'Créer une invitation temporaire avec ces permissions ? Toute invitation précédente sera annulée.';
    if (!this.ui.confirm(question)) return;
    const scopes = Object.keys(SCOPES).filter((s) => this.granted[s]);
    this.created.set(await this.api.post('/api/mobile/invite', { confirm: true, profileId: this.profile(), scopes }));
    await this.page.reload();
  };
  protected readonly certify = async (): Promise<void> => {
    const page = this.page.value();
    const host = this.host || page?.['addresses'][0];
    const question = page?.['certificate']
      ? 'Remplacer le certificat ? Chaque téléphone devra installer la nouvelle autorité.'
      : 'Créer un certificat pour ' + host + ' ? Aucun appareil n’est autorisé par cette seule étape.';
    if (!this.ui.confirm(question)) return;
    await this.api.post('/api/mobile/certificate', { confirm: true, host, name: this.hostname.trim() });
    await this.page.reload();
    this.ui.toast('Certificat créé. Il sert au prochain démarrage du canal mobile.');
  };
  protected readonly cancel = async (): Promise<void> => {
    if (!this.ui.confirm('Annuler toute invitation en attente ?')) return;
    await this.api.post('/api/mobile/cancel', { confirm: true });
    this.created.set(null);
    await this.page.reload();
  };
  protected async approve(id: string): Promise<void> {
    if (!this.ui.confirm('Confirmer cet appareil avec les permissions affichées ?')) return;
    await this.api.post('/api/mobile/confirm', { id, comparison: this.comparison.trim(), confirm: true });
    this.comparison = '';
    this.created.set(null);
    await this.page.reload();
    this.ui.toast('Appareil autorisé. Termine la connexion sur le téléphone.');
  }
  protected async disablePush(id: string): Promise<void> {
    if (!this.ui.confirm('Désactiver les notifications push de cet appareil ?')) return;
    await this.api.delete('/api/mobile/push/' + encodeURIComponent(id), { confirm: true });
    await this.page.reload();
    this.ui.toast('Push désactivé sur le PC.');
  }
  protected async revoke(id: string): Promise<void> {
    if (!this.ui.confirm('Révoquer cet appareil ? Il perdra immédiatement l’accès au PC.')) return;
    await this.api.delete('/api/mobile/devices/' + encodeURIComponent(id), { confirm: true });
    await this.page.reload();
    this.ui.toast('Appareil révoqué.');
  }
}
