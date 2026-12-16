import { ImageResponse } from 'next/og'

export const alt = 'The Music PR Newsjacking Playbook: free download'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function PlaybookOGImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: '#0F172A',
        backgroundImage:
          'radial-gradient(ellipse 60% 40% at 100% 100%, rgba(244,63,94,0.18) 0%, transparent 60%)',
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
          Free download · 18,000 words
        </div>
        <div
          style={{
            fontSize: '88px',
            fontWeight: 800,
            letterSpacing: '-3px',
            lineHeight: 0.98,
            maxWidth: '1000px',
          }}
        >
          The Music PR Newsjacking Playbook
        </div>
        <div
          style={{
            fontSize: '24px',
            color: 'rgba(255,255,255,0.7)',
            maxWidth: '850px',
            lineHeight: 1.45,
          }}
        >
          The framework, eight case studies, five templates, and the 12 RSS sources we monitor. No
          signup wall.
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
        <span style={{ fontSize: '20px' }}>newsjack.cc/free-playbook</span>
        <span style={{ fontSize: '20px' }}>·</span>
        <span style={{ fontSize: '18px' }}>PDF + Markdown</span>
      </div>
    </div>,
    { ...size }
  )
}
