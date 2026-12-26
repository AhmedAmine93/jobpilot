/* eslint-disable @typescript-eslint/no-explicit-any */
/** Réponses du serveur local. Seuls les champs utilisés partout sont décrits ; le reste demeure ouvert. */
export type Payload = Record<string, any>;

export interface Job extends Payload {
  id: string;
  title: string;
  company: string;
  category: string;
  location: string;
  status: string;
  index: number;
  favorite?: boolean;
  availability?: string;
  appliedAt?: string;
  nextAction?: string;
  interview?: string;
}
export interface Profile extends Payload {
  id: string;
  label: string;
  name: string;
  version: number;
  cv: string;
  family: string;
  hasText?: boolean;
  hasOriginalPDF?: boolean;
}
export interface CvVersion extends Payload {
  id: string;
  job_id: string;
  profile_id: string;
  profile_label: string;
  label: string;
  created: string;
}
export interface DossierSummary extends Payload {
  id: string;
  jobId: string;
  profileId: string;
  title: string;
  company: string;
  revision: number;
  state: string;
  stale: boolean;
}
export interface Bootstrap extends Payload {
  csrf: string;
  demo: boolean;
  version: string;
  onboarded: boolean;
  profile: Profile;
  profiles: Profile[];
  jobs: Job[];
  versions: CvVersion[];
  applications: DossierSummary[];
  events: Payload[];
  statuses: string[];
  categories: string[];
}
export interface Mail extends Payload {
  id: string;
  subject: string;
  category: string;
  linkedJob?: string;
}
