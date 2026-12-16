import { digestStories, type Briefing } from '@/lib/briefing-email'
import type { BriefingRecipient } from '@/lib/briefing-delivery'
import { draftVoiceFor, type DraftVoice, type LeadStory } from '@/lib/briefings/drafting'
import { hasVoiceSignal, type VoiceProfile } from '@/lib/voice'

/**
 * The morning email's lead draft, rewritten in each reader's saved voice.
 *
 * The briefing is one shared row per day, so its lead draft is written once,
 * in the house voice, for the day's top story. Until 13 Dec 2026 that was
 * what every reader got: a saved voice profile changed Jacks in the app and
 * nothing in the email. And a reader whose industry filter put a different
 * story first got no draft at all, because only the top story had one.
 *
 * At send time, each entitled reader with a voice profile gets a draft for
 * their own lead story in their own voice. Everything fails soft: no profile,
 * a failed generation or a refusal leaves the shared draft in place, exactly
 * as before.
 */

export interface PersonalLeadDeps {
  loadVoice: (userId: string) => Promise<VoiceProfile | null>
  /** The article's text, or undefined when it cannot be fetched. */
  fetchArticle: (url: string) => Promise<string | undefined>
  draft: (story: LeadStory, voice: DraftVoice) => Promise<string | undefined>
}

/** Generations at once. The send cron mails in batches of 25; drafting is slower. */
const CONCURRENCY = 5

function wantsPersonalDraft(recipient: BriefingRecipient): boolean {
  return Boolean(recipient.voiceEligible) && !recipient.teaser
}

/** One fetch per article per run, however many readers lead with it. */
function articleCache(fetchArticle: PersonalLeadDeps['fetchArticle']) {
  const cache = new Map<string, Promise<string | undefined>>()
  return (url: string) => {
    if (!cache.has(url))
      cache.set(
        url,
        fetchArticle(url).catch(() => undefined)
      )
    return cache.get(url)!
  }
}

async function personalDraft(
  briefing: Briefing,
  recipient: BriefingRecipient,
  deps: PersonalLeadDeps,
  article: (url: string) => Promise<string | undefined>
): Promise<string | undefined> {
  const voice = await deps.loadVoice(recipient.userId)
  if (!hasVoiceSignal(voice)) return undefined
  const lead = digestStories(briefing, recipient.industries)[0]
  if (!lead) return undefined
  const articleText = lead.sourceUrl ? await article(lead.sourceUrl) : undefined
  return deps.draft(
    { title: lead.title, summary: lead.summary, sourceUrl: lead.sourceUrl, articleText },
    draftVoiceFor(voice)
  )
}

async function withDraft(
  briefing: Briefing,
  recipient: BriefingRecipient,
  deps: PersonalLeadDeps,
  article: (url: string) => Promise<string | undefined>
): Promise<BriefingRecipient> {
  if (!wantsPersonalDraft(recipient)) return recipient
  try {
    const leadDraft = await personalDraft(briefing, recipient, deps, article)
    return leadDraft ? { ...recipient, leadDraft } : recipient
  } catch (error) {
    console.error(`[briefings/send] personal lead draft failed for ${recipient.userId}:`, error)
    return recipient
  }
}

export async function withPersonalLeadDrafts(
  briefing: Briefing,
  recipients: BriefingRecipient[],
  deps: PersonalLeadDeps
): Promise<BriefingRecipient[]> {
  const article = articleCache(deps.fetchArticle)
  const out: BriefingRecipient[] = []
  for (let index = 0; index < recipients.length; index += CONCURRENCY) {
    const batch = recipients.slice(index, index + CONCURRENCY)
    out.push(...(await Promise.all(batch.map((r) => withDraft(briefing, r, deps, article)))))
  }
  return out
}
