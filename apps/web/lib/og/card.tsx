import { ImageResponse } from 'next/og'

/**
 * The one Open Graph card every page shares.
 *
 * Why this exists. Next.js merges metadata by top-level key, so a page that
 * declares its own `openGraph` block replaces the parent's whole block,
 * images included. Every page that set an Open Graph title therefore shipped
 * with no Open Graph image at all: pricing, roast, both programmatic-SEO
 * families and all ninety indexable briefings, the most-read pages NewsJack
 * has. A same-segment `opengraph-image.tsx` wins over the page's block, so
 * each of those segments now has one, and they all draw here rather than
 * carrying a fourth copy of the layout.
 *
 * Satori rules the three existing generators already follow: every element
 * with more than one child says `display: flex`, and fonts are the default
 * sans-serif because nothing is loaded.
 */
export const OG_SIZE = { width: 1200, height: 630 }
export const OG_CONTENT_TYPE = 'image/png'

export type OgCardProps = {
  /** Short label above the title, e.g. the section or the date. */
  eyebrow: string
  title: string
  subtitle?: string
  /** Where the card points, shown bottom-left, e.g. "newsjack.cc/pricing". */
  footer: string
  /** Bottom-right note, e.g. "Free tier · No credit card". */
  note?: string
}

/** Long titles get a smaller face rather than a clipped card. */
function titleSize(title: string): number {
  if (title.length > 90) return 46
  if (title.length > 55) return 52
  return 68
}

export function ogCard({ eyebrow, title, subtitle, footer, note }: OgCardProps): ImageResponse {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#0F172A',
        backgroundImage:
          'radial-gradient(ellipse 60% 40% at 100% 100%, rgba(244,63,94,0.18) 0%, transparent 60%), radial-gradient(ellipse 80% 50% at 0% 0%, rgba(239,68,68,0.14) 0%, transparent 60%)',
        color: '#fff',
        fontFamily: 'sans-serif',
        padding: '72px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        <div
          style={{
            width: '44px',
            height: '44px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #ef4444, #f43f5e)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '28px',
            fontWeight: 800,
          }}
        >
          ⚡
        </div>
        <span style={{ fontSize: '28px', fontWeight: 800, letterSpacing: '-0.5px' }}>NewsJack</span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
        <div
          style={{
            display: 'flex',
            padding: '8px 16px',
            borderRadius: '999px',
            background: 'rgba(244,63,94,0.15)',
            border: '1px solid rgba(244,63,94,0.4)',
            color: '#fda4af',
            fontSize: '18px',
            fontWeight: 600,
            alignSelf: 'flex-start',
            letterSpacing: '0.05em',
            textTransform: 'uppercase',
          }}
        >
          {eyebrow}
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: `${titleSize(title)}px`,
            fontWeight: 800,
            letterSpacing: '-2px',
            lineHeight: 1.08,
            maxWidth: '1000px',
          }}
        >
          {title}
        </div>
        {subtitle ? (
          <div
            style={{
              display: 'flex',
              fontSize: '24px',
              color: 'rgba(255,255,255,0.65)',
              maxWidth: '920px',
              lineHeight: 1.45,
            }}
          >
            {subtitle}
          </div>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '32px',
          color: 'rgba(255,255,255,0.55)',
        }}
      >
        <span style={{ fontSize: '20px' }}>{footer}</span>
        {note ? <span style={{ fontSize: '18px' }}>{note}</span> : null}
      </div>
    </div>,
    { ...OG_SIZE }
  )
}

/** Cut a description to one card-sized sentence. */
export function cardSubtitle(text: string, max = 150): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 80)).trimEnd()}…`
}
