import { safeRedirect } from '@/lib/safe-redirect'
import type { ModelContextTool, ToolInput } from '../model-context'

export const SIGNUP_PATH = '/signup'

/**
 * The page the user lands on. The sign-up form honours `?redirect=` so a deep
 * link survives the detour; anything that is not a rooted in-app path falls
 * back to the dashboard, the same rule the form itself applies.
 */
export function signupPathFor(input: ToolInput): string {
  const requested = typeof input.redirect === 'string' ? input.redirect.trim() : ''
  if (!requested) return SIGNUP_PATH
  return `${SIGNUP_PATH}?${new URLSearchParams({ redirect: safeRedirect(requested) })}`
}

/**
 * `start_free_plan`: take a signed-out visitor to the free sign-up.
 *
 * It opens the form; the person types their email and the code they are sent.
 * There is no card step on the free plan, nothing is created until they do
 * that, and nothing is published or sent from anyone's account. It is still
 * marked consequential: it moves the person off the page they were reading
 * and towards creating an account, which is theirs to confirm.
 */
export function startFreePlanTool(navigate: (path: string) => void): ModelContextTool {
  return {
    name: 'start_free_plan',
    title: 'Start the free plan',
    description:
      'Open the NewsJack free sign-up: £0, one Jack a day on one industry, no card, no end date. Takes the user to the sign-up form, where they enter their email and a one-time code themselves. Creates nothing until they do, publishes nothing, and sends nothing on anyone’s behalf.',
    inputSchema: {
      type: 'object',
      properties: {
        redirect: {
          type: 'string',
          description:
            'An in-app path to land on after sign-up, e.g. /dashboard/stories. Optional.',
        },
      },
    },
    annotations: { readOnlyHint: false, untrustedContentHint: false, consequentialHint: true },
    execute: async (input) => {
      const path = signupPathFor(input)
      navigate(path)
      return {
        opened: path,
        plan: { name: 'Free', pricePerMonth: 0, currency: 'GBP', card: 'none' },
        next: 'The user enters their email on the form and confirms the code sent to it. Nothing else happens until they do.',
      }
    },
  }
}
