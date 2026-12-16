// Shared between the settings server actions and the settings UI.
//
// Deliberately not in actions.ts: that file is `'use server'`, and Next only
// allows async functions to be exported from a server-action module, so a plain
// constant there fails the build (tsc does not catch it, only `next build` does).
export const MAX_FOCUS_LENGTH = 500
