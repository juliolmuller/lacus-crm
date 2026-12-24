'use client';

import { useMessages } from '@/components/i18n/i18n-provider';
import { Skeleton } from '@/components/ui/skeleton';

export default function Loading(): React.JSX.Element {
  const m = useMessages();

  return (
    <section className="flex flex-col gap-4" aria-busy="true" aria-label={m.funnel.loadingDeal}>
      <Skeleton className="h-6 w-24" />
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-64 w-full max-w-3xl" />
      {/* Mirrors the fixed timeline box of deal-detail.tsx (same offsets and width); the marker
          makes `main` reserve that width, so nothing shifts when the page arrives. */}
      <div
        data-side-panel
        className="hidden md:fixed md:top-[4.5rem] md:right-4 md:bottom-[calc(5rem+var(--safe-bottom))] md:block md:w-80 lg:top-8 lg:right-8 lg:bottom-8 xl:w-[26rem]"
      >
        <Skeleton className="h-full w-full" />
      </div>
    </section>
  );
}
