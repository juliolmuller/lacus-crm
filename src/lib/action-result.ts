import { type z } from 'zod';

import { type Messages } from '@/lib/i18n/messages';
import { getMessages } from '@/lib/i18n/server';
import { firstIssueMessage, type IssueOverrides } from '@/lib/i18n/zod';
import { issueOf, rowIssueText } from '@/lib/leads/row-error';
import { DomainError } from '@/lib/services/domain-error';

export interface Failure {
  error: string;
  ok: false;
}

/**
 * Standard return of the Server Actions: rule errors become a message in the
 * user's language; the rest goes to the log.
 */
export type Result<T = object> = ({ ok: true } & T) | Failure;

/**
 * Field messages of an action, taken from the validation catalog.
 */
export type Overrides = (v: Messages['validation']) => IssueOverrides;

/**
 * First validation issue of an action's input as a message.
 */
export async function invalid(error: z.ZodError, overrides?: Overrides): Promise<Failure> {
  const m = await getMessages();

  return { ok: false, error: firstIssueMessage(error, m, overrides?.(m.validation)) };
}

export async function fail(e: unknown): Promise<Failure> {
  const m = await getMessages();

  if (e instanceof DomainError) return { ok: false, error: m.errors[e.key] };

  // a date or number typed in a form that the CSV converters refuse
  const issue = issueOf(e);

  if (issue) return { ok: false, error: rowIssueText(m, issue) };

  console.error(e);

  return { ok: false, error: m.errors.generic };
}
