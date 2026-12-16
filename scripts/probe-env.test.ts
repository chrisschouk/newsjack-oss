import { describe, it, expect } from 'vitest'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadProbeEnvironment } from './probe-env.mjs'

function withRoot(files: Record<string, string>, run: (root: string) => void) {
  const root = mkdtempSync(join(tmpdir(), 'newsjack-probe-'))
  try {
    for (const [name, body] of Object.entries(files)) writeFileSync(join(root, name), body)
    run(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

describe('probe environment', () => {
  it('loads one project env and only the permitted machine credential without overriding explicit env', () => {
    withRoot(
      {
        '.env': 'SUPABASE_URL=https://project.example\nSUPABASE_SERVICE_ROLE_KEY=project-key\n',
        'machine.env': 'SUPABASE_ACCESS_TOKEN=management-key\nSUPABASE_URL=https://wrong.example\n',
      },
      (root) => {
        const env: Record<string, string> = { SUPABASE_SERVICE_ROLE_KEY: 'explicit-key' }
        loadProbeEnvironment({
          root,
          machineFile: join(root, 'machine.env'),
          env,
          projectHost: 'project.example',
        })
        expect(env).toEqual({
          SUPABASE_URL: 'https://project.example',
          SUPABASE_SERVICE_ROLE_KEY: 'explicit-key',
          SUPABASE_ACCESS_TOKEN: 'management-key',
        })
      }
    )
  })

  it("replaces a sibling project's database credentials with this project's, as a set", () => {
    withRoot(
      {
        '.env':
          'NEXT_PUBLIC_SUPABASE_URL=https://project.example\nSUPABASE_SERVICE_ROLE_KEY=project-key\nOTHER=kept\n',
      },
      (root) => {
        const warnings: string[] = []
        const env: Record<string, string> = {
          NEXT_PUBLIC_SUPABASE_URL: 'https://sibling.example',
          SUPABASE_URL: 'https://sibling.example',
          SUPABASE_SERVICE_ROLE_KEY: 'sibling-key',
          NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sibling-anon',
          UNRELATED: 'stays',
        }
        loadProbeEnvironment({
          root,
          machineFile: join(root, 'absent.env'),
          env,
          projectHost: 'project.example',
          warn: (m: string) => warnings.push(m),
        })
        expect(env).toEqual({
          NEXT_PUBLIC_SUPABASE_URL: 'https://project.example',
          SUPABASE_SERVICE_ROLE_KEY: 'project-key',
          OTHER: 'kept',
          UNRELATED: 'stays',
        })
        expect(warnings).toHaveLength(1)
      }
    )
  })

  it("removes a sibling project's database credentials when .env cannot supply this project's", () => {
    withRoot({ '.env': 'OTHER=kept\n' }, (root) => {
      const warnings: string[] = []
      const env: Record<string, string> = {
        SUPABASE_URL: 'https://sibling.example',
        SUPABASE_SERVICE_ROLE_KEY: 'sibling-key',
      }
      loadProbeEnvironment({
        root,
        machineFile: join(root, 'absent.env'),
        env,
        projectHost: 'project.example',
        warn: (m: string) => warnings.push(m),
      })
      expect(env).toEqual({ OTHER: 'kept' })
      expect(warnings[0]).toMatch(/report unknown/)
    })
  })
})

describe('probe environment host checks', () => {
  it('treats a second, mismatched URL and an unparsable URL as pointing elsewhere', () => {
    withRoot(
      {
        '.env':
          'NEXT_PUBLIC_SUPABASE_URL=https://project.example\nSUPABASE_URL=https://project.example\n',
      },
      (root) => {
        const masked: Record<string, string> = {
          NEXT_PUBLIC_SUPABASE_URL: 'https://project.example',
          SUPABASE_URL: 'https://sibling.example',
        }
        loadProbeEnvironment({
          root,
          machineFile: join(root, 'absent.env'),
          env: masked,
          projectHost: 'project.example',
          warn: () => {},
        })
        expect(masked.SUPABASE_URL).toBe('https://project.example')

        const broken: Record<string, string> = { SUPABASE_URL: 'not a url' }
        loadProbeEnvironment({
          root,
          machineFile: join(root, 'absent.env'),
          env: broken,
          projectHost: 'project.example',
          warn: () => {},
        })
        expect(broken.SUPABASE_URL).toBe('https://project.example')
      }
    )
  })

  it('keeps an explicitly empty SUPABASE_ACCESS_TOKEN rather than reading the machine file', () => {
    withRoot({ '.env': '', 'machine.env': 'SUPABASE_ACCESS_TOKEN=management-key\n' }, (root) => {
      const env: Record<string, string> = { SUPABASE_ACCESS_TOKEN: '' }
      loadProbeEnvironment({ root, machineFile: join(root, 'machine.env'), env })
      expect(env.SUPABASE_ACCESS_TOKEN).toBe('')
    })
  })
})
