import { type RowIssueCode, rowIssues } from '@/lib/i18n/messages/row-issues';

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
 * Text of an issue in the language of the catalog: "Field: problem".
 */
export function rowIssueText(
  m: { labels: { leadField: Record<string, string> }; rowIssues: Texts },
  issue: RowIssue,
): string {
  const text = render(m.rowIssues, issue);

  return issue.field ? `${m.labels.leadField[issue.field] ?? issue.field}: ${text}` : text;
}
