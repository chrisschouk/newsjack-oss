import { NewsjackApiError } from '../errors'
import type { NewsjackClient } from '../client'
import type {
  GenerateFeedbackParams,
  GeneratePostParams,
  GeneratedPost,
  GenerationFeedback,
} from '../types'

type GenerationResult = {
  jack: { text: string; character_count: number; slop?: { score?: number } }
  post: { id: string; story_id: string; platform: string; format: string }
  usage?: Record<string, unknown>
  [key: string]: unknown
}

export class GenerateResource {
  constructor(private client: NewsjackClient) {}

  /** Create a Jack and save its Post through the hosted operation. */
  async post(params: GeneratePostParams): Promise<GeneratedPost> {
    if (
      params.voiceProfileId ||
      params.customAngle ||
      params.controls ||
      params.sourceAttribution
    ) {
      throw new NewsjackApiError({
        status: 400,
        code: 'UNSUPPORTED_SDK_OPTION',
        message:
          'voiceProfileId, customAngle, controls, and sourceAttribution are not part of the hosted operation contract.',
        isRetryable: false,
      })
    }
    const result = await this.client.agentOperations.invokeChecked<GenerationResult>(
      'generate_post',
      {
        story_id: params.storyId,
        platform: params.platform,
        style: params.style ?? 'take',
        voice_overrides: params.voiceOverrides,
      }
    )
    const structured = result.structuredContent
    if (!structured?.jack || !structured.post) {
      throw new NewsjackApiError({
        status: 502,
        code: 'INVALID_OPERATION_RESULT',
        message: 'NewsJack returned a Jack without its saved Post evidence.',
        isRetryable: true,
      })
    }
    return {
      id: structured.post.id,
      storyId: structured.post.story_id,
      platform: structured.post.platform as GeneratedPost['platform'],
      content: structured.jack.text,
      characterCount: structured.jack.character_count,
      slopScore: structured.jack.slop?.score,
      createdAt: new Date().toISOString(),
    }
  }

  async feedback(_params: GenerateFeedbackParams): Promise<GenerationFeedback> {
    throw new NewsjackApiError({
      status: 501,
      code: 'UNSUPPORTED_OPERATION',
      message: 'Generation feedback is not exposed as a hosted Agent Operation.',
      isRetryable: false,
    })
  }
}
