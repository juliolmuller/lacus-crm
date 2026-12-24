import { type ErrorKey, errors } from '@/lib/i18n/messages/errors';

/**
 * Rule error of a service. `code` is the stable API code; `key` picks the text
 * the interface shows in the user's language; `message` is always the pt-BR
 * text, which REST and MCP forward.
 */
export class DomainError<Code extends string = string> extends Error {
  public constructor(
    public code: Code,
    public key: ErrorKey,
  ) {
    super(errors['pt-BR'][key]);
  }
}
