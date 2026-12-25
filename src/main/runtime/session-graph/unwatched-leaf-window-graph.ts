import type { RuntimeSyncedLeaf } from '../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import { OrcaRuntimeWithIncrementalWindowGraph } from './session-window-graph-incremental'
import { admitUnwatchedLeavesMainRuns } from './unwatched-leaf-admission'

export abstract class OrcaRuntimeWithUnwatchedLeafAdmission extends OrcaRuntimeWithIncrementalWindowGraph {
  /** Keeps an unwatched pane only while main runs its PTY, then applies the mobile fences. */
  protected admitSyncedGraphLeaves(leaves: readonly RuntimeSyncedLeaf[]): RuntimeSyncedLeaf[] {
    return this.sessionSurfaceMembership.fenceLeaves(
      admitUnwatchedLeavesMainRuns(
        leaves,
        (id) => this.leafPtyAbsence.controllerKnowsPtyIsLive(id),
        this
      )
    )
  }
}
