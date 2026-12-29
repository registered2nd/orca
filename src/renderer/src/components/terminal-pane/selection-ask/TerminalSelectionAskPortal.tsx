import { createPortal } from 'react-dom'
import type { TerminalPaneGroups } from '../controller/terminal-pane-groups'
import { TerminalSelectionAskPanel } from './TerminalSelectionAskPanel'

/** The Ask panel over the pane whose selection is asked about. */
export function TerminalSelectionAskPortal({
  groups
}: {
  groups: Pick<TerminalPaneGroups, 'tabSurface' | 'activeView' | 'selectionAsk'>
}): React.JSX.Element | null {
  const { tabId, worktreeId } = groups.tabSurface
  const { managedPanes } = groups.activeView
  const { selectionAsk } = groups
  const ask = selectionAsk.askSelection
  const pane = ask ? managedPanes.find((candidate) => candidate.id === ask.paneId) : undefined
  if (!ask || !pane) {
    return null
  }
  return createPortal(
    <TerminalSelectionAskPanel
      key={`${ask.paneId}:${ask.text}`}
      tabId={tabId}
      worktreeId={worktreeId}
      ask={ask}
      onClose={selectionAsk.closeAskSelection}
    />,
    pane.container
  )
}
