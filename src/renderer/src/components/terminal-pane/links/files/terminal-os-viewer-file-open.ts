import { hasOsViewerOnlyFileExtension } from '../../../../../../shared/file-preview/binary-file-extensions'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { RuntimeFileOpenPosition } from '../../../../../../shared/file-access/runtime-editor-file-open'
import { usePluginPanelsStore } from '@/store/plugins/catalog/plugin-contribution-catalog'
import {
  collectActivePluginCustomEditors,
  customEditorsForFile
} from '@/store/plugins/file-editors/plugin-custom-editors'
import type { TerminalFileOpenDeps } from './terminal-file-open-deps'

/** Why: Shift opens with the OS already; "Open in this group" and an explicit open button name Orca's view. */
function isPlainOpen(deps: TerminalFileOpenDeps): boolean {
  return (
    deps.openWithSystemDefault !== true &&
    deps.downloadOnly !== true &&
    deps.openInSourceGroup !== true &&
    deps.openInSourceGroupSurface === undefined &&
    deps.explicitDestination === undefined
  )
}

/** An enabled plugin's byte editor shows the file in Orca's editor by default. */
function pluginEditorShowsByDefault(filePath: string): boolean {
  const editors = collectActivePluginCustomEditors(usePluginPanelsStore.getState().plugins)
  return customEditorsForFile(filePath, editors).some(
    (editor) => editor.priority === 'default' && editor.contentKind === 'bytes'
  )
}

/**
 * The editor can only say "Binary file — cannot display" for these, so a plain click takes
 * the Shift+Cmd/Ctrl route to the app the OS registers for the file type; a file this client's
 * OS cannot reach is downloaded first. When that route fails, as for a granted file its host
 * cannot page, the editor still opens the file; a file a plugin editor shows stays in Orca.
 */
export function opensInOsViewer(deps: TerminalFileOpenDeps, filePath: string): boolean {
  return (
    isPlainOpen(deps) &&
    hasOsViewerOnlyFileExtension(filePath) &&
    !pluginEditorShowsByDefault(filePath)
  )
}

/** Why: a superseded click stops even when the OS had no app, so it never opens the editor over a newer one. */
export async function openInOsApp(
  filePath: string,
  ownerHostId: ExecutionHostId,
  location: RuntimeFileOpenPosition | undefined,
  isCurrent: () => boolean
): Promise<boolean> {
  return (await window.api.shell.openFilePath(filePath, ownerHostId, location)) || !isCurrent()
}
