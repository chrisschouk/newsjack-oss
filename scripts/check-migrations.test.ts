import { describe, it, expect } from 'vitest'
// @ts-expect-error -- plain .mjs script, no type declarations
import { expectedObjects, localMigrations, migrationReport } from './check-migrations.mjs'

/**
 * Guards the schema half of the drift check.
 *
 * The parser is regex over SQL, so the risk runs both ways: miss an object and
 * a real gap goes unreported (which is how the missing voice_profiles.generation
 * column survived), invent one and a daily CI job cries wolf until people mute
 * it. These cases pin both edges — the shapes the repo's migrations actually
 * use, and the shapes that must never be mistaken for a real object.
 */

function parse(sql: string) {
  // expectedObjects reads from disk, so the fixture goes through a temp file.
  const { writeFileSync, mkdtempSync } = require('node:fs') as typeof import('node:fs')
  const { join } = require('node:path') as typeof import('node:path')
  const { tmpdir } = require('node:os') as typeof import('node:os')
  const dir = mkdtempSync(join(tmpdir(), 'njmig-'))
  const path = join(dir, '20260101000000_fixture.sql')
  writeFileSync(path, sql)
  return expectedObjects([{ file: '20260101000000_fixture.sql', path }])
}

describe('expectedObjects', () => {
  it('finds created tables, added columns and functions', () => {
    const { tables, columns, functions } = parse(`
      create table if not exists public.widgets (id uuid primary key);
      alter table public.voice_profiles
        add column if not exists generation jsonb not null default '{}'::jsonb;
      create or replace function public.nj_get_generation_config(p_key_hash text)
      returns jsonb language plpgsql as $$ begin return null; end; $$;
    `)

    expect([...tables.keys()]).toContain('widgets')
    expect([...columns.keys()]).toContain('voice_profiles.generation')
    expect([...functions.keys()]).toContain('nj_get_generation_config')
  })

  it('attributes several columns in one alter to the right table', () => {
    const { columns } = parse(`
      alter table public.generated_content
        add column if not exists title text,
        add column if not exists scheduled_for timestamptz,
        add column if not exists status text not null default 'draft';
      alter table public.daily_usage
        add column if not exists refines_used integer not null default 0;
    `)

    expect([...columns.keys()].sort()).toEqual([
      'daily_usage.refines_used',
      'generated_content.scheduled_for',
      'generated_content.status',
      'generated_content.title',
    ])
  })

  it('ignores objects that only appear in comments', () => {
    const { tables, columns } = parse(`
      -- create table public.imaginary (id uuid);
      -- alter table public.profiles add column if not exists ghost text;
      /* create table public.also_imaginary (id uuid); */
      create table public.real_one (id uuid);
    `)

    expect([...tables.keys()]).toEqual(['real_one'])
    expect(columns.size).toBe(0)
  })

  it('ignores alter statements inside a function body', () => {
    // A security-definer body can contain its own DDL against a temp or
    // conditional table. Treating that as a promise the migration makes about
    // the live schema would report a permanent false gap.
    const { columns } = parse(`
      create or replace function public.f() returns void language plpgsql as $$
      begin
        alter table public.scratch add column if not exists never_real text;
      end;
      $$;
    `)

    expect(columns.size).toBe(0)
  })

  it('reads the repo migrations and finds the objects the app depends on', () => {
    const { tables, columns, functions } = expectedObjects(localMigrations())

    // The exact objects whose absence caused the 31 Aug voice outage.
    expect([...columns.keys()]).toContain('voice_profiles.generation')
    expect([...functions.keys()]).toContain('nj_save_generation_config')
    // A representative table, column and function from elsewhere, so a parser
    // change that quietly stops matching a whole category fails here.
    expect([...tables.keys()]).toContain('social_accounts')
    expect([...columns.keys()]).toContain('user_industries.focus')
    expect([...functions.keys()]).toContain('verify_mcp_token')
  })
})

describe('migrationReport', () => {
  it('separates applied migrations from local migrations still awaiting deployment', () => {
    const local = [
      { version: '20260101', file: '20260101_first.sql' },
      { version: '20260102', file: '20260102_second.sql' },
    ]
    const remote = [{ version: '20260101', name: 'first' }]

    const report = migrationReport(local, remote)

    expect(report.applied.map((migration: { version: string }) => migration.version)).toEqual([
      '20260101',
    ])
    expect(report.unapplied.map((migration: { version: string }) => migration.version)).toEqual([
      '20260102',
    ])
    expect(report.untracked).toEqual([])
    expect(report.inSync).toBe(false)
  })
})
