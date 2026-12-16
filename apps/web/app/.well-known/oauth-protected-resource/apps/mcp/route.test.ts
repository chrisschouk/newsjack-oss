import { describe, expect, it } from 'vitest'
import { GET as getAppResource } from './route'
import { GET as getRootResource } from '@/app/.well-known/oauth-protected-resource/route'

/**
 * The `resource` a host sends must equal the MCP URL it is connected to. The
 * app surface and the documented API are different URLs, so they need different
 * metadata, and each must keep declaring its own.
 */

describe('app surface protected resource metadata', () => {
  it('declares the app surface URL, matching the endpoint a host holds', async () => {
    const body = await (await getAppResource()).json()
    expect(body.resource).toBe('https://newsjack.cc/apps/mcp')
  })

  it('keeps the same authorization server as the root document', async () => {
    const app = await (await getAppResource()).json()
    const root = await (await getRootResource()).json()
    expect(app.authorization_servers).toEqual(root.authorization_servers)
    expect(app.scopes_supported).toEqual(root.scopes_supported)
  })

  it('leaves the root document declaring the API, so existing clients are untouched', async () => {
    const root = await (await getRootResource()).json()
    expect(root.resource).toBe('https://newsjack.cc/api')
  })

  it('does not declare the API resource on the app document', async () => {
    const body = await (await getAppResource()).json()
    expect(body.resource).not.toBe('https://newsjack.cc/api')
  })

  it('is cacheable, since it is public and static', async () => {
    const response = await getAppResource()
    expect(response.headers.get('cache-control')).toContain('max-age=3600')
  })
})
