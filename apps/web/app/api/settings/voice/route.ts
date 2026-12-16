import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { saveVoiceProfileUpdate } from '@/lib/voice-profile-write'

const VOICE_COLUMNS =
  'id, name, tone, sample_posts, avoid_words, allow_em_dashes, allow_emojis, allow_hashtags, sign_off, generation'

export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

    const { data: profile, error } = await supabase
      .from('voice_profiles')
      .select(VOICE_COLUMNS)
      .eq('user_id', user.id)
      .eq('is_default', true)
      .maybeSingle()
    if (error) throw error
    return NextResponse.json({ profile: profile ?? null })
  } catch (error) {
    console.error('Voice profile GET error:', error)
    return NextResponse.json({ error: 'Failed to read voice profile' }, { status: 500 })
  }
}

function writeError(error: unknown) {
  if (error instanceof z.ZodError) {
    return NextResponse.json(
      { error: error.issues[0]?.message ?? 'Invalid request' },
      { status: 400 }
    )
  }
  console.error('Voice profile POST error:', error)
  return NextResponse.json({ error: 'Failed to save voice profile' }, { status: 500 })
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

    const profile = await saveVoiceProfileUpdate(supabase, user.id, await request.json())
    return NextResponse.json({ profile, success: true })
  } catch (error) {
    return writeError(error)
  }
}
