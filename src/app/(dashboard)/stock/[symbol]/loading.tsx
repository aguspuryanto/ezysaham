import { Skeleton } from "@/components/ui/misc";

/** Skeleton mengikuti urutan section halaman detail saham agar tidak terjadi lompatan layout. */
export default function StockDetailLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Memuat detail saham">
      <Skeleton className="h-5 w-40" />
      <div className="space-y-3">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
        <Skeleton className="h-10 w-56" />
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-[520px] rounded-xl lg:col-span-2" />
        <Skeleton className="h-[520px] rounded-xl" />
      </div>
      <Skeleton className="h-96 w-full rounded-xl" />
    </div>
  );
}
