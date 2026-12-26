import { inject, Injectable } from '@angular/core';
import { Api } from './api';
import { Payload } from './models';
import { Store } from './store';
import { Ui } from './ui';

/** Fenêtres ouvertes depuis plusieurs écrans. Chacune n'est chargée qu'à sa première ouverture. */
@Injectable({ providedIn: 'root' })
export class Dialogs {
  private readonly api = inject(Api);
  private readonly store = inject(Store);
  private readonly ui = inject(Ui);

  readonly addOffer = async (url = ''): Promise<void> => {
    this.ui.open((await import('../features/jobs/add-offer')).AddOffer, { url });
  };
  async job(id: string, tab = 'overview'): Promise<void> {
    if (!this.store.job(id)) throw new Error('Offre introuvable.');
    const [{ JobDialog }, analysis] = await Promise.all([
      import('../features/jobs/job-dialog'),
      this.api.get('/api/analysis/' + encodeURIComponent(id)),
    ]);
    this.ui.open(JobDialog, { id, initial: analysis, start: tab });
  }
  /** Ouvre le dossier de l'offre, ou propose de le préparer. */
  async startDossier(jobId: string, profileId = ''): Promise<void> {
    const existing = this.store.dossierOf(jobId);
    if (existing) return this.dossier(existing.id);
    this.ui.open((await import('../features/jobs/dossier-new')).DossierNew, { jobId, preferred: profileId });
  }
  async dossier(id: string): Promise<void> {
    const [{ DossierDialog, withQuality }, dossier] = await Promise.all([
      import('../features/jobs/dossier-dialog'),
      this.api.get('/api/applications/' + encodeURIComponent(id)),
    ]);
    this.ui.open(DossierDialog, { initial: await withQuality(this.api, dossier) });
  }
  async agentDraft(id: string, done: () => unknown = () => null): Promise<void> {
    const [{ AgentDraft }, draft] = await Promise.all([
      import('../features/team/agent-draft'),
      this.api.get('/api/agents/drafts/' + encodeURIComponent(id)),
    ]);
    this.ui.open(AgentDraft, { draft, done });
  }
  async reply(draft: Payload | string, done: () => unknown = () => null): Promise<void> {
    const [{ ReplyDialog }, initial] = await Promise.all([
      import('../features/profile/reply-dialog'),
      typeof draft === 'string' ? this.api.get('/api/replies/' + encodeURIComponent(draft)) : draft,
    ]);
    this.ui.open(ReplyDialog, { initial, done });
  }
  async conflicts(result: Payload): Promise<void> {
    if (!result['conflicts']) return;
    this.ui.open((await import('../features/jobs/conflicts')).ConflictsDialog, { result });
  }
}
