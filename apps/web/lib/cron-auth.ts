import { NextResponse } from 'next/server'

type CronEnvironment = {
  CRON_SECRET?: string
  [key: string]: string | undefined
}

/** Fail-closed authentication for service-role routes. */
export function requireCronAuth(
  request: Pick<Request, 'headers'>,
  environment: CronEnvironment = process.env
): NextResponse | null {
  const secret = environment.CRON_SECRET?.trim()

  if (!secret) {
    console.error('[cron-auth] CRON_SECRET is not configured')
    return NextResponse.json({ error: 'Cron authentication is not configured.' }, { status: 503 })
  }

  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })
  }

  return null
}
