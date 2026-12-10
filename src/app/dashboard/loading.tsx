import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div className="grid gap-6" aria-busy="true" aria-label="Caricamento">
      <div className="grid gap-2"><Skeleton className="h-7 w-56" /><Skeleton className="h-4 w-96 max-w-full" /></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[104px] rounded-xl" />)}</div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="overflow-hidden rounded-xl border border-border bg-surface"><Skeleton className="aspect-[16/10] rounded-none" /><div className="grid gap-2 p-3.5"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/3" /></div></div>
      ))}</div>
    </div>
  );
}
