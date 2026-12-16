/**
 * Email HTML templates: plain functions returning HTML strings, separated from
 * the logic that decides what to render and when.
 *
 * Written for email clients rather than browsers. Outlook's Word engine ignores
 * padding on <a>, max-width on <div>, flexbox and gap, and 8-digit hex colours,
 * and Gmail strips a fair amount of the rest. So the column is a table, every
 * card is a single-cell table, buttons are a padded <td> around a link, and
 * inline runs are separated with a dot rather than a flex gap. The look is the
 * same in a browser; the difference is that it survives the inbox.
 */

import { isPublishablePost } from '../llm'
import type { BriefingStory } from '../briefings-data'
import {
  escapeHtml,
  actionLabel,
  actionBadgeColour,
  draftUrl,
  computeTrending,
  unsubscribeUrl,
  upsellTeaserText,
  upsellProText,
} from './builders'
import { siteUrl } from '../site'

const BRAND_RED = '#ef4444'
const TEXT_DARK = '#0f172a'
const TEXT_BODY = '#334155'
const TEXT_MUTED = '#64748b'
const TEXT_DIM = '#94a3b8'
const BORDER_LIGHT = '#e2e8f0'
const BADGE_BG = '#f8fafc'
const PAGE_BG = '#f8fafc'
const CARD_BG = '#ffffff'
export const PRICING_URL = `${siteUrl()}/pricing`

export const FONT_STACK = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif"

const TABLE_ATTRS = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'

// ── Primitives ──

type PanelOptions = {
  padding?: string
  radius?: string
  margin?: string
  background?: string
  align?: 'left' | 'center'
}

/**
 * A bordered card as a one-cell table. Outlook applies padding and borders to
 * table cells reliably and to divs unreliably, which is the whole reason.
 */
export function panel(inner: string, opts: PanelOptions = {}): string {
  const {
    padding = '24px',
    radius = '12px',
    margin = '0',
    background = CARD_BG,
    align = 'left',
  } = opts
  return `
    <table ${TABLE_ATTRS} width="100%" style="border-collapse:separate;margin:${margin};">
      <tr>
        <td bgcolor="${background}" align="${align}" style="padding:${padding};background:${background};border:1px solid ${BORDER_LIGHT};border-radius:${radius};font-family:${FONT_STACK};">
          ${inner}
        </td>
      </tr>
    </table>`
}

type ButtonSize = 'sm' | 'md'

const BUTTON_SIZE: Record<ButtonSize, { padding: string; font: string; radius: string }> = {
  sm: { padding: '9px 16px', font: '12px', radius: '6px' },
  md: { padding: '11px 22px', font: '13px', radius: '8px' },
}

/**
 * A button that stays a button in Outlook. The colour and padding live on the
 * <td>, so the whole block is clickable-looking even where the anchor's own
 * padding is dropped; the anchor is display:block so the whole cell is the link
 * everywhere else.
 */
export function button(href: string, label: string, size: ButtonSize = 'md'): string {
  const s = BUTTON_SIZE[size]
  return `
    <table ${TABLE_ATTRS} style="border-collapse:separate;">
      <tr>
        <td bgcolor="${BRAND_RED}" style="background:${BRAND_RED};border-radius:${s.radius};">
          <a href="${href}" style="display:inline-block;padding:${s.padding};font-family:${FONT_STACK};font-size:${s.font};font-weight:700;line-height:1;color:#ffffff;text-decoration:none;border-radius:${s.radius};">${escapeHtml(label)}</a>
        </td>
      </tr>
    </table>`
}

/** Small uppercase tracked label above a block, in brand red or muted grey. */
export function eyebrow(
  text: string,
  tone: 'brand' | 'muted' = 'muted',
  marginBottom = '12px'
): string {
  const colour = tone === 'brand' ? BRAND_RED : TEXT_MUTED
  return `<p style="margin:0 0 ${marginBottom} 0;font-family:${FONT_STACK};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${colour};">${escapeHtml(text)}</p>`
}

const DOT = `<span style="color:#cbd5e1;padding:0 8px;">&middot;</span>`

/** Inline items separated by a middle dot. A flex gap, but one that renders. */
function inlineRun(parts: string[]): string {
  return parts.join(DOT)
}

// ── Blocks ──

export function logoBlock(): string {
  return `
    <table ${TABLE_ATTRS} width="100%" style="border-collapse:collapse;margin:0 0 20px 0;">
      <tr>
        <td style="padding:0 0 20px 0;border-bottom:1px solid ${BORDER_LIGHT};font-family:${FONT_STACK};">
          <a href="${siteUrl()}" style="text-decoration:none;">
            <span style="font-size:20px;font-weight:800;color:${TEXT_DARK};letter-spacing:-0.02em;">News<span style="color:${BRAND_RED};">Jack</span></span>
          </a>
        </td>
      </tr>
    </table>`
}

export function actionBadge(story: BriefingStory, makeLink: boolean): string {
  const label = actionLabel(story)
  const { bg, fg, border } = actionBadgeColour(label)
  const badge = `<span style="display:inline-block;padding:3px 8px;border-radius:4px;font-family:${FONT_STACK};font-size:11px;font-weight:700;line-height:1;white-space:nowrap;background:${bg};color:${fg};border:1px solid ${border};">${escapeHtml(label)}</span>`
  if (!makeLink) return badge
  return `<a href="${draftUrl(story)}" style="text-decoration:none;display:inline-block;">${badge}</a>`
}

export function angleBlock(story: BriefingStory): string {
  if (!story.angles.length) return ''
  return story.angles
    .map((a) =>
      panel(
        `${eyebrow(`${a.platform === 'twitter' ? 'Twitter/X' : 'LinkedIn'} angle`, 'muted', '6px')}
         <p style="margin:0;font-family:${FONT_STACK};font-size:14px;line-height:1.6;color:${TEXT_BODY};">${escapeHtml(a.text)}</p>`,
        { padding: '12px 14px', radius: '8px', margin: '10px 0 0 0', background: BADGE_BG }
      )
    )
    .join('')
}

export function storyMetaLine(story: BriefingStory): string {
  const parts = [escapeHtml(story.source), actionBadge(story, true)]
  if (story.postingWindow) parts.push(escapeHtml(story.postingWindow))
  return inlineRun(parts)
}

export function storyCard(story: BriefingStory): string {
  return `
    <table ${TABLE_ATTRS} width="100%" style="border-collapse:collapse;">
      <tr>
        <td style="padding:20px 0;border-top:1px solid ${BORDER_LIGHT};font-family:${FONT_STACK};">
          <h3 style="margin:0 0 8px 0;font-family:${FONT_STACK};font-size:16px;font-weight:600;line-height:1.35;color:${TEXT_DARK};">${escapeHtml(story.title)}</h3>
          <p style="margin:0 0 10px 0;font-size:12px;line-height:1.8;color:${TEXT_MUTED};">${storyMetaLine(story)}</p>
          ${story.summary ? `<p style="margin:0 0 10px 0;font-size:13px;color:${TEXT_MUTED};line-height:1.6;">${escapeHtml(story.summary)}</p>` : ''}
          ${angleBlock(story)}
          <div style="margin-top:14px;">${button(draftUrl(story), 'Draft this post', 'sm')}</div>
        </td>
      </tr>
    </table>`
}

export function todaysJackBlock(
  story: BriefingStory,
  { personal = false }: { personal?: boolean } = {}
): string {
  const bestAngle = story.angles[0]?.text
  const readyToPost = isPublishablePost(story.readyToPost, 400) ? story.readyToPost : undefined

  const angle = bestAngle
    ? panel(
        `<p style="margin:0;font-family:${FONT_STACK};font-size:14px;line-height:1.7;color:${TEXT_BODY};">${escapeHtml(bestAngle)}</p>`,
        { padding: '14px 16px', radius: '8px', margin: '0 0 16px 0', background: BADGE_BG }
      )
    : ''

  const ready = readyToPost
    ? panel(
        `${eyebrow(personal ? 'Ready to post, in your voice' : 'Ready to post', 'muted', '8px')}
         <p style="margin:0;font-family:${FONT_STACK};font-size:14px;line-height:1.6;color:${TEXT_DARK};white-space:pre-wrap;">${escapeHtml(readyToPost)}</p>`,
        { padding: '16px', radius: '10px', margin: '0 0 16px 0', background: BADGE_BG }
      )
    : ''

  return panel(
    `${eyebrow("Today's Jack", 'brand')}
     <h2 style="margin:0 0 8px 0;font-family:${FONT_STACK};font-size:20px;font-weight:700;color:${TEXT_DARK};line-height:1.3;">${escapeHtml(story.title)}</h2>
     <p style="margin:0 0 14px 0;font-size:12px;line-height:1.8;color:${TEXT_MUTED};">${storyMetaLine(story)}</p>
     ${angle}
     ${ready}
     ${button(draftUrl(story), readyToPost ? 'Make it mine' : 'Draft this post')}`,
    { margin: '0 0 28px 0' }
  )
}

export function trendingBlock(stories: BriefingStory[]): string {
  const rows = computeTrending(stories)
  if (rows.length < 3) return ''

  const bars = rows
    .map((r) => {
      const badge = actionBadge(r.story, false)
      return `
        <tr>
          <td style="padding:5px 10px 5px 0;font-family:${FONT_STACK};font-size:13px;color:${TEXT_DARK};white-space:nowrap;vertical-align:middle;">${escapeHtml(r.label)}</td>
          <td style="padding:5px 0;width:100%;vertical-align:middle;">
            <table ${TABLE_ATTRS} width="100%" style="border-collapse:separate;">
              <tr>
                <td bgcolor="#f1f5f9" style="background:#f1f5f9;border-radius:6px;padding:0;">
                  <table ${TABLE_ATTRS} width="${r.pct}%" style="border-collapse:separate;">
                    <tr><td bgcolor="${BRAND_RED}" height="14" style="background:${BRAND_RED};height:14px;border-radius:6px;font-size:0;line-height:0;">&nbsp;</td></tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
          <td style="padding:5px 0 5px 10px;vertical-align:middle;text-align:right;">${badge}</td>
        </tr>`
    })
    .join('')

  return panel(
    `${eyebrow("What's trending today", 'brand', '14px')}
     <table ${TABLE_ATTRS} width="100%" style="border-collapse:collapse;">${bars}</table>`,
    { padding: '20px', margin: '0 0 28px 0' }
  )
}

/** A centred title, one line of body and a button: the shape every upsell takes. */
export function ctaPanel(title: string, body: string, href: string, cta: string): string {
  return panel(
    `<p style="margin:0 0 4px 0;font-family:${FONT_STACK};font-size:15px;font-weight:600;color:${TEXT_DARK};">${escapeHtml(title)}</p>
     <p style="margin:0 0 16px 0;font-family:${FONT_STACK};font-size:13px;line-height:1.6;color:${TEXT_MUTED};">${escapeHtml(body)}</p>
     <table ${TABLE_ATTRS} align="center" style="margin:0 auto;"><tr><td>${button(href, cta)}</td></tr></table>`,
    { margin: '28px 0 0 0', align: 'center' }
  )
}

export function upsellBlock(userId: string, teaser: boolean): string {
  void userId
  if (teaser) {
    const t = upsellTeaserText()
    return ctaPanel(t.title, t.body, PRICING_URL, t.cta)
  }

  const p = upsellProText()
  return panel(
    `<p style="margin:0 0 2px 0;font-family:${FONT_STACK};font-size:12px;font-weight:700;color:${TEXT_MUTED};">${escapeHtml(p.title)}</p>
     <p style="margin:0;font-family:${FONT_STACK};font-size:13px;line-height:1.6;color:${TEXT_BODY};">${escapeHtml(p.body)} <a href="${PRICING_URL}" style="color:${BRAND_RED};text-decoration:none;font-weight:600;">${escapeHtml(p.cta)}</a></p>`,
    { padding: '18px 20px', radius: '10px', margin: '24px 0 0 0' }
  )
}

export function footerBlock(userId: string, date: string, unsubscribeHref?: string): string {
  return `
    <table ${TABLE_ATTRS} width="100%" style="border-collapse:collapse;margin:32px 0 0 0;">
      <tr>
        <td align="center" style="padding:20px 0 0 0;border-top:1px solid ${BORDER_LIGHT};font-family:${FONT_STACK};">
          <p style="margin:0;font-size:12px;line-height:1.8;color:${TEXT_DIM};">
            Sent by NewsJack${DOT}<a href="${siteUrl()}/briefings/${date}" style="color:${TEXT_MUTED};">View this briefing online</a>${DOT}<a href="${unsubscribeHref ?? unsubscribeUrl(userId)}" style="color:${TEXT_MUTED};">Unsubscribe</a>
          </p>
        </td>
      </tr>
    </table>`
}

/**
 * The document around the body. `preheader` is the line inbox list views show
 * after the subject; hidden in the rendered email, so it can carry the headline
 * without repeating it on screen.
 */
export function emailWrapper(bodyHtml: string, preheader?: string): string {
  const hidden = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:${PAGE_BG};opacity:0;">${escapeHtml(preheader)}</div>`
    : ''
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>NewsJack</title>
</head>
<body style="margin:0;padding:0;background:${PAGE_BG};-webkit-text-size-adjust:100%;">
  ${hidden}
  <table ${TABLE_ATTRS} width="100%" bgcolor="${PAGE_BG}" style="border-collapse:collapse;background:${PAGE_BG};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table ${TABLE_ATTRS} width="600" style="border-collapse:collapse;width:100%;max-width:600px;">
          <tr>
            <td align="left" style="padding:0 8px;font-family:${FONT_STACK};color:${TEXT_BODY};">
              ${bodyHtml}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}
