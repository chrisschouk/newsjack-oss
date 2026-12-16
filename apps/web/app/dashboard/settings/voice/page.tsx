/**
 * Your voice: the tier-gated feature that shapes every generated post.
 *
 * It had been one card near the bottom of a seven-card settings scroll, which
 * is a strange place for the thing the paid plan is mostly for. On its own page
 * it can carry the live sample as well, so a user can try a tone and read the
 * result rather than finding out in tomorrow's briefing.
 */

import { PageHeader } from '@totalaudiopromo/ui/app'
import { VoiceProfileEditor } from '../VoiceProfileEditor'
import { BackToSettings } from '../BackToSettings'

export default function VoiceSettingsPage() {
  return (
    <div>
      <BackToSettings />
      <PageHeader
        title="Your voice"
        description="How your drafts are written, and a sample you can read before you save."
      />
      <VoiceProfileEditor />
    </div>
  )
}
