// An unmounted pane no watcher holds still belongs to its tab; main keeps it only while main runs its PTY.
import { afterEach, describe, expect, it } from 'vitest'
import type {
  RuntimeMountedLeaf,
  RuntimeRendererSyncWindowGraph,
  RuntimeSyncedLeaf
} from '../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../shared/workspace-layout/layout-owner-switch'
import { toRemoteRuntimePtyId } from '../../../../shared/remote-runtime/remote-runtime-pty-id'
import type { AppState } from '../../store/types'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'
import { makeState } from './testing/sync-runtime-graph-test-harness'
import {
  bufferPreHandlerPtyExit,
  clearPreHandlerPtyState
} from '@/components/terminal-pane/pty-transport/delivery/pty-pre-handler-buffer'
import { parkedWatchersByTabId } from '@/components/terminal-pane/parking/output-watchers/terminal-parked-watcher-registry'
import { appendParkedTerminalTabsToGraph } from './parked-terminal-tab-publication'

const LEAF = '22222222-2222-4222-8222-222222222222'
const PARKED_PTY = 'wt-1::/tmp/wt@@parked-pty'
const REMOTE_PTY = toRemoteRuntimePtyId('remote-handle', 'env-1')
const TAB_ID = 'parked-tab-1'

function parkedState(ptyId = PARKED_PTY): AppState {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the publication reads only these tab fields.
  const tab = {
    id: TAB_ID,
    ptyId,
    worktreeId: 'wt-1',
    title: 'agent',
    customTitle: null,
    color: null,
    sortOrder: 0,
    createdAt: 1
  } as TerminalTab
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a single-leaf saved layout, as parking leaves it.
  const terminalLayoutsByTabId = {
    [TAB_ID]: {
      root: { type: 'leaf', leafId: LEAF },
      activeLeafId: LEAF,
      expandedLeafId: null,
      ptyIdsByLeafId: { [LEAF]: ptyId }
    }
  } as unknown as AppState['terminalLayoutsByTabId']
  return makeState({ tabsByWorktree: { 'wt-1': [tab] }, terminalLayoutsByTabId })
}

/** Installs the registry state the park wiring leaves behind on unmount. */
function installParkedWatcher(ptyId: string): void {
  parkedWatchersByTabId.set(TAB_ID, {
    worktreeId: 'wt-1',
    tabPtyId: ptyId,
    paneIdByPtyId: new Map([[ptyId, 1]]),
    disposersByPtyId: new Map([[ptyId, () => {}]])
  })
}

afterEach(() => {
  parkedWatchersByTabId.clear()
  clearPreHandlerPtyState(PARKED_PTY)
})

function publish(state: AppState): RuntimeRendererSyncWindowGraph {
  const graph: RuntimeRendererSyncWindowGraph = { tabs: [], leaves: [], rendererGeneration: 'r' }
  appendParkedTerminalTabsToGraph(graph, state, new Set(), false)
  return graph
}

/** With the switch on, main lists this app's panes and the window reports only what it shows or parks. */
function reportedPanes(
  graph: RuntimeRendererSyncWindowGraph
): (RuntimeSyncedLeaf | RuntimeMountedLeaf)[] {
  return ORCA_LAYOUT_OWNER_IS_MAIN ? (graph.mountedLeaves ?? []) : graph.leaves
}

describe('appendParkedTerminalTabsToGraph unwatched panes', () => {
  it('reports a watched parked pane without the unwatched flag', () => {
    installParkedWatcher(PARKED_PTY)

    const graph = publish(parkedState())

    expect(reportedPanes(graph)).toContainEqual(
      expect.objectContaining({ tabId: TAB_ID, leafId: LEAF, parked: true })
    )
    expect(reportedPanes(graph)).not.toContainEqual(expect.objectContaining({ unwatched: true }))
  })

  it('publishes an unmounted pane no watcher holds as unwatched, so main can keep its live PTY', () => {
    const graph = publish(parkedState())

    if (ORCA_LAYOUT_OWNER_IS_MAIN) {
      // Main lists this app's panes itself; the window reports only what it parks with a watcher.
      expect(reportedPanes(graph)).not.toContainEqual(expect.objectContaining({ tabId: TAB_ID }))
      return
    }
    expect(graph.leaves).toContainEqual(
      expect.objectContaining({
        tabId: TAB_ID,
        leafId: LEAF,
        ptyId: PARKED_PTY,
        parked: true,
        unwatched: true
      })
    )
    expect(graph.tabs).toContainEqual(
      expect.objectContaining({ tabId: TAB_ID, activeLeafId: LEAF })
    )
  })

  it('drops an unwatched pane whose PTY exit is buffered', () => {
    bufferPreHandlerPtyExit(PARKED_PTY, 0)

    const graph = publish(parkedState())

    expect(reportedPanes(graph)).not.toContainEqual(expect.objectContaining({ tabId: TAB_ID }))
    expect(graph.tabs).toEqual([])
  })

  it("leaves a paired host's unwatched PTY out", () => {
    const graph = publish(parkedState(REMOTE_PTY))

    expect(reportedPanes(graph)).not.toContainEqual(expect.objectContaining({ tabId: TAB_ID }))
    expect(graph.tabs).toEqual([])
  })
})
