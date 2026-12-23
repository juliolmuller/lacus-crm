'use client';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';

export default function Loading(): React.JSX.Element {
  const m = useMessages();

  return (
    <section className="flex flex-col gap-4" aria-busy="true" aria-label={m.automation.loading}>
      <h1 className="text-page">{m.automation.title}</h1>
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <TableSkeleton rows={8} />
        <Skeleton className="h-64" />
      </div>
    </section>
  );
}
