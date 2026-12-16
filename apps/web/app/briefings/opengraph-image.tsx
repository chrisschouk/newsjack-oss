import { ImageResponse } from 'next/og'

export const alt = 'NewsJack daily briefings: music industry news, scored'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function BriefingsOGImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#0F172A',
        backgroundImage:
          'radial-gradient(ellipse 80% 50% at 50% -10%, rgba(244,63,94,0.18) 0%, transparent 55%)',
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
        <span style={{ fontSize: '28px', fontWeight: 800, letterSpacing: '-0.5px' }}>
          NewsJack briefings
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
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
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          }}
        >
          Daily · scored 0-100 · X + LinkedIn angles
        </div>
        <div
          style={{
            fontSize: '76px',
            fontWeight: 800,
            letterSpacing: '-2.5px',
            lineHeight: 1.05,
            maxWidth: '1000px',
          }}
        >
          The 5 stories worth posting about today
        </div>
        <div
          style={{
            fontSize: '22px',
            color: 'rgba(255,255,255,0.6)',
            maxWidth: '800px',
            lineHeight: 1.45,
          }}
        >
          Music PRs and content creators racing the conversation. Each briefing scores stories on
          relevance, urgency, and viral potential, with the angle and posting window before the
          story stops being newsjack-able.
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '24px',
          color: 'rgba(255,255,255,0.55)',
        }}
      >
        <span style={{ fontSize: '20px' }}>newsjack.cc/briefings</span>
        <span style={{ fontSize: '20px' }}>·</span>
        <span style={{ fontSize: '18px' }}>Free, archived by date</span>
      </div>
    </div>,
    { ...size }
  )
}
