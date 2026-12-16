import type { ModelContext, ModelContextTool } from './model-context'

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

/**
 * Register a set of tools, tied to one AbortSignal.
 *
 * Tools go in one at a time so a bad definition (a name Chrome refuses, a
 * schema that will not serialise, a name already taken by another component)
 * costs that tool and not the rest. The spec rejects the pending promise with
 * the abort reason if the signal fires mid-registration; that is a component
 * unmounting, not a fault, so it ends the loop quietly.
 *
 * Returns the names that registered, which is what the tests check and what a
 * debug session wants to see.
 */
export async function registerTools(
  context: ModelContext,
  tools: readonly ModelContextTool[],
  signal: AbortSignal
): Promise<string[]> {
  const registered: string[] = []
  for (const tool of tools) {
    if (signal.aborted) break
    try {
      await context.registerTool(tool, { signal })
      registered.push(tool.name)
    } catch (error) {
      if (isAbort(error) || signal.aborted) break
      console.warn(`[webmcp] could not register ${tool.name}:`, error)
    }
  }
  return registered
}
