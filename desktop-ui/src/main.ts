import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { legacyHash } from './app/core/legacy-hash';

// Les retours OAuth et les anciens favoris utilisent « /#settings » : on les traduit en « /#/settings ».
const translated = legacyHash(location.hash);
if (translated) history.replaceState(null, '', translated);

bootstrapApplication(App, appConfig).catch((error) => console.error(error));
