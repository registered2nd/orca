/** A hidden mark can outlive the claim that set it; a pane the focused window shows must still get its output. */
import { redactPtyIdForDiagnostics } from '#shared/terminal/pty/diagnostics/pty-delivery-diagnostics'
import { mainDeliveryBreadcrumbs } from '../../../pty/delivery/debug'
import { visibleRendererPtys } from '../../../pty/delivery/visibility-state'
import { revealHiddenRendererPty } from './hidden-transition'
import type { PtyIpcSession } from '../session'

/**
 * Clears a stale hidden mark at the moment it would drop output for a pane its holding window reports visible.
 * Why focus: a visible pane keeps a rightful hidden claim while its document is hidden (minimized or
 * occluded), and the focused window's document never is. The dropped chunk stays dropped; the unhide
 * marker lets the pane recover from the retained tail or the snapshot.
 */
export function revealHiddenPtyShownInFocusedWindow(
  session: PtyIpcSession,
  id: string,
  markerSeq: number | undefined
): boolean {
  // The window holding the terminal is the one that reports its pane shown.
  const holder = session.ptyWindowHolders.resolveLiveWindow(id)
  if (!visibleRendererPtys.has(id) || !holder || !holder.isFocused()) {
    return false
  }
  mainDeliveryBreadcrumbs.record('gate-unmark-shown', { id: redactPtyIdForDiagnostics(id) })
  revealHiddenRendererPty(session, id, 'gate-unmark', undefined, markerSeq)
  return true
}
