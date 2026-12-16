/**
 * The sample posts shown on the homepage, with the slop score each one claims.
 *
 * They live here rather than inline in `HomeClient.tsx` so `landing-samples.test.ts`
 * can run the real scorer over them. The page prints a number next to each draft;
 * an editor tweaking the wording without re-scoring would leave that number
 * quietly wrong, and a page about not shipping slop is a bad place to be wrong
 * about slop.
 */

export interface LandingSample {
  /** The post as it appears on the page. */
  text: string
  /** What `scoreSlop` returns for it. Asserted in the test, printed on the page. */
  score: number
}

/** The draft in the hero briefing card. Clean, so it is what a user would send. */
export const HERO_DRAFT: LandingSample = {
  text: "Spotify has opened its AI playlist tools to a first group of indie labels. The metadata you file on release day is now doing the job your plugger used to do on the phone. We spent this morning rewriting one-sheets for it.",
  score: 0,
}

/**
 * The before half of the anti-slop section.
 *
 * Not invented for the page: this was the homepage's own sample draft until the
 * scorer was run over it, which is why the copy says so.
 */
export const SLOP_EXAMPLE_FLAGGED: LandingSample = {
  text: "The real shift in AI agents isn't just model benchmarks — it's direct tool execution. When your agent can read live data and trigger workflows autonomously, you stop building glue scripts and start shipping products.",
  score: 6,
}

/** The rewrite that replaced it. Same story, same length, nothing the rules ban. */
export const SLOP_EXAMPLE_CLEAN: LandingSample = {
  text: "Agent tooling has moved from benchmarks to execution. An agent that can read live data and run a workflow ends the era of the glue script you rewrite every fortnight. We deleted four of ours this week.",
  score: 0,
}

/** The rule hits behind {@link SLOP_EXAMPLE_FLAGGED}'s score, listed on the page. */
export const SLOP_EXAMPLE_TELLS: ReadonlyArray<{
  rule: string
  weight: string
  note: string
}> = [
  {
    rule: 'negation-assertion',
    weight: '+4',
    note: "isn’t just model benchmarks — it’s",
  },
  {
    rule: 'connector-dash',
    weight: '+2',
    note: 'the dash doing work a full stop should',
  },
]
