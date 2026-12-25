export function RestaurantGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-2xl border border-[#E8E0D5] bg-white p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="h-5 w-2/3 rounded-md bg-[#F4EFE7]" />
            <div className="h-5 w-14 rounded-full bg-[#F4EFE7]" />
          </div>
          <div className="mt-2.5 h-3.5 w-1/2 rounded-md bg-[#F4EFE7]" />
          <div className="mt-4 h-10 w-full rounded-md bg-[#FAF7F2]" />
          <div className="mt-5 flex items-center justify-between border-t border-[#E8E0D5]/70 pt-3.5">
            <div className="h-4 w-20 rounded-full bg-[#F4EFE7]" />
            <div className="h-4 w-16 rounded-full bg-[#F4EFE7]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MenuListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-2xl border border-[#E8E0D5] bg-white p-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-24 rounded bg-[#F4EFE7]" />
              <div className="h-5 w-2/3 rounded bg-[#F4EFE7]" />
              <div className="h-3.5 w-1/2 rounded bg-[#FAF7F2]" />
            </div>
            <div className="h-9 w-20 rounded-xl bg-[#F4EFE7]" />
          </div>
        </div>
      ))}
    </div>
  );
}
