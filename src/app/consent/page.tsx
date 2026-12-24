import { type Metadata } from 'next';
import { headers } from 'next/headers';

import { Logo } from '@/components/brand/logo';
import { getAuth } from '@/lib/auth/auth';
import { requireOwner } from '@/lib/auth/dal';
import { getMessages } from '@/lib/i18n/server';
import { textOf } from '@/lib/i18n/text-of';

import { ConsentForm } from './consent-form';

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();

  return { title: m.consent.title };
}

type SearchParams = Promise<{ client_id?: string; scope?: string }>;

/**
 * MCP OAuth consent screen (PLAN D1): only the owner (requireOwner) gets this
 * far.
 */
export default async function ConsentPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.JSX.Element> {
  await requireOwner();

  const { client_id, scope } = await searchParams;
  const t = (await getMessages()).consent;
  const client = client_id
    ? await getAuth()
        .api.getOAuthClientPublic({ query: { client_id }, headers: await headers() })
        .catch(() => null)
    : null;
  const scopes = (scope ?? '').split(' ').filter(Boolean);

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="flex w-full max-w-md flex-col gap-5 rounded-xl border border-border bg-surface-1 p-8 shadow-e2">
        <Logo variant="lockup" size={36} />
        <h1 className="text-section">{t.title}</h1>
        <p className="text-body text-text-muted">
          {t.request(
            <strong className="text-text">{client?.client_name ?? client_id ?? t.anApp}</strong>,
          )}
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-body">
          {scopes.map((s) => (
            <li key={s}>{textOf(t.scopes, s) ?? s}</li>
          ))}
        </ul>
        <ConsentForm scope={scope ?? ''} />
      </div>
    </main>
  );
}
