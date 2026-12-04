import { type ApiError } from '@/lib/api/errors';

/**
 * Tool error result: `code: message` and, only on `validation_error`, the
 * issues (with `path`) as JSON and in `structuredContent`.
 */
export function toolError(err: ApiError): {
  content: Array<{ text: string; type: 'text' }>;
  isError: true;
  structuredContent: { error: { code: string; details?: unknown; message: string } };
} {
  const details = err.code === 'validation_error' ? err.details : undefined;
  const head = `${err.code}: ${err.message}`;
  const text = details === undefined ? head : `${head}\n${JSON.stringify(details)}`;

  return {
    isError: true,
    content: [{ type: 'text', text }],
    structuredContent: {
      error: {
        code: err.code,
        message: err.message,
        ...(details === undefined ? {} : { details }),
      },
    },
  };
}
