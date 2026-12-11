import { Skeleton } from '@/components/ui/skeleton';

export default function Loading(): React.JSX.Element {
  return (
    <section className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando a negociação">
      <Skeleton className="h-6 w-24" />
      <Skeleton className="h-10 w-2/3" />
      <div className="flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_20rem] md:gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Skeleton className="h-64 w-full max-w-3xl" />
        <Skeleton className="hidden h-96 w-full md:block" />
      </div>
    </section>
  );
}
