import { describe, expect, it } from 'vitest'
import { initialPostWorkspace, postWorkspaceReducer } from './post-workspace'

describe('Post Workspace', () => {
  it('drops the current Jack when its platform changes', () => {
    const state = {
      ...initialPostWorkspace(),
      jack: 'A Jack',
      post: { id: 'p1', refineCount: 0, canRevert: false },
    }
    const next = postWorkspaceReducer(state, { type: 'choose_platform', platform: 'linkedin' })
    expect(next).toMatchObject({ platform: 'linkedin', jack: null, post: null })
  })

  it('keeps the saved Post identity through edits and refinements', () => {
    const generated = postWorkspaceReducer(initialPostWorkspace(), {
      type: 'complete_generation',
      result: {
        content: 'First Jack',
        contentId: 'post-1',
        usage: { used: 1, limit: 3 },
      },
    })
    const edited = postWorkspaceReducer(generated, {
      type: 'change_post',
      content: 'Edited Jack',
      refineCount: 2,
      canRevert: true,
    })
    expect(edited).toMatchObject({
      jack: 'Edited Jack',
      post: { id: 'post-1', refineCount: 2, canRevert: true },
    })
  })

  it('marks controls dirty only when a Jack is already visible', () => {
    const empty = initialPostWorkspace()
    expect(
      postWorkspaceReducer(empty, { type: 'change_controls', controls: empty.controls })
        .dialsChanged
    ).toBe(false)

    const withJack = { ...empty, jack: 'Current Jack' }
    expect(
      postWorkspaceReducer(withJack, { type: 'change_controls', controls: empty.controls })
        .dialsChanged
    ).toBe(true)
  })
})
