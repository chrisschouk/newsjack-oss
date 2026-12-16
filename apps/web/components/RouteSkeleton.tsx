/**
 * A loading skeleton in the shape of the screen that is coming.
 *
 * A spinner says "wait"; a skeleton says "this is what you are waiting for",
 * and it holds the layout still so nothing jumps when the data lands. Nine
 * screens had neither, and a slow database read showed an empty shell that
 * looked like an account with nothing in it.
 */

export function RouteSkeleton({
  cards = 3,
  titleWidth = 'w-48',
}: {
  /** How many card placeholders to draw. Roughly what the screen renders. */
  cards?: number
  titleWidth?: string
}) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading</span>
      <div className="mb-8">
        <div className={`h-8 ${titleWidth} bg-white/10 rounded animate-pulse`} />
        <div className="h-5 w-64 bg-white/5 rounded animate-pulse mt-2" />
      </div>
      <div className="space-y-4">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <div className="h-5 w-40 bg-white/10 rounded animate-pulse mb-4" />
            <div className="h-4 w-full bg-white/5 rounded animate-pulse mb-2" />
            <div className="h-4 w-2/3 bg-white/5 rounded animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  )
}
