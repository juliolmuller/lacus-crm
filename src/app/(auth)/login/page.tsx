import { type Metadata } from 'next';
import { redirect } from 'next/navigation';

import { Copyright } from '@/components/brand/copyright';
import { Logo } from '@/components/brand/logo';
import { getSession } from '@/lib/auth/dal';
import { getEnv } from '@/lib/env';
import { getMessages } from '@/lib/i18n/server';

import { LoginButton } from './login-button';

export async function generateMetadata(): Promise<Metadata> {
  const m = await getMessages();

  return { title: m.auth.title };
}

type SearchParams = Promise<{ error?: string; error_description?: string }>;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.JSX.Element> {
  const { error, error_description } = await searchParams;

  // With `error` present the session may exist but not belong to the owner; in that case it does not redirect.
  if (!error && (await getSession())) redirect('/');

  const t = (await getMessages()).auth;
  const dev = process.env.NODE_ENV !== 'production';
  const configured = !!getEnv().VERCEL_CLIENT_ID;
  // In production only "Acesso negado"; in dev shows the description (includes the received sub).
  const message = error ? (dev && error_description ? error_description : t.denied) : null;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 p-4 pt-[max(1rem,var(--safe-top))]">
      <div className="flex w-full max-w-sm flex-col items-center gap-6 rounded-xl border border-border bg-surface-1 p-8 shadow-e2">
        <Logo variant="lockup" size={40} />
        <h1 className="text-section">{t.title}</h1>
        {message && (
          <p
            role="alert"
            className="w-full rounded-md border border-danger/40 bg-danger/10 p-3 text-body text-danger-text"
          >
            {message}
          </p>
        )}
        {dev && !configured && (
          <p className="w-full rounded-md border border-warning/40 bg-warning/10 p-3 text-label text-warning-text">
            {t.devNotice}
          </p>
        )}
        <LoginButton disabled={!configured} />
      </div>
      <Copyright />
    </main>
  );
}
