import { Loader2, Sparkles } from 'lucide-react'
import { PLATFORMS } from './JackChoices'
import type { Platform } from '@/lib/formats'

export function CreateJackButton({
  platform,
  loading,
  onCreate,
}: {
  platform: Platform
  loading: boolean
  onCreate: () => void
}) {
  const platformName = PLATFORMS.find((item) => item.id === platform)?.name ?? 'Post'
  return (
    <button
      onClick={onCreate}
      disabled={loading}
      aria-busy={loading}
      className="btn-gradient w-full flex items-center justify-center gap-2 py-3 px-6 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed font-medium"
    >
      {loading ? (
        <>
          <Loader2 className="w-5 h-5 animate-spin" />
          Creating Jack...
        </>
      ) : (
        <>
          <Sparkles className="w-5 h-5" />
          Create {platformName} Jack
        </>
      )}
    </button>
  )
}
