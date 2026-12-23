import { Construction } from 'lucide-react';

import { getMessages } from '@/lib/i18n/server';

/**
 * Provisional page for the routes that the next phases fill in.
 */
export async function Placeholder({
  title,
  phase,
}: {
  phase: number;
  title: string;
}): Promise<React.JSX.Element> {
  const m = await getMessages();

  return (
    <section className="flex max-w-xl flex-col items-start gap-3">
      <h1 className="text-page">{title}</h1>
      <div className="flex w-full flex-col items-center gap-2 rounded-lg border border-border bg-surface-1 p-8 text-center shadow-e1">
        <Construction className="size-10 text-text-subtle" aria-hidden />
        <p className="text-lead">{m.common.underConstruction}</p>
        <p className="text-body text-text-muted">{m.common.comesInPhase(phase)}</p>
      </div>
    </section>
  );
}
