export default function ContentLoading() {
  return (
    <div>
      <div className="mb-8">
        <div className="h-8 w-40 bg-white/10 rounded animate-pulse" />
        <div className="h-5 w-56 bg-white/5 rounded animate-pulse mt-2" />
      </div>
      <div className="space-y-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="bg-white/5 border border-white/10 rounded-2xl p-4 sm:p-6"
          >
            <div className="flex items-start gap-4">
              <div className="shrink-0 w-10 h-10 bg-white/10 rounded-lg animate-pulse" />
              <div className="flex-1 space-y-3">
                <div className="flex gap-2">
                  <div className="h-5 w-16 bg-white/10 rounded animate-pulse" />
                </div>
                <div className="h-4 w-full bg-white/5 rounded animate-pulse" />
                <div className="h-4 w-full bg-white/5 rounded animate-pulse" />
                <div className="h-4 w-1/2 bg-white/5 rounded animate-pulse" />
                <div className="flex gap-4 mt-2">
                  <div className="h-4 w-32 bg-white/5 rounded animate-pulse" />
                  <div className="h-4 w-20 bg-white/5 rounded animate-pulse" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
