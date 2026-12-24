import { type RowIssueCode, rowIssues } from '@/lib/i18n/messages/row-issues';
import { textOf } from '@/lib/i18n/text-of';

/**
 * One problem of a spreadsheet row or lead form, by stable code: the interface
 * translates it (`rowIssueText`), the import report also keeps the pt-BR text.
 */
export interface RowIssue {
  code: RowIssueCode;
  /**
   * `COLUMNS` key of the field, when the problem is in one field.
   */
  field?: string;
  /**
   * Spreadsheet line (1 = header), for the importers without per-row outcomes.
   */
  line?: number;
  params: string[];
}

type Texts = Record<RowIssueCode, (a: string, b: string) => string>;

const render = (texts: Texts, { code, params: [a = '', b = ''] }: RowIssue): string =>
  texts[code](a, b);

export class RowError extends Error {
  public issue: RowIssue;

  public constructor(code: RowIssueCode, ...params: string[]) {
    const issue = { code, params };

    super(render(rowIssues['pt-BR'], issue));
    this.issue = issue;
  }
}

/**
 * The issue of a known error; `undefined` for an unexpected one, which only has
 * its raw message.
 */
export const issueOf = (e: unknown): RowIssue | undefined =>
  e instanceof RowError ? e.issue : undefined;

/**
 * Lead columns that store the id of a spreadsheet field.
 */
const FIELD_OF_ID: Record<string, string> = { nicheId: 'niche', regionId: 'place' };

interface FieldNames {
  labels: { leadField: Record<string, string> };
}

/**
 * Name of a spreadsheet field (`COLUMNS` key or lead column) in the language of
 * the catalog.
 */
export const leadFieldName = (m: FieldNames, key: string): string =>
  textOf(m.labels.leadField, FIELD_OF_ID[key] ?? key) ?? key;

/**
 * Text of an issue in the language of the catalog: "Field: problem".
 */
export function rowIssueText(m: { rowIssues: Texts } & FieldNames, issue: RowIssue): string {
  const text = render(m.rowIssues, issue);

  return issue.field ? `${leadFieldName(m, issue.field)}: ${text}` : text;
}
