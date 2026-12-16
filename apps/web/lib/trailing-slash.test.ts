import { describe, expect, it } from 'vitest'
import { trailingSlashRedirect } from './trailing-slash'

describe('trailingSlashRedirect', () => {
  it('strips the slash from a page path', () => {
    expect(trailingSlashRedirect('/pricing/')).toBe('/pricing')
    expect(trailingSlashRedirect('/newsjacking/record-labels/')).toBe('/newsjacking/record-labels')
    expect(trailingSlashRedirect('/roast//')).toBe('/roast')
  })

  it('leaves the root and slashless paths alone', () => {
    expect(trailingSlashRedirect('/')).toBeNull()
    expect(trailingSlashRedirect('/pricing')).toBeNull()
  })

  it('keeps the slash where clients send it on purpose', () => {
    expect(trailingSlashRedirect('/ingest/e/')).toBeNull()
    expect(trailingSlashRedirect('/api/mcp/')).toBeNull()
    expect(trailingSlashRedirect('/.well-known/mcp/')).toBeNull()
  })
})
