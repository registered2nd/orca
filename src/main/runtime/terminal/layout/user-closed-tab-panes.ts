// The panes of a terminal tab a user closes, read before the close drops its layout and resume records.

import type { SleepingAgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import { collectTerminalLayoutPaneLeafIds } from '../../../../shared/workspace-layout/terminal-topology/terminal-pane-tree'
import { paneKeyOf } from '../../../../shared/workspace-layout/workspace-layout-model'
import type {
  CommandOf,
  LayoutApplyReply
} from '../../../../shared/workspace-layout/workspace-layout-command-types'
import type { WorkspaceSessionPartitionId } from '../../../../shared/workspace-session/teammate-homes-session-partition'
import type { WorkspaceSessionState } from '../../../../shared/workspace-session/workspace-session-state-types'
import { markAgentLaunchesClosedByUser } from '../../../agent-launch/agent-launch-pane-attachment'
import type { RuntimeStore } from '../../construction/runtime-store-contract'
import type { WindowLayoutCommandFollowUps } from './runtime-layout-apply'

/** A pane of the closing tab, with the resume record main held for it. */
export type UserClosedTabPane = { paneKey: string; saved?: SleepingAgentSessionRecord }

/** Every pane of the tab: its layout's panes and any pane a resume record names under it. */
export function userClosedTabPanes(
  session: WorkspaceSessionState | undefined,
  terminalTabId: string
): UserClosedTabPane[] {
  if (!session) {
    return []
  }
  const records = session.sleepingAgentSessionsByPaneKey ?? {}
  const paneKeys = new Set(
    collectTerminalLayoutPaneLeafIds(session.terminalLayoutsByTabId?.[terminalTabId]).map(
      (leafId) => paneKeyOf(terminalTabId, leafId)
    )
  )
  for (const [paneKey, record] of Object.entries(records)) {
    if (paneKey.startsWith(`${terminalTabId}:`) || record.tabId === terminalTabId) {
      paneKeys.add(paneKey)
    }
  }
  return [...paneKeys].map((paneKey) =>
    Object.hasOwn(records, paneKey) ? { paneKey, saved: records[paneKey] } : { paneKey }
  )
}

/** Reads what a user's tab close will drop; call the result with the reply to follow the close through. */
export function watchUserTabClose(
  store: Pick<RuntimeStore, 'getWorkspaceSession'>,
  hostId: WorkspaceSessionPartitionId,
  command: CommandOf<'closeTabs'>,
  terminalTabId: string,
  followUps: Pick<WindowLayoutCommandFollowUps, 'onUserTabClose'>
): (reply: LayoutApplyReply) => void {
  if (command.recordClose !== 'user') {
    return () => {}
  }
  const panes = followUps.onUserTabClose
    ? userClosedTabPanes(store.getWorkspaceSession?.(hostId), terminalTabId)
    : []
  return (reply) => {
    // Cancel launches only for tabs actually closed; refused pinned tabs still receive theirs.
    if (!reply.ok || !reply.result.closed?.includes(command.tabIds[0])) {
      return
    }
    markAgentLaunchesClosedByUser(command.workspace, { kind: 'tab', tabId: terminalTabId })
    // The close committed; a window's resume copy of its panes must not reopen them as new tabs.
    try {
      followUps.onUserTabClose?.(panes)
    } catch (error) {
      console.warn('[layout] a closed tab kept some of its resumes:', error)
    }
  }
}
