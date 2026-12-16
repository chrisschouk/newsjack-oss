/**
 * Whether two headlines report the same news.
 *
 * The briefing used to drop only exact URL repeats. A story that breaks
 * everywhere arrives from several feeds under several URLs, so the 13 December
 * 2026 briefing spent three of its five slots on Gotye suing Doechii and two
 * more on the same NME piece about BBC cuts.
 *
 * Headlines are compared as sets of rough word stems. Stopwords go, and so do the
 * words every gig and release headline shares ("announce", "tour", "2027"),
 * because otherwise any two tour announcements look like one story. Two
 * headlines match when most of the shorter one's remaining stems appear in
 * the other. Measured against a week of production stories, this joins the
 * rewrites of one story and leaves different stories apart.
 */

const STOPWORDS = new Set(
  (
    'the and for with from are was were has have had its this that after over into about ' +
    'says say said will can not but their his her they you your our how why what who when ' +
    'more than out off just'
  ).split(' ')
)

/** Words that headlines about different stories share all the time. */
const GENERIC = new Set(
  (
    'announce announces announced tour tours north american america album albums single ' +
    'song songs track new release releases released debut debuts year years 2025 2026 2027 ' +
    '2028 watch live stream streaming video music musical record records first dates date ' +
    'spring summer autumn fall winter world headline share shares shared unveil unveils ' +
    'reveal reveals return returns online free show shows festival lineup here where'
  ).split(' ')
)

/** Long enough to keep words apart, short enough to join "copyright" and "copyrighted". */
const STEM_LENGTH = 6
const MIN_SHARED = 2
/** Above half: at exactly half, two different Mariah Carey stories matched on the song title. */
const MIN_OVERLAP = 0.55

/**
 * Google News appends " - Publisher" to every title. Links inside a title
 * come from social posts that quote the article.
 */
export function headlineText(title: string): string {
  return title
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/\s+-\s+[^-]{1,60}$/, '')
    .trim()
}

export function headlineStems(title: string): Set<string> {
  const words = headlineText(title)
    .toLowerCase()
    .replace(/['’]/g, '')
    .match(/[a-z0-9]+/g)
  const stems = new Set<string>()
  for (const word of words ?? []) {
    if (word.length < 3 || STOPWORDS.has(word) || GENERIC.has(word)) continue
    stems.add(stem(word))
  }
  return stems
}

/** "sampled", "samples" and "sampling" all become "sampl". A root under three letters keeps the whole word. */
function stem(word: string): string {
  const root = word.replace(/(ing|ed|es|s)$/, '')
  return (root.length >= 3 ? root : word).slice(0, STEM_LENGTH)
}

export function sameStory(a: Set<string>, b: Set<string>): boolean {
  const smaller = Math.min(a.size, b.size)
  if (smaller === 0) return false
  let shared = 0
  for (const stem of a) if (b.has(stem)) shared += 1
  if (shared < MIN_SHARED) return false
  return shared / smaller >= MIN_OVERLAP
}
