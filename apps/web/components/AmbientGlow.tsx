/**
 * The two faint brand-tinted blobs behind a marketing page.
 *
 * They sit deliberately past the page edge (-left-48, -right-40) so the blur
 * fades off-screen rather than stopping in a hard circle. Left as bare
 * `absolute` children of the page they widened the document by about 160px on
 * a phone and the whole page scrolled sideways, so they are wrapped in a
 * clipping box instead.
 *
 * The clip lives here rather than as `overflow-x` on `html`: setting it on the
 * root stopped IntersectionObserver firing, which left every `AnimatedSection`
 * on the page stuck at opacity 0. `overflow-hidden` is safe on this wrapper
 * because nothing sticky or scrollable lives inside it.
 */
export function AmbientGlow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="glow-blob w-96 h-96 -top-48 -left-48" />
      <div className="glow-blob w-80 h-80 top-1/3 -right-40" style={{ animationDelay: '-8s' }} />
    </div>
  )
}
