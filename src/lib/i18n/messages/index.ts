import { type Locale } from '../config';
import { auth } from './auth';
import { automation } from './automation';
import { calendar } from './calendar';
import { common } from './common';
import { consent } from './consent';
import { dashboard } from './dashboard';
import { designSystem } from './design-system';
import { errors } from './errors';
import { funnel } from './funnel';
import { labels } from './labels';
import { leadImport } from './lead-import';
import { leads } from './leads';
import { nav } from './nav';
import { publicPages } from './public-pages';
import { pwa } from './pwa';
import { rowIssues } from './row-issues';
import { settings } from './settings';
import { validation } from './validation';

const ptBR = {
  common: common['pt-BR'],
  nav: nav['pt-BR'],
  dashboard: dashboard['pt-BR'],
  funnel: funnel['pt-BR'],
  calendar: calendar['pt-BR'],
  leads: leads['pt-BR'],
  leadImport: leadImport['pt-BR'],
  automation: automation['pt-BR'],
  settings: settings['pt-BR'],
  pwa: pwa['pt-BR'],
  auth: auth['pt-BR'],
  consent: consent['pt-BR'],
  publicPages: publicPages['pt-BR'],
  designSystem: designSystem['pt-BR'],
  labels: labels['pt-BR'],
  errors: errors['pt-BR'],
  validation: validation['pt-BR'],
  rowIssues: rowIssues['pt-BR'],
};

/**
 * Every text of the interface. The pt-BR catalog is the source of the type: a
 * key missing in `en` does not compile. The long public pages are apart, in
 * `../content`, so they never reach the browser bundle.
 */
export type Messages = typeof ptBR;

export const catalogs: Record<Locale, Messages> = {
  'pt-BR': ptBR,
  'en': {
    common: common.en,
    nav: nav.en,
    dashboard: dashboard.en,
    funnel: funnel.en,
    calendar: calendar.en,
    leads: leads.en,
    leadImport: leadImport.en,
    automation: automation.en,
    settings: settings.en,
    pwa: pwa.en,
    auth: auth.en,
    consent: consent.en,
    publicPages: publicPages.en,
    designSystem: designSystem.en,
    labels: labels.en,
    errors: errors.en,
    validation: validation.en,
    rowIssues: rowIssues.en,
  },
};
