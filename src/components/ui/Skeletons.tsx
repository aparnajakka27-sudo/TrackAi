export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="trace-card overflow-hidden">
          <div className="trace-skeleton h-44 w-full rounded-none" />
          <div className="p-5 space-y-3">
            <div className="flex justify-between">
              <div className="trace-skeleton h-5 w-16" />
              <div className="trace-skeleton h-5 w-20" />
            </div>
            <div className="trace-skeleton h-5 w-3/4" />
            <div className="trace-skeleton h-4 w-full" />
            <div className="trace-skeleton h-9 w-full mt-2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="space-y-2">
          <div className="trace-skeleton h-7 w-56" />
          <div className="trace-skeleton h-4 w-72" />
        </div>
        <div className="trace-skeleton h-10 w-36" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="trace-card p-5 space-y-3">
            <div className="trace-skeleton h-4 w-24" />
            <div className="trace-skeleton h-8 w-12" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="trace-card p-6 space-y-3">
            <div className="trace-skeleton h-5 w-32" />
            <div className="trace-skeleton h-16 w-full" />
            <div className="trace-skeleton h-16 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="trace-card p-5 flex items-center justify-between gap-4">
          <div className="space-y-2 flex-1">
            <div className="trace-skeleton h-5 w-1/2" />
            <div className="trace-skeleton h-4 w-1/3" />
          </div>
          <div className="trace-skeleton h-8 w-24" />
        </div>
      ))}
    </div>
  );
}
