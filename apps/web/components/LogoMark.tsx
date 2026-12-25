/**
 * The NewsJack bolt: colour plate, cream edge, ink outline, paper face, drawn
 * to match Total Audio Promo's sticker logo. Sized by the caller. Below about
 * 20px use /favicon.svg, which drops the plate and carries the red inside.
 */
const BOLT = 'M25.41 -81.16L-47.39 10.35L-5.12 11.83L-25.41 81.16L47.39 -10.35L5.12 -11.83Z'

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="-110.66 -110.66 233.33 233.33" aria-hidden="true" className={className}>
      <path
        d={BOLT}
        transform="translate(12 12)"
        fill="#ff5a47"
        stroke="#ff5a47"
        strokeWidth="55"
        strokeLinejoin="round"
      />
      <path d={BOLT} fill="#f4ead4" stroke="#f4ead4" strokeWidth="55" strokeLinejoin="round" />
      <path d={BOLT} fill="#1c1917" stroke="#1c1917" strokeWidth="48" strokeLinejoin="round" />
      <path d={BOLT} fill="#f8f6f1" stroke="#f8f6f1" strokeWidth="18" strokeLinejoin="round" />
    </svg>
  )
}
