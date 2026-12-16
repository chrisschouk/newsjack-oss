import { describe, it, expect } from 'vitest'
import { GET as getApiCatalog } from '../app/.well-known/api-catalog/route'
import { GET as getOAuthServer } from '../app/.well-known/oauth-authorization-server/route'
import { GET as getOAuthProtectedResource } from '../app/.well-known/oauth-protected-resource/route'
import { GET as getMcpServerCard } from '../app/.well-known/mcp/server-card.json/route'
import { GET as getAgentSkills } from '../app/.well-known/agent-skills/index.json/route'
import { GET as getHealth } from '../app/api/health/route'
import { GET as getOpenApi } from '../app/api/openapi.json/route'
import { GET as getRobots } from '../app/robots.txt/route'
import { GET as getAiPlugin } from '../app/.well-known/ai-plugin.json/route'
import { GET as getLlmsFull } from '../app/llms-full.txt/route'
import { GET as getSecurityTxt } from '../app/.well-known/security.txt/route'

describe('Agent Readiness & Discovery Endpoints', () => {
  it('serves /.well-known/api-catalog in application/linkset+json format', async () => {
    const response = await getApiCatalog()
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('application/linkset+json')
    const json = await response.json()
    expect(json.linkset).toBeDefined()
    expect(Array.isArray(json.linkset)).toBe(true)
    expect(json.linkset[0].anchor).toBe('https://newsjack.cc/api')
  })

  it('serves /.well-known/oauth-authorization-server with agent_auth block', async () => {
    const response = await getOAuthServer()
    expect(response.status).toBe(200)
    const json = await response.json()
    expect(json.issuer).toBe('https://newsjack.cc')
    expect(json.agent_auth).toBeDefined()
    expect(json.agent_auth.register_uri).toBe('https://newsjack.cc/api/auth/agent-register')
    expect(json.agent_auth.supported_credential_types).toContain('api_key')
  })

  it('serves /.well-known/oauth-protected-resource', async () => {
    const response = await getOAuthProtectedResource()
    expect(response.status).toBe(200)
    const json = await response.json()
    expect(json.resource).toBe('https://newsjack.cc/api')
    expect(json.authorization_servers).toContain('https://newsjack.cc')
  })

  it('serves /.well-known/mcp/server-card.json (SEP-1649)', async () => {
    const response = await getMcpServerCard()
    expect(response.status).toBe(200)
    const json = await response.json()
    expect(json.$schema).toContain('server-card.json')
    expect(json.serverInfo.name).toBe('newsjack')
    expect(json.transport.type).toBe('http-jsonrpc')
    expect(json.capabilities).toEqual({ tools: true })
  })

  it('serves /.well-known/agent-skills/index.json', async () => {
    const response = await getAgentSkills()
    expect(response.status).toBe(200)
    const json = await response.json()
    expect(json.$schema).toContain('index.json')
    expect(Array.isArray(json.skills)).toBe(true)
    expect(json.skills.length).toBeGreaterThan(0)
  })

  it('serves /robots.txt with Content-Signal directives', async () => {
    const response = await getRobots()
    expect(response.status).toBe(200)
    const text = await response.text()
    // ai-input=yes is deliberate: the site wants AI answers to ground in and
    // cite it (GEO). Training stays opted out.
    expect(text).toContain('Content-Signal: ai-train=no, search=yes, ai-input=yes')
    expect(text).toContain('Sitemap: https://newsjack.cc/sitemap.xml')
  })

  it('serves /api/health and /api/openapi.json', async () => {
    const healthRes = await getHealth()
    expect(healthRes.status).toBe(200)
    const healthJson = await healthRes.json()
    expect(healthJson.status).toBe('ok')

    const openApiRes = await getOpenApi()
    expect(openApiRes.status).toBe(200)
    const openApiJson = await openApiRes.json()
    expect(openApiJson.openapi).toBe('3.0.3')
    expect(openApiJson.paths['/mcp']).toBeDefined()
    expect(openApiJson.paths['/engine/scan']).toBeUndefined()
    expect(openApiJson['x-agent-operations']).toHaveLength(21)
  })

  it('serves /.well-known/ai-plugin.json for OpenAI / ChatGPT agents', async () => {
    const response = await getAiPlugin()
    expect(response.status).toBe(200)
    const json = await response.json()
    expect(json.schema_version).toBe('v1')
    expect(json.name_for_model).toBe('newsjack')
    expect(json.api.url).toBe('https://newsjack.cc/api/openapi.json')
  })

  it('serves /llms-full.txt with technical specifications', async () => {
    const response = await getLlmsFull()
    expect(response.status).toBe(200)
    const text = await response.text()
    expect(text).toContain('NewsJack: technical and Agent Operations guide')
    expect(text).toContain('"https://newsjack.cc/api/mcp"')
    expect(text).toContain('generate_post_dry_run')
  })

  it('serves /.well-known/security.txt (RFC 9116)', async () => {
    const response = await getSecurityTxt()
    expect(response.status).toBe(200)
    const text = await response.text()
    expect(text).toContain('Contact: mailto:security@newsjack.cc')
    expect(text).toContain('Canonical: https://newsjack.cc/.well-known/security.txt')
  })
})
