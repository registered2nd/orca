import { describe, expect, it, vi } from 'vitest'
import { agentHookRuntimeDeps } from '../../../agent-hooks/runtime/agent-hook-runtime-deps'
import { AgentHookServer } from '../../../agent-hooks/server/agent-hook-server'
import {
  setupTerminals,
  WORKTREE_ID
} from '../../terminal/layout/orca-runtime-layout-owner-start-fixture'

type Retired = { sessionId: string; savedRecord?: { capturedAt: number; updatedAt: number } }

/** One tab whose pane runs a Claude conversation main holds a resume record of, as the window
 *  records it for every live agent pane. */
async function agentTab() {
  const server = new AgentHookServer()
  const deps = agentHookRuntimeDeps(server, { read: () => ({ kind: 'unobserved' }) }, () => ({}))
  const retireUserClosedPaneResume = vi.fn(deps.retireUserClosedPaneResume)
  const { runtime, terminals, showInWindow } = await setupTerminals(1, {
    ...deps,
    retireUserClosedPaneResume
  })
  const terminal = terminals[0]!
  const tabId = terminal.tabId!
  await showInWindow(tabId)
  const paneKey = terminal.paneKey!
  const record = {
    paneKey,
    tabId,
    worktreeId: WORKTREE_ID,
    agent: 'claude' as const,
    providerSession: { key: 'session_id' as const, id: 'closed-conversation' },
    prompt: 'worker brief',
    state: 'working' as const,
    origin: 'live' as const,
    capturedAt: 1_000,
    updatedAt: 1_000
  }
  const recorded = await runtime.parts.layout.applyLayoutCommand({
    type: 'sleep',
    workspace: WORKTREE_ID,
    tabId,
    paneKeys: [paneKey],
    records: [record],
    recordOnly: true
  })
  expect(recorded).toMatchObject({ ok: true })
  // What every live window hears: the conversation it must no longer resume, and its own copy.
  const retired = new Map<string, Retired>()
  server.setPaneStatusClearListener((event) => {
    if (!('refusedResume' in event) || !event.refusedResume) {
      return
    }
    const refused = event.refusedResume
    retired.set(event.paneKey, {
      sessionId: refused.providerSession.id,
      ...(refused.expectedSavedRecord
        ? {
            savedRecord: {
              capturedAt: refused.expectedSavedRecord.capturedAt,
              updatedAt: refused.expectedSavedRecord.updatedAt
            }
          }
        : {})
    })
  })
  return { runtime, terminal, tabId, paneKey, retired, retireUserClosedPaneResume }
}

const RETIRED_WITH_ITS_RECORD: Retired = {
  sessionId: 'closed-conversation',
  savedRecord: { capturedAt: 1_000, updatedAt: 1_000 }
}

describe("a user's tab close retires its panes' conversations in every window", () => {
  it('from the CLI, which closes through main alone', async () => {
    const { runtime, terminal, paneKey, retired } = await agentTab()
    await runtime.parts.tabClose.closeTerminalTab(terminal.handle)
    expect(retired).toEqual(new Map([[paneKey, RETIRED_WITH_ITS_RECORD]]))
  })

  it('from the desktop window', async () => {
    const { runtime, tabId, paneKey, retired } = await agentTab()
    const close = await runtime.parts.layout.applyLayoutCommand({
      type: 'closeTabs',
      workspace: WORKTREE_ID,
      tabIds: [tabId],
      recordClose: 'user'
    })
    expect(close).toMatchObject({ ok: true })
    expect(retired).toEqual(new Map([[paneKey, RETIRED_WITH_ITS_RECORD]]))
  })

  it('but not on a cleanup close, which ends no conversation of the user', async () => {
    const { runtime, tabId, retired, retireUserClosedPaneResume } = await agentTab()
    const close = await runtime.parts.layout.applyLayoutCommand({
      type: 'closeTabs',
      workspace: WORKTREE_ID,
      tabIds: [tabId],
      recordClose: 'cleanup'
    })
    expect(close).toMatchObject({ ok: true })
    expect(retireUserClosedPaneResume).not.toHaveBeenCalled()
    expect(retired.size).toBe(0)
  })

  it('nor on a pinned tab the close refused', async () => {
    const { runtime, tabId, retired, retireUserClosedPaneResume } = await agentTab()
    const pinned = await runtime.parts.layout.applyLayoutCommand({
      type: 'setTabProps',
      workspace: WORKTREE_ID,
      tabId,
      isPinned: true
    })
    expect(pinned).toMatchObject({ ok: true })
    await runtime.parts.layout
      .applyLayoutCommand({
        type: 'closeTabs',
        workspace: WORKTREE_ID,
        tabIds: [tabId],
        recordClose: 'user',
        refusePinned: true
      })
      .catch(() => undefined)
    expect(retireUserClosedPaneResume).not.toHaveBeenCalled()
    expect(retired.size).toBe(0)
  })
})
