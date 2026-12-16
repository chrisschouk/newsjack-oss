import { NextResponse } from 'next/server'

/**
 * The old route called an endpoint TAP does not expose, then reported a deep
 * link as a successful export. Keep the boundary explicit until contact import
 * has a real TAP acknowledgement contract.
 */
export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'TAP media-contact import is unavailable. No campaign or contact was changed.',
    },
    { status: 501 }
  )
}
