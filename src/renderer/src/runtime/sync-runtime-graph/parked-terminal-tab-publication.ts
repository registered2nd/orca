import { syncedPaneTitleFields } from '@/store/terminals/tabs/presentation/renderer-owned-pane-title'
import { getEagerPtyBufferHandle } from '@/components/terminal-pane/pty-transport/delivery/pty-dispatcher'
import { hasPreHandlerPtyExit } from '@/components/terminal-pane/pty-transport/delivery/pty-pre-handler-buffer'
import {
  collectParkedTerminalWatcherPtyIds,
  getParkedTerminalWatcherPaneIdsByPtyId
} from '@/components/terminal-pane/parking/output-watchers/terminal-parked-watcher-registry'
import { readLiveRuntimePaneTitles } from '@/store/keyed-subscriptions/live-tab-title-store'
import type { AppState } from '@/store/types'
import { isPersonWorkspaceKey } from '../../../../shared/workspace/identity/person-workspace-key'
import { isRemoteRuntimePtyId } from '../../../../shared/remote-runtime/remote-runtime-pty-id'
import { isTerminalLeafId } from '../../../../shared/workspace-layout/stable-pane-id'
import { ORCA_LAYOUT_OWNER_IS_MAIN } from '../../../../shared/workspace-layout/layout-owner-switch'
import { resolveTerminalLayoutRoot } from '../hosted-terminals/actions/remote-terminal-layout-resolution'
import { findRegisteredTerminalTab } from '../hosted-terminals/mounted-surfaces/mounted-terminal-tab-registry'
import { addParkedPanes, mainListsWorkspaceTerminals } from './main-owned-terminal-list'
import { isWebOnlyMirroredTerminalTab } from './mobile-session-surfaces'
import {
  collectLiveUnmountedTerminalTabs,
  indexTerminalTabIdsByPtyId
} from './parked-terminal-tab-candidates'
import { resolveRuntimeTerminalTitle } from './sync-projections'
import type { RuntimeRendererSyncWindowGraph } from '../../../../shared/remote-runtime/session-graph/runtime-session-contracts'

// Unmounted automation/parked tabs publish saved leaves; a leaf without live eager-buffer/watcher proof goes as unwatched.
export function appendParkedTerminalTabsToGraph(
  graph: RuntimeRendererSyncWindowGraph,
  state: AppState,
  ambiguousTerminalTabIds: ReadonlySet<string>,
  generatedTitlesEnabled: boolean
): void {
  const parkedWatcherPtyIds = collectParkedTerminalWatcherPtyIds()
  const isWatched = (ptyId: string): boolean =>
    Boolean(getEagerPtyBufferHandle(ptyId)) || parkedWatcherPtyIds.has(ptyId)
  // A pane parking or a targeted mount left unwatched still belongs to its tab; main keeps it only
  // while main runs its PTY. A buffered exit or a paired host's PTY stays out.
  const isPublishable = (ptyId: string): boolean =>
    isWatched(ptyId) || (!hasPreHandlerPtyExit(ptyId) && !isRemoteRuntimePtyId(ptyId))
  // Every saved PTY the window may publish, eager-buffered ones included, from the cached layout index.
  const publishableSavedPtyIds = [
    ...indexTerminalTabIdsByPtyId(state.terminalLayoutsByTabId).keys()
  ].filter(isPublishable)
  const candidateTabs = collectLiveUnmountedTerminalTabs(
    state,
    parkedWatcherPtyIds,
    publishableSavedPtyIds,
    ambiguousTerminalTabIds
  )
  for (const { worktreeId, tab } of candidateTabs) {
    const layout = state.terminalLayoutsByTabId[tab.id]
    if (
      // A viewed teammate's terminals are theirs: this window publishes none of them.
      isPersonWorkspaceKey(worktreeId) ||
      findRegisteredTerminalTab(tab.id, worktreeId) !== null ||
      isWebOnlyMirroredTerminalTab(tab, layout)
    ) {
      continue
    }
    const savedPtyIdsByLeafId = layout?.ptyIdsByLeafId
    if (!savedPtyIdsByLeafId) {
      continue
    }
    const liveLeaves = Object.entries(savedPtyIdsByLeafId).filter(
      ([leafId, ptyId]) =>
        typeof ptyId === 'string' &&
        ptyId.length > 0 &&
        isTerminalLeafId(leafId) &&
        isPublishable(ptyId)
    )
    if (liveLeaves.length === 0) {
      continue
    }
    // Switch point: main lists this workspace's panes; the window says only which it parks.
    if (ORCA_LAYOUT_OWNER_IS_MAIN && mainListsWorkspaceTerminals(state, worktreeId)) {
      const watchedLeaves = liveLeaves.filter(([, ptyId]) => isWatched(ptyId))
      if (watchedLeaves.length > 0) {
        addParkedPanes(graph, tab.id, watchedLeaves, state)
      }
      continue
    }
    const title = resolveRuntimeTerminalTitle(tab, generatedTitlesEnabled)
    const publishedLeafIds = new Set(liveLeaves.map(([leafId]) => leafId))
    const savedActiveLeafId = layout?.activeLeafId
    const parkedPaneIdsByPtyId = getParkedTerminalWatcherPaneIdsByPtyId(tab.id)
    const parkedPaneTitles = readLiveRuntimePaneTitles(state.runtimePaneTitlesByTabId, tab.id) ?? {}
    const parkedPaneTitleRevs = state.runtimePaneTitleAuthoritativeRevisionByTabId?.[tab.id]
    graph.tabs.push({
      tabId: tab.id,
      worktreeId,
      title,
      activeLeafId:
        savedActiveLeafId && publishedLeafIds.has(savedActiveLeafId)
          ? savedActiveLeafId
          : liveLeaves[0][0],
      layout: resolveTerminalLayoutRoot({
        authoritativeRoot: layout?.root,
        leafIds: liveLeaves.map(([leafId]) => leafId),
        onSynthesize: (leafCount) =>
          console.warn(
            `[sync-runtime-graph] synthesized a split direction for ${leafCount} unmounted leaves no saved tree placed`
          )
      })
    })
    liveLeaves.forEach(([leafId, ptyId], index) => {
      const parkedPaneId = parkedPaneIdsByPtyId.get(ptyId)
      graph.leaves.push({
        tabId: tab.id,
        worktreeId,
        leafId,
        paneRuntimeId: parkedPaneId ?? index + 1,
        ptyId,
        parked: true,
        ...(isWatched(ptyId) ? {} : { unwatched: true }),
        ...syncedPaneTitleFields(parkedPaneTitles, parkedPaneTitleRevs, parkedPaneId),
        title
      })
    })
  }
}
