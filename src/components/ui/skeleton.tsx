import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("bg-muted motion-safe:animate-pulse", className)} />;
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading page" className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-7 w-36" />
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1.68fr)_minmax(0,1fr)]">
        <Skeleton className="h-56 w-full" />
        <div className="space-y-3">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </div>
    </div>
  );
}
