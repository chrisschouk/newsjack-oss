import { NextResponse } from 'next/server'

export async function GET() {
  const pluginManifest = {
    schema_version: 'v1',
    name_for_human: 'NewsJack Music PR Engine',
    name_for_model: 'newsjack',
    description_for_human: 'Music-industry Stories, Jacks, Posts and editorial review.',
    description_for_model:
      'Discover and invoke NewsJack hosted Agent Operations for owned Stories, Jacks, Posts, voice settings and editorial review.',
    auth: {
      type: 'user_http',
      authorization_type: 'bearer',
    },
    api: {
      type: 'openapi',
      url: 'https://newsjack.cc/api/openapi.json',
    },
    logo_url: 'https://newsjack.cc/favicon.svg',
    contact_email: 'support@newsjack.cc',
    legal_info_url: 'https://newsjack.cc/terms',
  }

  return NextResponse.json(pluginManifest, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
