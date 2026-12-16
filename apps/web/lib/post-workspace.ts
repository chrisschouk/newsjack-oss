import { DEFAULT_CONTROLS, resolveControls, type OutputControls } from '@/lib/controls'
import { defaultFormat, type Platform } from '@/lib/formats'

export type VoiceStatus = 'applied' | 'no-signal' | 'not-entitled' | 'none'

export interface GeneratedJackResponse {
  content: string
  contentId?: string
  controls?: OutputControls
  usedVoice?: boolean
  canUseVoice?: boolean
  voiceStatus?: VoiceStatus
  slop?: { stillDirty?: boolean }
  usage: { used: number; limit: number | string }
}

export interface PostWorkspaceState {
  platform: Platform
  format: string
  controls: OutputControls
  savedDefaults: OutputControls | null
  jack: string | null
  post: { id: string; refineCount: number; canRevert: boolean } | null
  usage: { used: number; limit: number | string } | null
  voice: { used: boolean; canUse: boolean; status: VoiceStatus } | null
  slop: { stillDirty: boolean } | null
  dialsChanged: boolean
  generationSequence: number
}

export type PostWorkspaceAction =
  | { type: 'choose_platform'; platform: Platform }
  | { type: 'choose_format'; format: string }
  | { type: 'load_defaults'; defaults: OutputControls | null; stored: OutputControls | null }
  | { type: 'change_controls'; controls: OutputControls }
  | { type: 'start_generation' }
  | { type: 'complete_generation'; result: GeneratedJackResponse }
  | {
      type: 'change_post'
      content: string
      refineCount: number
      canRevert: boolean
    }

export function initialPostWorkspace(): PostWorkspaceState {
  return {
    platform: 'twitter',
    format: defaultFormat('twitter').id,
    controls: DEFAULT_CONTROLS,
    savedDefaults: null,
    jack: null,
    post: null,
    usage: null,
    voice: null,
    slop: null,
    dialsChanged: false,
    generationSequence: 0,
  }
}

function completeGeneration(
  state: PostWorkspaceState,
  result: GeneratedJackResponse
): PostWorkspaceState {
  const canUse = Boolean(result.canUseVoice)
  const used = Boolean(result.usedVoice)
  const voiceStatus = result.voiceStatus ?? voiceStatusFromUse(used, canUse)

  return {
    ...state,
    jack: result.content,
    post: result.contentId ? { id: result.contentId, refineCount: 0, canRevert: false } : null,
    usage: result.usage,
    voice: { used, canUse, status: voiceStatus },
    slop: result.slop ? { stillDirty: Boolean(result.slop.stillDirty) } : null,
    controls: result.controls ? resolveControls(null, result.controls) : state.controls,
    generationSequence: state.generationSequence + 1,
  }
}

function voiceStatusFromUse(used: boolean, canUse: boolean): VoiceStatus {
  if (used) return 'applied'
  return canUse ? 'none' : 'not-entitled'
}

function changePost(
  state: PostWorkspaceState,
  action: Extract<PostWorkspaceAction, { type: 'change_post' }>
): PostWorkspaceState {
  if (!state.post) return { ...state, jack: action.content }
  return {
    ...state,
    jack: action.content,
    post: {
      id: state.post.id,
      refineCount: action.refineCount,
      canRevert: action.canRevert,
    },
  }
}

/** Owns the transient state transitions for one Post editing session. */
export function postWorkspaceReducer(
  state: PostWorkspaceState,
  action: PostWorkspaceAction
): PostWorkspaceState {
  switch (action.type) {
    case 'choose_platform':
      return {
        ...state,
        platform: action.platform,
        format: defaultFormat(action.platform).id,
        jack: null,
        post: null,
      }
    case 'choose_format':
      return { ...state, format: action.format, jack: null, post: null }
    case 'load_defaults':
      return {
        ...state,
        savedDefaults: action.defaults,
        controls: action.stored ?? action.defaults ?? DEFAULT_CONTROLS,
      }
    case 'change_controls':
      return { ...state, controls: action.controls, dialsChanged: state.jack !== null }
    case 'start_generation':
      return { ...state, jack: null, post: null, dialsChanged: false }
    case 'complete_generation':
      return completeGeneration(state, action.result)
    case 'change_post':
      return changePost(state, action)
  }
}
