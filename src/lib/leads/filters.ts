import {
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from 'nuqs/server';

import { contactStatuses, type LeadOrigin, leadOrigins, websiteStatuses } from './labels';

export const SORTS = ['score', 'name', 'updated', 'included', 'contact', 'priority'] as const;

/**
 * Table columns (id → label). `name` is always visible.
 */
export const TABLE_COLUMNS = {
  score: 'Score',
  name: 'Nome',
  niche: 'Nicho',
  region: 'Região',
  status: 'Status',
  site: 'Site',
  rating: 'Nota/Avaliações',
  whatsapp: 'WhatsApp',
  nextAction: 'Próxima ação',
  contact: 'Último contato',
  priority: 'Prioridade',
} as const;
export type TableColumn = keyof typeof TABLE_COLUMNS;
export const tableColumnIds = Object.keys(TABLE_COLUMNS) as TableColumn[];

/**
 * List state in the URL (SPEC 6.2). Used by the client (nuqs) and the server
 * (createLoader).
 */
export const leadSearchParams = {
  q: parseAsString.withDefault(''),
  status: parseAsArrayOf(parseAsStringLiteral(contactStatuses)).withDefault([]),
  niche: parseAsInteger,
  region: parseAsInteger,
  smin: parseAsInteger,
  smax: parseAsInteger,
  site: parseAsArrayOf(parseAsStringLiteral(websiteStatuses)).withDefault([]),
  wa: parseAsStringLiteral(['yes', 'no'] as const),
  dnc: parseAsStringLiteral(['hide', 'show', 'only'] as const).withDefault('hide'),
  deal: parseAsStringLiteral(['open', 'none'] as const),
  overdue: parseAsBoolean.withDefault(false),
  from: parseAsString,
  to: parseAsString,
  origin: parseAsStringLiteral(leadOrigins),
  sort: parseAsStringLiteral(SORTS).withDefault('score'),
  dir: parseAsStringLiteral(['asc', 'desc'] as const).withDefault('desc'),
  cols: parseAsArrayOf(parseAsStringLiteral(tableColumnIds)).withDefault([...tableColumnIds]),
  lead: parseAsString,
};

export interface LeadFilters {
  deal: 'none' | 'open' | null;
  dir: 'asc' | 'desc';
  dnc: 'hide' | 'only' | 'show';
  from: null | string;
  /**
   * MCP only: filters by having (true) or not having (false) a priority /
   * session link.
   */
  hasPriority?: boolean;
  hasSession?: boolean;
  niche: null | number;
  origin: LeadOrigin | null;
  overdue: boolean;
  q: string;
  region: null | number;
  site: Array<(typeof websiteStatuses)[number]>;
  smax: null | number;
  smin: null | number;
  sort: (typeof SORTS)[number];
  status: Array<(typeof contactStatuses)[number]>;
  to: null | string;
  wa: 'no' | 'yes' | null;
}

/**
 * Keys that make up the filter (the rest is just presentation).
 */
export const FILTER_KEYS = [
  'q',
  'status',
  'niche',
  'region',
  'smin',
  'smax',
  'site',
  'wa',
  'dnc',
  'deal',
  'overdue',
  'from',
  'to',
  'origin',
] as const;
