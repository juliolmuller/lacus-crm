import { normalizeName } from '@/lib/normalize';

import {
  type ContactStatus,
  contactStatuses,
  type LeadOrigin,
  leadOrigins,
  originLabel,
  siteLabel,
  statusLabel,
  ticketLabel,
  type WebsiteStatus,
  websiteStatuses,
} from './labels';
import { issueOf, RowError, type RowIssue } from './row-error';

/**
 * The 40 spreadsheet fields, in column order A–AN. `key` is the column of the
 * banco.
 */
type Kind =
  | 'bool' // "Sim" / vazio
  | 'boolNull' // "Sim" / "Não" / vazio = desconhecido
  | 'date'
  | 'datetime'
  | 'id'
  | 'int'
  | 'long'
  | 'money'
  | 'niche'
  | 'origin'
  | 'place'
  | 'rating'
  | 'score'
  | 'site'
  | 'status'
  | 'text'
  | 'ticket';
export interface Column {
  /**
   * English CSV header, written on export. Import accepts it too.
   */
  header: string;
  key: string;
  kind: Kind;
  /**
   * Pt-BR header: the key of the internal row objects and the name of the form
   * fields. Import still accepts it, so spreadsheets with the old headers keep
   * working. The interface shows `m.labels.leadField[key]` instead.
   */
  label: string;
}

export const COLUMNS: readonly Column[] = [
  { header: 'ID', label: 'ID', key: 'id', kind: 'id' },
  { header: 'Business name', label: 'Nome do negócio', key: 'name', kind: 'text' },
  { header: 'Niche', label: 'Nicho', key: 'niche', kind: 'niche' },
  { header: 'City / neighborhood', label: 'Cidade / bairro', key: 'place', kind: 'place' },
  { header: 'Phone', label: 'Telefone', key: 'phone', kind: 'text' },
  { header: 'WhatsApp', label: 'WhatsApp', key: 'hasWhatsapp', kind: 'bool' },
  { header: 'Email', label: 'E-mail', key: 'email', kind: 'text' },
  {
    header: 'Decision-maker direct contact',
    label: 'Contato direto com o decisor',
    key: 'decisionMakerContact',
    kind: 'text',
  },
  { header: 'Current website', label: 'Site atual', key: 'websiteUrl', kind: 'text' },
  { header: 'Website status', label: 'Situação do site', key: 'websiteStatus', kind: 'site' },
  { header: 'Instagram', label: 'Instagram', key: 'instagram', kind: 'text' },
  {
    header: 'Other social networks',
    label: 'Outras redes sociais',
    key: 'otherSocials',
    kind: 'text',
  },
  { header: 'Google Maps link', label: 'Link no Google Maps', key: 'mapsUrl', kind: 'text' },
  { header: 'Maps rating', label: 'Nota no Maps', key: 'mapsRating', kind: 'rating' },
  {
    header: 'Maps review count',
    label: 'Nº de avaliações no Maps',
    key: 'mapsReviews',
    kind: 'int',
  },
  {
    header: 'Owner replies to reviews',
    label: 'Dono responde avaliações',
    key: 'ownerRepliesReviews',
    kind: 'boolNull',
  },
  {
    header: 'Complaints (Maps or Reclame Aqui)',
    label: 'Reclamações (Maps ou Reclame Aqui)',
    key: 'complaints',
    kind: 'long',
  },
  {
    header: 'Opening date (CNPJ)',
    label: 'Data de abertura (CNPJ)',
    key: 'cnpjOpenedAt',
    kind: 'date',
  },
  { header: 'Years in business', label: 'Anos de mercado', key: 'yearsInBusiness', kind: 'int' },
  {
    header: 'Company size (MEI, ME, EPP)',
    label: 'Porte (MEI, ME, EPP)',
    key: 'companySize',
    kind: 'text',
  },
  {
    header: 'Active ads (Meta or Google)',
    label: 'Anúncios ativos (Meta ou Google)',
    key: 'hasActiveAds',
    kind: 'bool',
  },
  {
    header: 'Instagram up to date',
    label: 'Instagram atualizado',
    key: 'instagramActive',
    kind: 'bool',
  },
  {
    header: 'Strong local competition with website',
    label: 'Concorrência local com site forte',
    key: 'strongLocalCompetition',
    kind: 'bool',
  },
  { header: 'Niche ticket', label: 'Ticket do nicho', key: 'ticket', kind: 'ticket' },
  { header: 'Score (0 to 100)', label: 'Score (0 a 100)', key: 'score', kind: 'score' },
  { header: 'Contact status', label: 'Status do contato', key: 'contactStatus', kind: 'status' },
  { header: 'Contact date', label: 'Data do contato', key: 'lastContactAt', kind: 'datetime' },
  { header: 'Channel', label: 'Canal', key: 'channel', kind: 'text' },
  {
    header: 'Response or objection',
    label: 'Resposta ou objeção',
    key: 'responseOrObjection',
    kind: 'long',
  },
  { header: 'Next action', label: 'Próxima ação', key: 'nextAction', kind: 'text' },
  {
    header: 'Proposal value (R$)',
    label: 'Valor da proposta (R$)',
    key: 'proposalValue',
    kind: 'money',
  },
  { header: 'Notes', label: 'Observações', key: 'notes', kind: 'long' },
  { header: 'Date added', label: 'Data de inclusão', key: 'includedAt', kind: 'date' },
  {
    header: 'Place ID (Google Maps)',
    label: 'Place ID (Google Maps)',
    key: 'placeId',
    kind: 'text',
  },
  { header: 'Address (Maps)', label: 'Endereço (Maps)', key: 'address', kind: 'text' },
  { header: 'Maps category', label: 'Categoria no Maps', key: 'mapsCategory', kind: 'text' },
  {
    header: 'Digital interest signals',
    label: 'Sinais de interesse digital',
    key: 'digitalSignals',
    kind: 'long',
  },
  { header: 'Business summary', label: 'Resumo do negócio', key: 'businessSummary', kind: 'long' },
  { header: 'Approach pitch', label: 'Argumento de abordagem', key: 'pitch', kind: 'long' },
  { header: 'Origin', label: 'Origem', key: 'origin', kind: 'origin' },
] as const;
/**
 * The pt-BR labels: form field names and internal row keys.
 */
export const LABELS = COLUMNS.map((c) => c.label);
/**
 * The English headers, written on export.
 */
export const HEADERS = COLUMNS.map((c) => c.header);

/**
 * Maps each file header to its canonical label, ignoring accents and case. A
 * header matches either the English header or the pt-BR label; anything else
 * maps to null.
 */
export function autoMapHeaders(csvHeaders: string[]): Record<string, null | string> {
  const byNorm = new Map<string, string>();

  for (const c of COLUMNS) {
    byNorm.set(normalizeName(c.label), c.label);
    byNorm.set(normalizeName(c.header), c.label);
  }

  return Object.fromEntries(csvHeaders.map((h) => [h, byNorm.get(normalizeName(h)) ?? null]));
}

/**
 * Applies the mapping: returns the row with the canonical headers (only the
 * mapped ones).
 */
export function applyMapping(
  row: Record<string, string>,
  mapping: Record<string, null | string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [from, to] of Object.entries(mapping))
    if (to && from in row) out[to] = row[from] ?? '';

  return out;
}

const TZ_OFFSET = '-03:00'; // America/Sao_Paulo (no daylight saving time since 2019)

export function parseBool(raw: string): boolean {
  const v = normalizeName(raw);

  if (['sim', 's', 'true', '1', 'x', 'yes'].includes(v)) return true;

  if (['', 'nao', 'n', 'false', '0', 'no'].includes(v)) return false;

  throw new RowError('notBoolean', raw);
}

/**
 * Dd/mm/yyyy or yyyy-mm-dd → "yyyy-mm-dd" (validates the calendar).
 */
export function parseDate(raw: string): string {
  const v = raw.trim();
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+\d{1,2}:\d{2})?$/.exec(v);
  const [y, mo, d] = m
    ? [m[3]!, m[2]!, m[1]!]
    : (/^(\d{4})-(\d{2})-(\d{2})/.exec(v)?.slice(1) ?? []);

  if (!y || !mo || !d) throw new RowError('invalidDate', raw);

  const iso = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;

  if (Number.isNaN(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso)
    throw new RowError('nonexistentDate', raw);

  return iso;
}

/**
 * Contact date → 12:00 America/Sao_Paulo (or the given time).
 */
export function parseContactDate(raw: string): Date {
  const time = /\s(\d{1,2}):(\d{2})$/.exec(raw.trim());
  const hhmm = time ? `${time[1]!.padStart(2, '0')}:${time[2]}` : '12:00';

  return new Date(`${parseDate(raw)}T${hhmm}:00${TZ_OFFSET}`);
}

export function parseNumber(raw: string): number {
  const v = raw.replace(/R\$|\s/g, '');
  const n = v.includes(',')
    ? Number(v.replace(/\./g, '').replace(',', '.'))
    : /^\d{1,3}(?:\.\d{3})+$/.test(v)
      ? Number(v.replace(/\./g, ''))
      : Number(v);

  if (!Number.isFinite(n)) throw new RowError('invalidNumber', raw);

  return n;
}

/**
 * "1,500.00" and "1,500" are how English writes thousands: the Brazilian format
 * would read 1.5.
 */
function hasEnglishThousands(raw: string): boolean {
  const v = raw.replace(/R\$|\s/g, '');

  return /,.*\./.test(v) || /^[+-]?\d{1,3}(?:,\d{3})+$/.test(v);
}

/**
 * Number typed in a form: thousands written the English way are refused, and
 * "+1.500" is 1500 (`parseNumber`, for spreadsheets, only knows it unsigned).
 */
export function parseTypedNumber(raw: string): number {
  if (hasEnglishThousands(raw)) throw new RowError('englishNumber', raw);

  const v = raw.replace(/R\$|\s/g, '');

  return /^[+-]\d{1,3}(?:\.\d{3})+$/.test(v) ? Number(v.replace(/\./g, '')) : parseNumber(raw);
}

const SITE_BY_LABEL = new Map<string, WebsiteStatus>([
  ...websiteStatuses.map((s) => [normalizeName(siteLabel[s]), s] as const),
  ['', 'unknown'],
  ['nao tem', 'none'],
  ['nao avaliavel', 'unknown'],
]);
const STATUS_BY_LABEL = new Map(
  contactStatuses.map((s) => [normalizeName(statusLabel[s]), s] as const),
);
/**
 * Accepts the pt-BR label ("Alto") and the enum value ("high").
 */
const TICKET_BY_TEXT = new Map(
  (Object.keys(ticketLabel) as Array<keyof typeof ticketLabel>).flatMap((t) => [
    [normalizeName(ticketLabel[t]), t] as const,
    [t, t] as const,
  ]),
);

/**
 * Accepts the pt-BR label ("Indicação de outros clientes") and the enum key
 * ("referral").
 */
const ORIGIN_BY_TEXT = new Map<string, LeadOrigin>(
  leadOrigins.flatMap((o) => [
    [normalizeName(originLabel[o]), o] as const,
    [normalizeName(o), o] as const,
  ]),
);

export interface ParsedRow {
  /**
   * Pt-BR text of each error, for the import report.
   */
  errors: string[];
  /**
   * The same errors by code, for the interface to translate.
   */
  issues: RowIssue[];
  nicheName?: string;
  place?: string;
  sheetScore?: null | number;
  ticket?: 'high' | 'low' | 'medium' | null;
  /**
   * Database-ready values, only for the fields present on the row.
   */
  values: Record<string, unknown>;
}

/**
 * Converts a row with canonical headers. A missing field is left out; an empty
 * one becomes null/false. `typed`: the row comes from a form, not from a
 * spreadsheet.
 */
export function parseLeadRow(
  row: Record<string, string>,
  { typed = false }: { typed?: boolean } = {},
): ParsedRow {
  const toNumber = typed ? parseTypedNumber : parseNumber;
  const out: ParsedRow = { values: {}, errors: [], issues: [] };
  for (const col of COLUMNS) {
    if (!(col.label in row)) continue;

    const raw = (row[col.label] ?? '').trim();

    try {
      const v = out.values;

      switch (col.kind) {
        case 'bool':
          v[col.key] = parseBool(raw);
          break;
        case 'boolNull':
          v[col.key] = raw ? parseBool(raw) : null;
          break;
        case 'date':
          if (col.key === 'includedAt') {
            if (raw) v[col.key] = parseDate(raw); // empty: keeps the database default
          } else v[col.key] = raw ? parseDate(raw) : null;

          break;
        case 'datetime':
          v[col.key] = raw ? parseContactDate(raw) : null;
          break;
        case 'id':
          if (raw) v.id = raw.toLowerCase();

          if (
            raw
            && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
              v.id as string,
            )
          )
            throw new RowError('notUuid', raw);

          break;
        case 'int':
          v[col.key] = raw ? Math.round(toNumber(raw)) : null;
          break;
        case 'long':
        case 'text':
          v[col.key] = raw || null;
          break;
        case 'money':
          v[col.key] = raw ? toNumber(raw).toFixed(2) : null;
          break;
        case 'niche':
          out.nicheName = raw;
          break;
        case 'origin': {
          if (!raw) break; // empty: the batch's origin applies (or the one the lead already has)

          const o = ORIGIN_BY_TEXT.get(normalizeName(raw));

          if (!o) throw new RowError('unknownOrigin', raw);

          v[col.key] = o;
          break;
        }
        case 'place':
          out.place = raw;
          break;
        case 'rating': {
          // thousands are out of range in any format
          if (typed && hasEnglishThousands(raw)) throw new RowError('ratingOutOfRange', raw);

          const n = raw ? toNumber(raw) : null;

          if (n !== null && (n < 0 || n > 5)) throw new RowError('ratingOutOfRange', raw);

          v[col.key] = n === null ? null : n.toFixed(1);
          break;
        }
        case 'score':
          out.sheetScore = raw ? parseNumber(raw) : null;
          break;
        case 'site': {
          const s = SITE_BY_LABEL.get(normalizeName(raw));

          if (!s) throw new RowError('unknownWebsiteStatus', raw);

          v[col.key] = s;
          break;
        }
        case 'status': {
          const s = STATUS_BY_LABEL.get(normalizeName(raw));

          if (s) v[col.key] = s;
          else {
            // SPEC 4.2: an unknown value becomes "new" and the original goes into the notes
            v[col.key] = 'new' satisfies ContactStatus;

            if (raw) out.values.__originalStatus = raw;
          }

          break;
        }
        case 'ticket': {
          out.ticket = TICKET_BY_TEXT.get(normalizeName(raw)) ?? null;
          break;
        }
      }
    } catch (e) {
      const issue = issueOf(e);

      out.errors.push(`${col.label}: ${(e as Error).message}`);

      if (issue) out.issues.push({ ...issue, field: col.key });
    }
  }
  const original = out.values.__originalStatus as string | undefined;
  delete out.values.__originalStatus;

  if (original) {
    const note = `[status original: ${original}]`;

    out.values.notes = [note, out.values.notes].filter(Boolean).join(' ');
  }

  return out;
}

type LeadLike = { score: number } & Record<string, unknown>;

/**
 * Aaaa-mm-dd → dd/mm/aaaa.
 */
export const formatDate = (iso: string): string =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * Date (instant) → "yyyy-mm-dd" in the São Paulo time zone.
 */
export const spDate = (d: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);

/**
 * Lead → spreadsheet row (canonical headers), in the format parseLeadRow reads
 * back.
 */
export function leadToRow(
  lead: LeadLike,
  niche: { name: string; ticket: 'high' | 'low' | 'medium' | null } | null,
  place: string,
): Record<string, string> {
  const row: Record<string, string> = {};
  for (const col of COLUMNS) {
    const x = lead[col.key];
    let s: string;

    switch (col.kind) {
      case 'bool':
        s = x ? 'Sim' : '';
        break;
      case 'boolNull':
        s = x === null || x === undefined ? '' : x ? 'Sim' : 'Não';
        break;
      case 'date':
        s = typeof x === 'string' && x ? formatDate(x) : '';
        break;
      case 'datetime':
        s = x instanceof Date ? formatDate(spDate(x)) : '';
        break;
      case 'money':
      case 'rating':
        s = x === null || x === undefined ? '' : String(x).replace('.', ',');
        break;
      case 'niche':
        s = niche?.name ?? '';
        break;
      case 'origin':
        s = originLabel[(x as LeadOrigin | undefined) ?? 'unknown'] ?? originLabel.unknown;
        break;
      case 'place':
        s = place;
        break;
      case 'score':
        s = String(lead.score);
        break;
      case 'site':
        s = x === 'unknown' || x === null || x === undefined ? '' : siteLabel[x as WebsiteStatus];
        break;
      case 'status':
        s = statusLabel[x as ContactStatus];
        break;
      case 'ticket':
        s = niche?.ticket ? ticketLabel[niche.ticket] : '';
        break;
      default:
        s = x === null || x === undefined ? '' : String(x);
    }

    row[col.label] = s;
  }

  return row;
}
