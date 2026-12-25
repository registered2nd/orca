// An unmounted pane no watcher holds still belongs to its tab; main keeps it only while main runs its PTY.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  RuntimeMountedLeaf,
  RuntimeRendererSyncWindowGraph,
  RuntimeSyncedLeaf
} from '../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { toRemoteRuntimePtyId } from '../../../../shared/remote-runtime/remote-runtime-pty-id'
import type { AppState } from '../../store/types'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'
import {
  bufferPreHandlerPtyExit,
  clearPreHandlerPtyState
} from '@/components/terminal-pane/pty-transport/delivery/pty-pre-handler-buffer'
import { parkedWatchersByTabId } from '@/components/terminal-pane/parking/output-watchers/terminal-parked-watcher-registry'
import { appendParkedTerminalTabsToGraph } from './parked-terminal-tab-publication'
import type * as MainOwnedTerminalList from './main-owned-terminal-list'

// Main lists a workspace it resolves as this app's; the window keeps the list for an ambiguous owner.
const owner = vi.hoisted(() => ({ mainLists: false }))
vi.mock('./main-owned-terminal-list', async (importOriginal) => ({
  ...(await importOriginal<typeof MainOwnedTerminalList>()),
  mainListsWorkspaceTerminals: () => owner.mainLists
}))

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
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the publication reads only the tabs, their saved layouts and the pane titles.
  return {
    tabsByWorktree: { 'wt-1': [tab] },
    terminalLayoutsByTabId,
    runtimePaneTitlesByTabId: {}
  } as unknown as AppState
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
  owner.mainLists = false
})

function publish(state: AppState): RuntimeRendererSyncWindowGraph {
  const graph: RuntimeRendererSyncWindowGraph = { tabs: [], leaves: [], rendererGeneration: 'r' }
  appendParkedTerminalTabsToGraph(graph, state, new Set(), false)
  return graph
}

/** Where main lists the workspace, the window reports only what it shows or parks. */
function reportedPanes(
  graph: RuntimeRendererSyncWindowGraph
): (RuntimeSyncedLeaf | RuntimeMountedLeaf)[] {
  return owner.mainLists ? (graph.mountedLeaves ?? []) : graph.leaves
}

describe.each([false, true])(
  'appendParkedTerminalTabsToGraph unwatched panes (main lists: %s)',
  (mainLists) => {
    it('reports a watched parked pane without the unwatched flag', () => {
      owner.mainLists = mainLists
      installParkedWatcher(PARKED_PTY)

      const graph = publish(parkedState())

      expect(reportedPanes(graph)).toContainEqual(
        expect.objectContaining({ tabId: TAB_ID, leafId: LEAF, parked: true })
      )
      expect(reportedPanes(graph)).not.toContainEqual(expect.objectContaining({ unwatched: true }))
    })

    it('publishes an unmounted pane no watcher holds as unwatched, so main can keep its live PTY', () => {
      owner.mainLists = mainLists
      const graph = publish(parkedState())

      if (mainLists) {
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
      owner.mainLists = mainLists
      bufferPreHandlerPtyExit(PARKED_PTY, 0)

      const graph = publish(parkedState())

      expect(reportedPanes(graph)).not.toContainEqual(expect.objectContaining({ tabId: TAB_ID }))
      expect(graph.tabs).toEqual([])
    })

    it("leaves a paired host's unwatched PTY out", () => {
      owner.mainLists = mainLists
      const graph = publish(parkedState(REMOTE_PTY))

      expect(reportedPanes(graph)).not.toContainEqual(expect.objectContaining({ tabId: TAB_ID }))
      expect(graph.tabs).toEqual([])
    })
  }
)
