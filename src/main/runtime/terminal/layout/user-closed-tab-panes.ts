// The panes of a terminal tab a user closes, read before the close drops its layout and resume records.

import type { SleepingAgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import { collectTerminalLayoutPaneLeafIds } from '../../../../shared/workspace-layout/terminal-topology/terminal-pane-tree'
import { paneKeyOf } from '../../../../shared/workspace-layout/workspace-layout-model'
import type { WorkspaceSessionState } from '../../../../shared/workspace-session/workspace-session-state-types'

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
