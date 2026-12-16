import { createClient } from '@/lib/supabase/server'
import {
  JackSettingsPatchSchema,
  mergeJackSettings,
  presentJackSettings,
  readJackSettings,
} from '@/lib/jack-settings'
import { NextResponse } from 'next/server'

/**
 * GET /api/settings/generation — return the user's generation config.
 * Stored as a JSONB column on the voice_profiles table.
 */
export async function GET() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const { data: profile, error } = await supabase
      .from('voice_profiles')
      .select('generation')
      .eq('user_id', user.id)
      .eq('is_default', true)
      .maybeSingle()

    if (error) {
      console.error('Error reading generation config:', error)
      return NextResponse.json({ error: 'Failed to read generation config' }, { status: 500 })
    }

    const config = presentJackSettings(readJackSettings(profile?.generation))

    return NextResponse.json({ config })
  } catch (err) {
    console.error('Generation config GET error:', err)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}

/**
 * POST /api/settings/generation — update the user's generation config.
 * Accepts any subset of temperature, max_tokens, extra_rules.
 * Missing fields are preserved from the existing config or defaults.
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
    }

    const parsed = JackSettingsPatchSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid Jack settings', issues: parsed.error.flatten().fieldErrors },
        { status: 400 }
      )
    }
    const body = parsed.data

    // Ensure a voice profile exists
    const { data: existing } = await supabase
      .from('voice_profiles')
      .select('id, generation')
      .eq('user_id', user.id)
      .eq('is_default', true)
      .maybeSingle()

    if (!existing) {
      const defaultConfig = mergeJackSettings(undefined, body)

      const { data: created, error } = await supabase
        .from('voice_profiles')
        .insert({
          user_id: user.id,
          name: 'My voice',
          generation: defaultConfig,
          is_default: true,
        })
        .select('generation')
        .single()

      if (error) {
        console.error('Error creating voice profile with config:', error)
        return NextResponse.json({ error: 'Failed to save generation config' }, { status: 500 })
      }

      return NextResponse.json({
        config: presentJackSettings(readJackSettings(created?.generation)),
        success: true,
      })
    }

    // Merge with existing config
    const merged = mergeJackSettings(existing.generation, body)

    const { data: updated, error } = await supabase
      .from('voice_profiles')
      .update({ generation: merged, updated_at: new Date().toISOString() })
      .eq('id', existing.id)
      .select('generation')
      .single()

    if (error) {
      console.error('Error updating generation config:', error)
      return NextResponse.json({ error: 'Failed to save generation config' }, { status: 500 })
    }

    return NextResponse.json({
      config: presentJackSettings(readJackSettings(updated?.generation)),
      success: true,
    })
  } catch (err) {
    console.error('Generation config POST error:', err)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
