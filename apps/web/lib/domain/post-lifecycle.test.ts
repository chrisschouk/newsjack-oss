import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  POST_STATUSES,
  POST_LIFECYCLE,
  UNCLAIMABLE_STATUSES,
  AWAITING_APPROVAL_STATUSES,
  canClaimForPublish,
  canSchedule,
  hasPendingSend,
  UNSCHEDULABLE_STATUSES,
  isAwaitingApproval,
  toPostStatus,
  isPostStatus,
  statusSpec,
} from './post-lifecycle'

describe('the statuses match the database, not a memory of it', () => {
  it('lists exactly what generated_content_status_check allows', () => {
    // Read the constraint out of the migration rather than restating it. This
    // is the drift the whole module exists to prevent: a status added in SQL
    // and never here would otherwise fall through to 'draft' in silence.
    const sql = readFileSync(
      join(process.cwd(), 'supabase/migrations/20260830000000_social_accounts.sql'),
      'utf8'
    )
    const match = sql.match(/generated_content_status_check\s+check \(status in \(([^)]+)\)\)/)
    expect(match, 'the status check constraint should still be in this migration').not.toBeNull()

    const fromSql = match![1]
      .split(',')
      .map((s) => s.trim().replace(/^'|'$/g, ''))
      .sort()

    expect(fromSql).toEqual([...POST_STATUSES].sort())
  })

  it('gives every status a spec', () => {
    for (const s of POST_STATUSES) {
      expect(POST_LIFECYCLE[s], s).toBeDefined()
      expect(POST_LIFECYCLE[s].label.length, s).toBeGreaterThan(0)
    }
  })
})

describe('what a publish may be claimed from', () => {
  it('refuses exactly the two statuses claimForPublish refuses', () => {
    // publish.ts guards with .neq('status','publishing').neq('status','posted').
    // If this ever disagrees, one of the two is wrong.
    expect([...UNCLAIMABLE_STATUSES].sort()).toEqual(['posted', 'publishing'])
  })

  it('lets a draft, a scheduled and a ready post through', () => {
    expect(canClaimForPublish('draft')).toBe(true)
    expect(canClaimForPublish('scheduled')).toBe(true)
    expect(canClaimForPublish('ready')).toBe(true)
  })

  it('lets a failed post be retried, as publish.test.ts expects', () => {
    expect(canClaimForPublish('failed')).toBe(true)
  })

  it('refuses one already in flight, because a double post cannot be undone', () => {
    expect(canClaimForPublish('publishing')).toBe(false)
  })

  it('refuses one already posted', () => {
    expect(canClaimForPublish('posted')).toBe(false)
  })
})

describe('what is waiting for a person', () => {
  it('is ready, and only ready', () => {
    expect([...AWAITING_APPROVAL_STATUSES]).toEqual(['ready'])
  })

  it('does not call ready "Ready", which reads as done', () => {
    expect(POST_LIFECYCLE.ready.label).toBe('Waiting for you')
  })

  it('counts a due post the scheduler moved', () => {
    expect(isAwaitingApproval('ready')).toBe(true)
    expect(isAwaitingApproval('scheduled')).toBe(false)
    expect(isAwaitingApproval('posted')).toBe(false)
  })
})

describe('rows that predate the status column', () => {
  it('treats a missing status as a draft', () => {
    expect(toPostStatus(null)).toBe('draft')
    expect(toPostStatus(undefined)).toBe('draft')
  })

  it('treats an unrecognised status as a draft rather than throwing', () => {
    expect(toPostStatus('halfway')).toBe('draft')
    expect(statusSpec('halfway').label).toBe('Draft')
  })

  it('narrows a known status', () => {
    expect(isPostStatus('ready')).toBe(true)
    expect(isPostStatus('halfway')).toBe(false)
    expect(isPostStatus(7)).toBe(false)
  })
})

describe('only a posted row is finished', () => {
  it('marks nothing else terminal', () => {
    const terminal = POST_STATUSES.filter((s) => POST_LIFECYCLE[s].terminal)
    expect(terminal).toEqual(['posted'])
  })
})


describe('what a send time may be set on', () => {
  it('refuses the two statuses where writing one would race a publish', () => {
    // 'publishing' is a claim publishContent already holds and 'posted' is
    // done. The schedule route excludes exactly these in its update.
    expect([...UNSCHEDULABLE_STATUSES].sort()).toEqual(['posted', 'publishing'])
  })

  it('lets a draft be scheduled and a scheduled post be moved', () => {
    expect(canSchedule('draft')).toBe(true)
    expect(canSchedule('scheduled')).toBe(true)
    expect(canSchedule('ready')).toBe(true)
  })

  it('lets a failed post be scheduled for another go', () => {
    // publish.ts releases a failed claim back with the platform's message, and
    // trying again later is the point of keeping it non-terminal.
    expect(canSchedule('failed')).toBe(true)
  })

  it('treats an unknown status as a draft, so the control appears', () => {
    expect(canSchedule(null)).toBe(true)
    expect(canSchedule('something-new')).toBe(true)
  })
})

describe('when scheduled_for is a live promise', () => {
  it('counts only the two statuses waiting on a clock or a person', () => {
    const pending = POST_STATUSES.filter((s) => hasPendingSend(s))
    expect(pending).toEqual(['scheduled', 'ready'])
  })

  it('ignores a leftover timestamp on a post that is no longer queued', () => {
    // Cancelling sets status back to draft. If the card read scheduled_for
    // alone it would keep announcing a send that will not happen.
    expect(hasPendingSend('draft')).toBe(false)
    expect(hasPendingSend('posted')).toBe(false)
    expect(hasPendingSend('failed')).toBe(false)
  })
})
