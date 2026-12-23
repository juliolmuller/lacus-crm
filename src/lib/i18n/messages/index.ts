import { type Locale } from '../config';
import { common } from './common';
import { dashboard } from './dashboard';
import { errors } from './errors';
import { labels } from './labels';
import { nav } from './nav';
import { rowIssues } from './row-issues';
import { validation } from './validation';

const ptBR = {
  common: common['pt-BR'],
  nav: nav['pt-BR'],
  dashboard: dashboard['pt-BR'],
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
    labels: labels.en,
    errors: errors.en,
    validation: validation.en,
    rowIssues: rowIssues.en,
  },
};
