/**
 * The NewsJack bolt for Open Graph cards. Satori draws an <img> reliably and
 * needs its size spelled out, so this is LogoMark's artwork as a data URI.
 */
const BOLT = 'M25.41 -81.16L-47.39 10.35L-5.12 11.83L-25.41 81.16L47.39 -10.35L5.12 -11.83Z'

const layer = (colour: string, width: number, transform = '') =>
  `<path d="${BOLT}" transform="${transform}" fill="${colour}" stroke="${colour}" stroke-width="${width}" stroke-linejoin="round"/>`

const SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="233" height="233" viewBox="-110.66 -110.66 233.33 233.33">',
  layer('#ff5a47', 55, 'translate(12 12)'),
  layer('#f4ead4', 55),
  layer('#1c1917', 48),
  layer('#f8f6f1', 18),
  '</svg>',
].join('')

export function OgMark() {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`data:image/svg+xml;base64,${Buffer.from(SVG).toString('base64')}`}
      width={56}
      height={56}
      alt=""
    />
  )
}
