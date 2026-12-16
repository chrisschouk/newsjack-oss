import { createClient } from '@/lib/supabase/server'
import { getBriefingByDate } from '@/lib/briefings-server'
import {
  selectTodaysJack,
  jackMetaLine,
  jackDraftHref,
  jackOriginLabel,
  jackBriefingHref,
  type UserStoryRow,
} from '@/lib/todays-jack'
import { Newspaper, FileText, TrendingUp, Zap, Flame, Settings } from 'lucide-react'
import Link from 'next/link'
import {
  PageHeader,
  Card,
  ActionTile,
  Button,
  SectionLabel,
  EmptyState,
} from '@totalaudiopromo/ui/app'
import ExtensionBanner from './ExtensionBanner'
import AwaitingApprovalCard from './AwaitingApprovalCard'
import { InlineAlert } from '@/components/InlineAlert'
import { RelevanceBadge, UrgencyBadge } from '@/components/StoryBadges'
import { fallbackDailyLimit } from '@/lib/tiers'
import { AWAITING_APPROVAL_STATUSES } from '@/lib/domain/post-lifecycle'
import { needsOnboarding } from '@/lib/domain/onboarding'
import { readOnboardingState } from '@/app/api/onboarding/state'
import { redirect } from 'next/navigation'

async function getDashboardData(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
) {
  const subscriptionResult = await supabase
    .from('subscriptions')
    .select('tier')
    .eq('user_id', userId)
    .maybeSingle()
  if (subscriptionResult.error) throw new Error('Failed to load subscription')

  const today = new Date().toISOString().split('T')[0]
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
  const [tierResult, usageResult, storiesResult, highResult, topResult, awaitingResult] =
    await Promise.all([
      supabase
        .from('tier_limits')
        .select('*')
        .eq('tier', subscriptionResult.data?.tier || 'free')
        .single(),
      supabase
        .from('daily_usage')
        .select('stories_viewed, content_generated')
        .eq('user_id', userId)
        .eq('date', today)
        .maybeSingle(),
      supabase
        .from('stories')
        .select('*')
        .eq('user_id', userId)
        .order('detected_at', { ascending: false })
        .limit(5),
      supabase
        .from('stories')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .gte('relevance_score', 0.7)
        .gte('detected_at', oneDayAgo),
      supabase
        .from('stories')
        .select('id, title, summary, source_name, url, relevance_score, urgency')
        .eq('user_id', userId)
        .gte('detected_at', twoDaysAgo)
        .order('relevance_score', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('generated_content')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .in('status', AWAITING_APPROVAL_STATUSES as unknown as string[]),
    ])

  const failed = [
    tierResult,
    usageResult,
    storiesResult,
    highResult,
    topResult,
    awaitingResult,
  ].some((result) => result.error)
  if (failed) throw new Error('Failed to load dashboard data')

  return {
    subscription: subscriptionResult.data,
    tierLimits: tierResult.data,
    dailyUsage: usageResult.data || { stories_viewed: 0, content_generated: 0 },
    recentStories: storiesResult.data || [],
    highRelevanceCount: highResult.count || 0,
    topStory: (topResult.data as UserStoryRow | null) ?? null,
    awaitingCount: awaitingResult.count || 0,
  }
}

/**
 * Send a first-run account to the flow rather than to an empty screen: no
 * industries means no feed and four zeroes.
 *
 * Here rather than in the dashboard layout on purpose. An error thrown in a
 * layout bubbles past its own error.tsx to the root, so a deploy landing before
 * its migration would take every dashboard route down instead of one page. The
 * layout also re-renders on every server action, and the morning digest
 * deep-links to /dashboard/content/generate, which should not be yanked into
 * onboarding.
 *
 * `readOnboardingState` reports an unreadable state rather than throwing, and
 * `needsOnboarding` reads that as "leave them alone".
 */
async function redirectIfFirstRun(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string
) {
  const { signals } = await readOnboardingState(supabase, userId)
  if (needsOnboarding(signals)) redirect('/welcome')
}

type DashboardData = Awaited<ReturnType<typeof getDashboardData>>
type Briefing = Awaited<ReturnType<typeof getBriefingByDate>>
type TodaysJack = ReturnType<typeof selectTodaysJack>

function dashboardStats(data: DashboardData) {
  const storiesLimit = data.tierLimits?.stories_per_day || fallbackDailyLimit()
  const limit = storiesLimit >= 999999 ? undefined : String(storiesLimit)
  const tier = data.subscription?.tier || 'free'
  return [
    {
      // No denominator: the only daily cap is on jacks. tier_limits names the
      // column stories_per_day, but generate.ts enforces it per generation.
      name: 'Stories Viewed',
      value: String(data.dailyUsage.stories_viewed),
      icon: Newspaper,
    },
    {
      name: 'Jacks Created',
      value: String(data.dailyUsage.content_generated),
      limit,
      icon: FileText,
    },
    { name: 'High Relevance', value: String(data.highRelevanceCount), icon: TrendingUp },
    { name: 'Your Plan', value: tier.charAt(0).toUpperCase() + tier.slice(1), icon: Zap },
  ]
}

function DashboardView({
  data,
  fullName,
  todaysJack,
  briefing,
  upgraded,
}: {
  data: DashboardData
  fullName: string | null
  todaysJack: TodaysJack
  briefing: Briefing | undefined
  upgraded: boolean
}) {
  const greeting = fullName ? `Welcome back, ${fullName}` : 'Welcome back'
  return (
    <div>
      {upgraded && (
        <InlineAlert tone="success" className="mb-6">
          Your upgrade is confirmed.
        </InlineAlert>
      )}
      <ExtensionBanner />
      <PageHeader
        title={greeting}
        description="Here's what's happening with your newsjacking today."
      />
      <StatsGrid stats={dashboardStats(data)} />
      <AwaitingApprovalCard count={data.awaitingCount} />
      <TodaysJackCard jack={todaysJack} briefing={briefing} />
      <RecentStories stories={data.recentStories} />
      <QuickActions />
    </div>
  )
}

function StatsGrid({ stats }: { stats: ReturnType<typeof dashboardStats> }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
      {stats.map((stat) => (
        <div key={stat.name} className="glass-card p-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
              <stat.icon className="w-6 h-6 text-red-400" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider">
                {stat.name}
              </p>
              <p className="text-2xl font-bold text-slate-100 font-mono tracking-tight mt-0.5">
                {stat.value}
                {stat.limit && (
                  <span className="text-sm font-normal text-slate-500 font-sans">
                    /{stat.limit}
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function TodaysJackCard({ jack, briefing }: { jack: TodaysJack; briefing: Briefing | undefined }) {
  if (!jack) return null
  return (
    <Card accent className="mb-8">
      <div className="flex items-center gap-2 mb-3">
        <Flame className="w-4 h-4 text-orange-400" />
        <SectionLabel accent>Today&apos;s Jack</SectionLabel>
        <span className="text-xs text-slate-500">{jackOriginLabel(jack)}</span>
      </div>
      <h2 className="text-lg font-semibold text-slate-100 mb-1">{jack.title}</h2>
      <p className="text-sm text-slate-400 mb-2">{jackMetaLine(jack)}</p>
      {jack.angle && <p className="text-slate-300 text-sm leading-relaxed mb-4">{jack.angle}</p>}
      <div className="flex flex-wrap gap-3">
        <Button href={jackDraftHref(jack)}>Draft this post</Button>
        <Button href={jackBriefingHref(briefing)} variant="secondary">
          Full briefing
        </Button>
      </div>
    </Card>
  )
}

function RecentStory({ story }: { story: DashboardData['recentStories'][number] }) {
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-slate-100 truncate">{story.title}</h3>
          <p className="text-sm text-slate-400 line-clamp-2 mt-1">{story.summary}</p>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <span className="text-xs text-slate-500">{story.source_name}</span>
            <RelevanceBadge score={story.relevance_score} suffix=" relevant" />
            <UrgencyBadge urgency={story.urgency} />
          </div>
        </div>
        <Link
          href={`/dashboard/stories?id=${story.id}`}
          className="shrink-0 text-sm text-red-400 hover:text-red-300 font-medium transition-colors"
        >
          View
        </Link>
      </div>
    </div>
  )
}

function RecentStories({ stories }: { stories: DashboardData['recentStories'] }) {
  return (
    <Card className="mb-8">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-slate-100">Recent Stories</h2>
        <Link
          href="/dashboard/stories"
          className="text-red-400 hover:text-red-300 text-sm font-medium transition-colors"
        >
          View all
        </Link>
      </div>
      {stories.length > 0 ? (
        <div className="divide-y divide-white/10">
          {stories.map((story) => (
            <RecentStory key={story.id} story={story} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Newspaper}
          title="No stories yet"
          description="NewsJack scans the news every 5 minutes. Fresh stories for your industries will appear here, with the newest and most relevant first."
          action={
            <Button href="/dashboard/settings" variant="secondary">
              Manage industries
            </Button>
          }
        />
      )}
    </Card>
  )
}

function QuickActions() {
  return (
    <Card className="mb-8">
      <h2 className="text-lg font-semibold text-slate-100 mb-6">Quick Actions</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/dashboard/settings" className="block">
          <ActionTile icon={Settings} title="Set up industries" subtitle="Choose what to monitor" />
        </Link>
        <Link href="/dashboard/stories" className="block">
          <ActionTile icon={Newspaper} title="Browse Stories" subtitle="Find trending topics" />
        </Link>
        <Link href="/dashboard/content" className="block">
          <ActionTile icon={FileText} title="Post Library" subtitle="View your saved Jacks" />
        </Link>
      </div>
    </Card>
  )
}

/**
 * Checkouts before 23 Sep 2026 returned to /dashboard?upgrade=success, and
 * Stripe keeps sending buyers to the URL a session was created with.
 */
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ upgrade?: string | string[] }>
}) {
  const { upgrade } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return null
  }

  await redirectIfFirstRun(supabase, user.id)

  const {
    subscription,
    tierLimits,
    dailyUsage,
    recentStories,
    highRelevanceCount,
    topStory,
    awaitingCount,
  } = await getDashboardData(supabase, user.id)

  // Today's Jack prefers the user's own top story and falls back to the shared
  // editorial briefing, which takes a date and no user. Before this, the briefing
  // was the only source, so every account saw the same hero card no matter what
  // industries, focus or keywords it had configured.
  const todaysBriefing = await getBriefingByDate(new Date().toISOString().slice(0, 10)).catch(
    () => undefined
  )
  const todaysJack = selectTodaysJack(topStory, todaysBriefing?.stories[0])

  return (
    <DashboardView
      data={{
        subscription,
        tierLimits,
        dailyUsage,
        recentStories,
        highRelevanceCount,
        topStory,
        awaitingCount,
      }}
      fullName={(user.user_metadata?.full_name as string | undefined) ?? null}
      todaysJack={todaysJack}
      briefing={todaysBriefing}
      upgraded={upgrade === 'success'}
    />
  )
}
