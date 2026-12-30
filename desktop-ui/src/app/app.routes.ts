import { Routes } from '@angular/router';
import { keepDrafts } from './core/drafts';

/** Chaque écran est chargé à sa première ouverture. */
const screens: Routes = [
  // Pilotage
  { path: 'dashboard', loadComponent: () => import('./features/pilotage/dashboard').then((m) => m.Dashboard) },
  { path: 'command', loadComponent: () => import('./features/pilotage/command').then((m) => m.Command) },
  { path: 'report', loadComponent: () => import('./features/pilotage/report').then((m) => m.Report) },
  { path: 'pilotage', loadComponent: () => import('./features/pilotage/pilotage').then((m) => m.Pilotage) },
  { path: 'activity', loadComponent: () => import('./features/pilotage/activity').then((m) => m.Activity) },
  {
    path: 'notifications',
    loadComponent: () => import('./features/pilotage/notifications').then((m) => m.Notifications),
  },
  // Recherche d'emploi
  { path: 'jobs', loadComponent: () => import('./features/jobs/jobs').then((m) => m.Jobs) },
  { path: 'watch', loadComponent: () => import('./features/jobs/watch').then((m) => m.Watch) },
  { path: 'pipeline', loadComponent: () => import('./features/jobs/pipeline').then((m) => m.Pipeline) },
  { path: 'incidents', loadComponent: () => import('./features/jobs/incidents').then((m) => m.Incidents) },
  { path: 'tasks', loadComponent: () => import('./features/jobs/tasks').then((m) => m.Tasks) },
  { path: 'calendar', loadComponent: () => import('./features/jobs/calendar').then((m) => m.Calendar) },
  // Profil et carrière
  { path: 'candidate', loadComponent: () => import('./features/profile/candidate').then((m) => m.CandidateScreen) },
  { path: 'cv', loadComponent: () => import('./features/profile/cv').then((m) => m.Cv) },
  { path: 'mail', loadComponent: () => import('./features/profile/mail').then((m) => m.MailScreen) },
  { path: 'replies', loadComponent: () => import('./features/profile/replies').then((m) => m.Replies) },
  { path: 'accounts', loadComponent: () => import('./features/profile/accounts').then((m) => m.Accounts) },
  {
    path: 'certifications',
    loadComponent: () => import('./features/profile/certifications').then((m) => m.Certifications),
  },
  { path: 'prepare', loadComponent: () => import('./features/profile/prepare').then((m) => m.Prepare) },
  { path: 'interviews', loadComponent: () => import('./features/profile/interviews').then((m) => m.Interviews) },
  { path: 'negotiation', loadComponent: () => import('./features/profile/negotiation').then((m) => m.Negotiation) },
  { path: 'workshop', loadComponent: () => import('./features/profile/workshop').then((m) => m.Workshop) },
  { path: 'workflow', loadComponent: () => import('./features/profile/workflow').then((m) => m.Workflow) },
  // Équipe et échanges
  { path: 'room', loadComponent: () => import('./features/team/room').then((m) => m.Room) },
  { path: 'messenger', loadComponent: () => import('./features/team/messenger').then((m) => m.Messenger) },
  { path: 'contacts', loadComponent: () => import('./features/team/contacts').then((m) => m.Contacts) },
  { path: 'team', loadComponent: () => import('./features/team/team').then((m) => m.Team) },
  { path: 'browser', loadComponent: () => import('./features/team/browser').then((m) => m.Browser) },
  { path: 'executions', loadComponent: () => import('./features/team/executions').then((m) => m.Executions) },
  { path: 'agents', loadComponent: () => import('./features/team/agents').then((m) => m.Agents) },
  { path: 'queue', loadComponent: () => import('./features/team/queue').then((m) => m.Queue) },
  { path: 'watcher', loadComponent: () => import('./features/team/watcher').then((m) => m.Watcher) },
  { path: 'workers', loadComponent: () => import('./features/team/workers').then((m) => m.Workers) },
  // Système
  { path: 'mobile', loadComponent: () => import('./features/system/mobile').then((m) => m.Mobile) },
  { path: 'security', loadComponent: () => import('./features/system/security').then((m) => m.Security) },
  { path: 'assist', loadComponent: () => import('./features/system/assist').then((m) => m.Assist) },
  { path: 'plugins', loadComponent: () => import('./features/system/plugins').then((m) => m.Plugins) },
  { path: 'ops', loadComponent: () => import('./features/system/ops').then((m) => m.Ops) },
  {
    path: 'configuration',
    loadComponent: () => import('./features/system/configuration').then((m) => m.Configuration),
  },
  { path: 'engine', loadComponent: () => import('./features/system/engine').then((m) => m.Engine) },
  { path: 'settings', loadComponent: () => import('./features/system/settings').then((m) => m.Settings) },
];
export const routes: Routes = [
  ...screens.map((route) => ({ ...route, canDeactivate: [keepDrafts] })),
  { path: '**', redirectTo: 'dashboard' },
];
