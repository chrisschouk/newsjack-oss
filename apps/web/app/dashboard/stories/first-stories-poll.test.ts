import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  FIRST_STORIES_POLL_MS,
  FIRST_STORIES_WINDOW_MS,
  pollForFirstStories,
} from './first-stories-poll'

describe('pollForFirstStories', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('re-reads every interval and ends once the window has passed', async () => {
    const reload = vi.fn(async () => undefined)
    const onEnd = vi.fn()

    pollForFirstStories(reload, onEnd)
    await vi.advanceTimersByTimeAsync(FIRST_STORIES_POLL_MS - 1)
    expect(reload).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(FIRST_STORIES_WINDOW_MS)
    expect(reload).toHaveBeenCalledTimes(FIRST_STORIES_WINDOW_MS / FIRST_STORIES_POLL_MS)
    expect(onEnd).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(FIRST_STORIES_WINDOW_MS)
    expect(reload).toHaveBeenCalledTimes(FIRST_STORIES_WINDOW_MS / FIRST_STORIES_POLL_MS)
  })

  it('stops for good when stopped, without reporting the window as over', async () => {
    const reload = vi.fn(async () => undefined)
    const onEnd = vi.fn()

    const stop = pollForFirstStories(reload, onEnd)
    await vi.advanceTimersByTimeAsync(FIRST_STORIES_POLL_MS * 2)
    stop()
    await vi.advanceTimersByTimeAsync(FIRST_STORIES_WINDOW_MS)

    expect(reload).toHaveBeenCalledTimes(2)
    expect(onEnd).not.toHaveBeenCalled()
  })

  it('keeps polling through a failed read', async () => {
    const reload = vi.fn(async () => {
      throw new Error('offline')
    })

    pollForFirstStories(reload, () => undefined)
    await vi.advanceTimersByTimeAsync(FIRST_STORIES_POLL_MS * 3)

    expect(reload).toHaveBeenCalledTimes(3)
  })
})
