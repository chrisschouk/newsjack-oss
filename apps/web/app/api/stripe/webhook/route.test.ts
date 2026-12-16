import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type Stripe from 'stripe'

const mocks = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  createClient: vi.fn(),
  trackServer: vi.fn(),
  flushServer: vi.fn(),
}))

vi.mock('@/lib/stripe', () => ({
  stripe: { webhooks: { constructEvent: mocks.constructEvent } },
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }))
vi.mock('@/lib/analytics-server', () => ({
  trackServer: mocks.trackServer,
  flushServer: mocks.flushServer,
}))
vi.mock('resend', () => ({ Resend: class {} }))

import { POST } from './route'

function subscriptionDeleted(): Stripe.Event {
  return {
    id: 'evt_2',
    type: 'customer.subscription.deleted',
    data: { object: { id: 'sub_1', customer: 'cus_1', metadata: { supabase_user_id: 'user-1' } } },
  } as unknown as Stripe.Event
}

function stripeEvent(): Stripe.Event {
  return {
    id: 'evt_1',
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_1',
        metadata: { supabase_user_id: 'user-1', tier: 'creator' },
        subscription: 'sub_1',
      },
    },
  } as unknown as Stripe.Event
}

function webhookRequest() {
  return new NextRequest('https://newsjack.cc/api/stripe/webhook', {
    method: 'POST',
    headers: { 'stripe-signature': 'valid-signature' },
    body: '{}',
  })
}

function supabaseHarness(
  options: {
    claimError?: { code?: string; message: string } | null
    updateError?: { message: string } | null
  } = {}
) {
  const insert = vi.fn().mockResolvedValue({ error: options.claimError ?? null })
  const updateEq = vi.fn().mockResolvedValue({ error: options.updateError ?? null })
  const update = vi.fn(() => ({ eq: updateEq }))
  const deleteEq = vi.fn().mockResolvedValue({ error: null })
  const remove = vi.fn(() => ({ eq: deleteEq }))
  const from = vi.fn((table: string) => {
    if (table === 'processed_webhook_events') return { insert, delete: remove }
    if (table === 'subscriptions') return { update }
    throw new Error(`Unexpected table ${table}`)
  })
  const client = { from }
  mocks.createClient.mockReturnValue(client)
  return { insert, update, delete: remove, deleteEq }
}

beforeEach(() => {
  vi.clearAllMocks()
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test'
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://database.example'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role'
  delete process.env.RESEND_API_KEY
  delete process.env.BILLING_SERVICE_WRITES
  mocks.constructEvent.mockReturnValue(stripeEvent())
  mocks.flushServer.mockResolvedValue(undefined)
})

describe('Stripe webhook claim lifecycle', () => {
  it('uses the unique insert as the concurrency claim', async () => {
    const database = supabaseHarness()
    const response = await POST(webhookRequest())

    expect(response.status).toBe(200)
    expect(database.insert).toHaveBeenCalledWith({
      event_id: 'evt_1',
      event_type: 'checkout.session.completed',
    })
    expect(database.update).toHaveBeenCalled()
    expect(database.delete).not.toHaveBeenCalled()
  })

  it('treats a unique conflict as an already claimed event', async () => {
    const database = supabaseHarness({ claimError: { code: '23505', message: 'duplicate' } })
    const response = await POST(webhookRequest())

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ received: true, duplicate: true })
    expect(database.update).not.toHaveBeenCalled()
  })

  it('fails closed when the idempotency claim cannot be stored', async () => {
    const database = supabaseHarness({ claimError: { code: 'XX000', message: 'database down' } })
    const response = await POST(webhookRequest())

    expect(response.status).toBe(500)
    expect(database.update).not.toHaveBeenCalled()
  })

  it('releases the claim when the subscription update fails so Stripe can retry', async () => {
    const database = supabaseHarness({ updateError: { message: 'write failed' } })
    const response = await POST(webhookRequest())

    expect(response.status).toBe(500)
    expect(database.delete).toHaveBeenCalled()
    expect(database.deleteEq).toHaveBeenCalledWith('event_id', 'evt_1')
  })
})

describe('BILLING_SERVICE_WRITES', () => {
  it('off: a checkout writes the subscription and welcomes the buyer', async () => {
    const database = supabaseHarness()
    const response = await POST(webhookRequest())

    expect(response.status).toBe(200)
    expect(database.update).toHaveBeenCalledWith(expect.objectContaining({ tier: 'creator' }))
    expect(mocks.trackServer).toHaveBeenCalledWith('user-1', 'checkout_completed', {
      tier: 'creator',
      billing: 'monthly',
      event_type: 'checkout.session.completed',
    })
  })

  it('off: a cancellation moves the row to free', async () => {
    mocks.constructEvent.mockReturnValue(subscriptionDeleted())
    const database = supabaseHarness()
    await POST(webhookRequest())

    expect(database.update).toHaveBeenCalledWith(
      expect.objectContaining({ tier: 'free', status: 'cancelled' })
    )
  })

  it('on: a checkout writes no subscription state but still claims and welcomes once', async () => {
    process.env.BILLING_SERVICE_WRITES = '1'
    const database = supabaseHarness()
    const response = await POST(webhookRequest())

    expect(response.status).toBe(200)
    expect(database.update).not.toHaveBeenCalled()
    expect(database.insert).toHaveBeenCalledWith({
      event_id: 'checkout_session:cs_1',
      event_type: 'checkout.fulfilment',
    })
    expect(mocks.trackServer).toHaveBeenCalledTimes(1)
    expect(mocks.trackServer).toHaveBeenCalledWith('user-1', 'checkout_completed', {
      tier: 'creator',
      billing: 'monthly',
      event_type: 'checkout.session.completed',
    })
  })

  it('on: a cancellation writes nothing and still records the event claim', async () => {
    process.env.BILLING_SERVICE_WRITES = '1'
    mocks.constructEvent.mockReturnValue(subscriptionDeleted())
    const database = supabaseHarness()
    const response = await POST(webhookRequest())

    expect(response.status).toBe(200)
    expect(database.update).not.toHaveBeenCalled()
    expect(database.insert).toHaveBeenCalledWith({
      event_id: 'evt_2',
      event_type: 'customer.subscription.deleted',
    })
  })

  it.each(['true', '0', ' 1', 'yes'])('treats %j as off', async (value) => {
    process.env.BILLING_SERVICE_WRITES = value
    const database = supabaseHarness()
    await POST(webhookRequest())

    expect(database.update).toHaveBeenCalled()
  })
})
