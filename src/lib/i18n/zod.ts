import { type z } from 'zod';

import { type Messages } from './messages';
import { type ErrorKey } from './messages/errors';

/**
 * Field messages of one action: `path` ("steps.*.title", array indexes become
 * `*`) or, when one field has several, `path:code` ("message.body:too_big").
 */
export type IssueOverrides = Record<string, string>;

/**
 * Text of the first validation issue in the language of the catalog. Zod's own
 * messages and the pt-BR ones in the shared schemas (kept for the APIs) are
 * never shown.
 */
export function firstIssueMessage(
  error: z.ZodError,
  m: Messages,
  overrides: IssueOverrides = {},
): string {
  const issue = error.issues[0];

  if (!issue) return m.validation.invalid;

  const path = issue.path.map((p) => (typeof p === 'number' ? '*' : String(p))).join('.');
  const own = overrides[`${path}:${issue.code}`] ?? overrides[path];

  if (own) return own;

  if (issue.code === 'custom') {
    const key = issue.params?.key as ErrorKey | undefined;

    return (key && m.errors[key]) ?? m.validation.invalid;
  }

  if (issue.code === 'too_small') return m.validation.tooSmall;

  if (issue.code === 'too_big') return m.validation.tooBig;

  return m.validation.invalid;
}
