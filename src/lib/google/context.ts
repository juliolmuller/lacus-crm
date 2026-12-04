import 'server-only';
import { after } from 'next/server';

import { getDb } from '@/lib/db';
import { getEnv } from '@/lib/env';
import { type SyncContext, syncReminders } from '@/lib/services/calendar-sync';

import { realDeps } from './oauth';

export const syncContext = (): SyncContext => ({
  deps: realDeps(),
  keys: { v1: getEnv().TOKEN_ENCRYPTION_KEY },
  appUrl: getEnv().NEXT_PUBLIC_APP_URL,
});

/**
 * Outbox: after the response, tries to sync whatever stayed `pending` (SPEC
 * 10). Only inside a request.
 */
export const syncAfterResponse = (): void =>
  after(async () => {
    try {
      await syncReminders(getDb(), syncContext(), { mode: 'after' });
    } catch (e) {
      console.error('sync do Calendar falhou', e);
    }
  });

/**
 * Writes through MCP and REST: the UI syncs at the end of the response
 * (`syncAfterResponse`); without this the reminder would stay `pending` until
 * the next hourly job. A failure here never takes the tool down.
 */
export function syncAfterWrite(scopes: readonly string[]): void {
  if (!scopes.includes('write')) return;

  try {
    syncAfterResponse();
  } catch (e) {
    console.error('sync do Calendar não agendado', e);
  }
}
