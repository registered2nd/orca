import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SleepingAgentSessionRecord } from '../../../../../shared/agent-session/lifecycle/agent-session-resume'

const { launchedPaneKeys, launchSleepingAgentSession } = vi.hoisted(() => {
  const launchedPaneKeys: string[] = []
  return {
    launchedPaneKeys,
    launchSleepingAgentSession: vi.fn((record: { paneKey: string }) => {
      launchedPaneKeys.push(record.paneKey)
      return true
    })
  }
})

vi.mock('@/store/index', async () => {
  const { createTestStore } = await import('@/store/testing/app-store-test-fixture')
  return { useAppStore: createTestStore() }
})
vi.mock('./sleeping-agent-session-launch', () => ({ launchSleepingAgentSession }))

import { useAppStore } from '@/store/index'
import { forgetRefusedPaneResume } from './forget-refused-pane-resume'
import { resumeSleepingAgentSessionsForWorktree } from './resume-sleeping-agent-session'

const WORKSPACE = 'folder:main-closed-tab'
const TAB_ID = 'b13b58e5-3d7b-44a0-8d8f-284b6c8a842a'
const PANE_KEY = `${TAB_ID}:04ae5e4b-b68a-438f-b2f1-d3672b9aae11`
const CAPTURED_AT = 1_797_595_481_532

/** The window's copy of a worker's live record, taken when its first turn began. */
const record: SleepingAgentSessionRecord = {
  paneKey: PANE_KEY,
  tabId: TAB_ID,
  worktreeId: WORKSPACE,
  agent: 'claude',
  providerSession: { key: 'session_id', id: '2bc27bfd-adb8-4c8c-90e7-9988a71133ed' },
  prompt: 'Read the worker brief',
  state: 'working',
  origin: 'live',
  capturedAt: CAPTURED_AT,
  updatedAt: CAPTURED_AT
}

describe('a tab the CLI closed through main, which leaves the window no close marker', () => {
  beforeEach(() => {
    launchedPaneKeys.length = 0
    useAppStore.setState({
      sleepingAgentSessionsByPaneKey: { [PANE_KEY]: record },
      closedTerminalTabTombstonesByTabId: {}
    })
  })

  it("comes back as a new tab on the workspace's next sweep while the window keeps its record", () => {
    expect(resumeSleepingAgentSessionsForWorktree(WORKSPACE)).toBe(1)
    expect(launchedPaneKeys).toEqual([PANE_KEY])
  })

  it("never comes back once main's retirement of the closed tab reached the window", () => {
    // What main sends every window when it commits a user's tab close (closed-tab-resume-every-window.test.ts).
    forgetRefusedPaneResume(useAppStore.getState(), PANE_KEY, {
      agent: 'claude',
      providerSession: record.providerSession,
      expectedSavedRecord: { paneKey: PANE_KEY, capturedAt: CAPTURED_AT, updatedAt: CAPTURED_AT }
    })
    expect(useAppStore.getState().sleepingAgentSessionsByPaneKey[PANE_KEY]).toBeUndefined()
    expect(resumeSleepingAgentSessionsForWorktree(WORKSPACE)).toBe(0)
    expect(launchedPaneKeys).toEqual([])
  })
})
