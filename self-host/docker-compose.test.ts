import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFAULT_FALLBACK_MODELS } from '../apps/web/lib/ai'

const compose = readFileSync(path.join(__dirname, 'docker-compose.yml'), 'utf8')

describe('docker-compose.yml', () => {
  it('keeps the fallback model when .env leaves OPENROUTER_FALLBACK_MODELS blank', () => {
    const fallback = compose.match(/\$\{OPENROUTER_FALLBACK_MODELS:-([^}]*)\}/)?.[1]
    expect(fallback).toBe(DEFAULT_FALLBACK_MODELS.join(','))
  })
})
