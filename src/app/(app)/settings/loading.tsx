'use client';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Skeleton } from '@/components/ui/skeleton';

export default function Loading(): React.JSX.Element {
  const m = useMessages();

  return (
    <section
      className="flex max-w-4xl flex-col gap-6"
      aria-busy="true"
      aria-label={m.settings.loading}
    >
      <h1 className="text-page">{m.settings.title}</h1>
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-40 w-full" />
      ))}
    </section>
  );
}
