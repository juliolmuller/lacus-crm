import { ZodError } from 'zod';

import { DealError } from '@/lib/services/deals';
import { LeadError } from '@/lib/services/leads';
import { ReminderError } from '@/lib/services/reminders';
import { UpsertError } from '@/lib/services/upsert-leads';
import { SettingError } from '@/lib/validation/settings';

export type ApiErrorCode =
  | 'conflict'
  | 'forbidden'
  | 'internal_error'
  | 'not_found'
  | 'rate_limited'
  | 'unauthorized'
  | 'validation_error';

const STATUS: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  validation_error: 422,
  conflict: 409,
  rate_limited: 429,
  internal_error: 500,
};

/**
 * Application error with the public format `{error: {code, message, details?}}`
 * (SPEC 9.3).
 */
export class ApiError extends Error {
  public constructor(
    public code: ApiErrorCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
  public get status(): number {
    return STATUS[this.code];
  }
  public body(): { error: { code: ApiErrorCode; details: unknown; message: string } } {
    return { error: { code: this.code, message: this.message, details: this.details } };
  }
}

export interface IssueDetail {
  code: string;
  message: string;
  path: string;
}

/**
 * Zod issues in the compact public shape: `path` with dots (root = '').
 */
export const zodDetails = (issues: ReadonlyArray<ZodError['issues'][number]>): IssueDetail[] =>
  issues.map((i) => ({ path: i.path.map(String).join('.'), code: i.code, message: i.message }));

/**
 * Service and Zod errors → ApiError; anything else becomes a 500 without
 * leaking details.
 */
export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;

  if (e instanceof SettingError) {
    console.error('setting error', e.key, e.issues);

    return new ApiError(
      'internal_error',
      `${e.message}. Check that the migrations have been applied.`,
    );
  }

  if (e instanceof ZodError)
    return new ApiError('validation_error', 'Invalid input', zodDetails(e.issues));

  if (e instanceof LeadError)
    return new ApiError(
      e.code === 'NOT_FOUND'
        ? 'not_found'
        : e.code === 'NAME_MISMATCH'
          ? 'validation_error'
          : 'conflict',
      e.message,
    );

  if (e instanceof DealError || e instanceof ReminderError)
    return new ApiError(
      e.code === 'NOT_FOUND' || e.code === 'STAGE_NOT_FOUND'
        ? 'not_found'
        : e.code === 'USE_CLOSE' || e.code === 'INVALID_DATE'
          ? 'validation_error'
          : 'conflict',
      e.message,
    );

  if (e instanceof UpsertError)
    return new ApiError(e.code === 'STAGE_NOT_FOUND' ? 'conflict' : 'validation_error', e.message);

  console.error('api error', e);

  return new ApiError('internal_error', 'Internal error');
}
