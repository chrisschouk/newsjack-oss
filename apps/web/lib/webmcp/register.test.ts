import { describe, expect, it, vi } from 'vitest'
import type { ModelContext, ModelContextTool } from './model-context'
import { getModelContext } from './model-context'
import { registerTools } from './register'

function tool(name: string): ModelContextTool {
  return {
    name,
    description: `Tool ${name}`,
    inputSchema: { type: 'object', properties: {} },
    execute: async () => name,
  }
}

function fakeContext(registerTool: ModelContext['registerTool']): ModelContext {
  return { registerTool, getTools: async () => [] } as unknown as ModelContext
}

describe('registerTools', () => {
  it('registers every tool against the one signal, so aborting it unregisters them all', async () => {
    const registerTool = vi.fn().mockResolvedValue(undefined)
    const controller = new AbortController()

    const names = await registerTools(
      fakeContext(registerTool),
      [tool('a'), tool('b')],
      controller.signal
    )

    expect(names).toEqual(['a', 'b'])
    for (const [, options] of registerTool.mock.calls) {
      expect(options.signal).toBe(controller.signal)
      // The spec default is same-origin only. Passing exposedTo would open the
      // tools to another origin; sibling brands must never get that.
      expect(options).not.toHaveProperty('exposedTo')
    }
  })

  it('keeps going past a tool the browser refuses', async () => {
    const registerTool = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new DOMException('taken', 'InvalidStateError'))
      .mockResolvedValueOnce(undefined)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const names = await registerTools(
      fakeContext(registerTool),
      [tool('a'), tool('dup'), tool('c')],
      new AbortController().signal
    )

    expect(names).toEqual(['a', 'c'])
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })

  it('stops quietly when the signal aborts mid-registration', async () => {
    const controller = new AbortController()
    const registerTool = vi.fn().mockImplementation(async () => {
      controller.abort()
      throw new DOMException('aborted', 'AbortError')
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const names = await registerTools(
      fakeContext(registerTool),
      [tool('a'), tool('b')],
      controller.signal
    )

    expect(names).toEqual([])
    expect(registerTool).toHaveBeenCalledTimes(1)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })
})

describe('getModelContext', () => {
  it('is null where there is no document, which is every server render', () => {
    expect(getModelContext()).toBeNull()
  })
})
