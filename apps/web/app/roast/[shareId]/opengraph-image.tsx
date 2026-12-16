import { ImageResponse } from 'next/og'
import { getSharedRoast } from '@/lib/roast-share'

export const runtime = 'nodejs'
export const alt = 'Roast My Post scorecard'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const DIMENSIONS: Array<{ key: 'hook' | 'brevity' | 'platform_fit' | 'voice' | 'trend_timeliness'; label: string }> = [
  { key: 'hook', label: 'Hook' },
  { key: 'brevity', label: 'Brevity' },
  { key: 'platform_fit', label: 'Platform fit' },
  { key: 'voice', label: 'Voice' },
  { key: 'trend_timeliness', label: 'Timeliness' },
]

function scoreHex(score: number, outOf: number): string {
  const ratio = score / outOf
  if (ratio >= 0.7) return '#34d399'
  if (ratio >= 0.4) return '#fb923c'
  return '#f87171'
}

// A reactive one-liner so every shared card reads as a verdict, not a template.
function headline(overall: number): string {
  if (overall >= 80) return 'Ready to fly.'
  if (overall >= 60) return 'Strong, with room to sharpen.'
  if (overall >= 40) return 'Not bad. Could hit harder.'
  return 'This one needs work.'
}

export default async function RoastScorecardImage({
  params,
}: {
  params: Promise<{ shareId: string }>
}) {
  const { shareId } = await params
  const shared = await getSharedRoast(shareId)

  const overall = shared?.overall_score ?? 0
  const scores = shared?.roast.scores

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          background:
            'radial-gradient(ellipse 60% 40% at 100% 100%, rgba(244,63,94,0.18) 0%, transparent 60%), radial-gradient(ellipse 80% 50% at 0% 0%, rgba(239,68,68,0.14) 0%, transparent 60%), #0F172A',
          color: '#fff',
          fontFamily: 'sans-serif',
          padding: '64px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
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
              NewsJack
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              padding: '8px 18px',
              borderRadius: '999px',
              background: 'rgba(251,146,60,0.15)',
              border: '1px solid rgba(251,146,60,0.4)',
              color: '#fdba74',
              fontSize: '20px',
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
            }}
          >
            🔥 Roast my post
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '64px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div
              style={{
                fontSize: '160px',
                fontWeight: 800,
                lineHeight: 1,
                color: scoreHex(overall, 100),
              }}
            >
              {overall}
            </div>
            <div style={{ fontSize: '28px', color: '#94a3b8' }}>out of 100</div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', flex: 1 }}>
            {DIMENSIONS.map(({ key, label }) => {
              const score = scores?.[key]?.score ?? 0
              return (
                <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
                  <div style={{ width: '190px', fontSize: '24px', color: '#cbd5e1' }}>{label}</div>
                  <div
                    style={{
                      flex: 1,
                      height: '16px',
                      borderRadius: '999px',
                      background: 'rgba(255,255,255,0.1)',
                      display: 'flex',
                    }}
                  >
                    <div
                      style={{
                        width: `${score * 10}%`,
                        height: '16px',
                        borderRadius: '999px',
                        background: scoreHex(score, 10),
                      }}
                    />
                  </div>
                  <div style={{ width: '70px', fontSize: '24px', color: '#94a3b8' }}>
                    {score}/10
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '40px', fontWeight: 800, color: '#fff', letterSpacing: '-0.5px' }}>
              {headline(overall)}
            </span>
            <span style={{ fontSize: '22px', color: '#94a3b8' }}>
              Scored against the live music-industry news cycle
            </span>
          </div>
          <span style={{ fontSize: '24px', color: '#f87171', fontWeight: 700 }}>
            newsjack.cc/roast
          </span>
        </div>
      </div>
    ),
    { ...size }
  )
}
