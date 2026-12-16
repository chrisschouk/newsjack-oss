import { Clock } from 'lucide-react'
import { Card, Button } from '@totalaudiopromo/ui/app'

/**
 * Posts the scheduler has moved to 'ready' and left there.
 *
 * Moving a due post to 'ready' is the scheduler cron's entire job, and it stops
 * at that on purpose: publishing is approve-then-send, and a cron has nobody to
 * ask. Until now nothing in the app read the status column, so those posts had
 * no way to say they were waiting.
 *
 * Renders nothing when nothing is waiting, which is the usual case.
 */
export default function AwaitingApprovalCard({ count }: { count: number }) {
  if (count < 1) return null

  const subject = count === 1 ? 'post is' : 'posts are'
  const object = count === 1 ? 'it' : 'them'

  return (
    <Card accent className="mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Clock className="w-4 h-4 text-red-400 mt-0.5 shrink-0" aria-hidden="true" />
          <p className="text-sm text-slate-300">
            <strong className="text-slate-100">
              {count} {subject} waiting for you.
            </strong>{' '}
            Scheduled, due, and held until you press Publish.
          </p>
        </div>
        <Button href="/dashboard/content" variant="secondary">
          Review {object}
        </Button>
      </div>
    </Card>
  )
}
