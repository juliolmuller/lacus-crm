'use client';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Skeleton } from '@/components/ui/skeleton';

export default function Loading(): React.JSX.Element {
  const m = useMessages();

  return (
    <section
      className="flex max-w-3xl flex-col gap-4"
      aria-busy="true"
      aria-label={m.leads.loadingOne}
    >
      <Skeleton className="h-6 w-24" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-64 w-full" />
    </section>
  );
}
