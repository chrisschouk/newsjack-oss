export default function BillingLoading() {
  return (
    <div>
      <div className="mb-8">
        <div className="h-8 w-40 bg-white/10 rounded animate-pulse" />
        <div className="h-5 w-48 bg-white/5 rounded animate-pulse mt-2" />
      </div>

      <div className="bg-white/5 border border-white/10 rounded-2xl p-6 mb-8">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/10 rounded-lg animate-pulse" />
          <div className="space-y-2">
            <div className="h-4 w-20 bg-white/10 rounded animate-pulse" />
            <div className="h-5 w-16 bg-white/10 rounded animate-pulse" />
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="bg-white/5 border-2 border-white/10 rounded-xl p-6"
          >
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 bg-white/10 rounded animate-pulse" />
                <div className="h-6 w-16 bg-white/10 rounded animate-pulse" />
              </div>
              <div className="h-8 w-16 bg-white/10 rounded animate-pulse" />
              <div className="h-4 w-full bg-white/5 rounded animate-pulse" />
              <div className="space-y-2">
                {[1, 2, 3, 4].map((j) => (
                  <div key={j} className="h-4 w-3/4 bg-white/5 rounded animate-pulse" />
                ))}
              </div>
              <div className="h-11 w-full bg-white/10 rounded-lg animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
