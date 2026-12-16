import { z } from 'zod'
import type { Json } from '@/lib/database.types'

export const DEFAULT_JACK_SETTINGS = {
  temperature: 0.7,
  max_tokens: 1024,
  extra_rules: '',
} as const

export const MAX_EXTRA_RULES_LENGTH = 500

export type JackSettings = {
  temperature: number
  max_tokens: number
  extra_rules: string
}

export const JackSettingsPatchSchema = z
  .object({
    temperature: z.number().finite().min(0).max(1).optional(),
    max_tokens: z.number().int().min(256).max(4096).optional(),
    extra_rules: z.string().max(MAX_EXTRA_RULES_LENGTH).optional(),
  })
  .strict()

export type JackSettingsPatch = z.infer<typeof JackSettingsPatchSchema>

export type JackOverrides = {
  temperature?: number
  maxTokens?: number
  extraRules: string
}

function isJsonObject(value: Json | undefined): value is { [key: string]: Json | undefined } {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function readTemperature(value: Json | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return value >= 0 && value <= 1 ? value : undefined
}

function readMaxTokens(value: Json | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return value >= 256 && value <= 4096 ? Math.floor(value) : undefined
}

function readExtraRules(value: Json | undefined): string {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, MAX_EXTRA_RULES_LENGTH)
}

/** Read each supported override independently from an untrusted jsonb value. */
export function readJackOverrides(value: Json | undefined): JackOverrides {
  if (!isJsonObject(value)) return { extraRules: '' }
  return {
    temperature: readTemperature(value.temperature),
    maxTokens: readMaxTokens(value.max_tokens),
    extraRules: readExtraRules(value.extra_rules),
  }
}

/** Convert the untrusted jsonb value into the complete settings shown to users. */
export function readJackSettings(value: Json | undefined): JackSettings {
  const overrides = readJackOverrides(value)
  return {
    temperature: overrides.temperature ?? DEFAULT_JACK_SETTINGS.temperature,
    max_tokens: overrides.maxTokens ?? DEFAULT_JACK_SETTINGS.max_tokens,
    extra_rules: overrides.extraRules,
  }
}

export function mergeJackSettings(
  stored: Json | undefined,
  patch: JackSettingsPatch
): JackSettings {
  return { ...readJackSettings(stored), ...patch }
}

export function presentJackSettings(settings: JackSettings) {
  return { ...settings, model: 'managed' as const }
}
