import { ImageResponse } from 'next/og'

export const alt = 'NewsJack: music industry news, scored daily'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function HomeOGImage() {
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

      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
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
          Daily briefings · scored 0-100
        </div>
        <div
          style={{
            fontSize: '76px',
            fontWeight: 800,
            letterSpacing: '-2.5px',
            lineHeight: 1.05,
            maxWidth: '950px',
          }}
        >
          Music industry news, scored and ready to post
        </div>
        <div
          style={{
            fontSize: '24px',
            color: 'rgba(255,255,255,0.6)',
            maxWidth: '750px',
            lineHeight: 1.45,
          }}
        >
          Music stories scored daily across relevance, urgency, and viral potential, with X and
          LinkedIn angles for each.
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '32px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '24px',
            color: 'rgba(255,255,255,0.5)',
          }}
        >
          <span style={{ fontSize: '20px' }}>newsjack.cc</span>
          <span style={{ fontSize: '20px' }}>·</span>
          <span style={{ fontSize: '18px' }}>Free tier · No credit card</span>
        </div>
        <div
          style={{
            fontSize: '14px',
            color: 'rgba(255,255,255,0.35)',
            textAlign: 'right',
            lineHeight: 1.5,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
          }}
        >
          Part of the Total Audio family totalaud.io · spotcheck.cc · TAP
        </div>
      </div>
    </div>,
    { ...size }
  )
}
