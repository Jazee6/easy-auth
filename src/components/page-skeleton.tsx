import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder for a page whose data is still loading. */
export function PageSkeleton() {
  return (
    <div className="flex w-full max-w-7xl flex-col gap-6" role="status" aria-label="Loading">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72 max-w-full" />
      </div>
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  );
}
