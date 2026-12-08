import { hasOsViewerOnlyFileExtension } from '../../../../../../shared/file-preview/binary-file-extensions'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import { usePluginPanelsStore } from '@/store/plugins/catalog/plugin-contribution-catalog'
import {
  collectActivePluginCustomEditors,
  customEditorsForFile
} from '@/store/plugins/file-editors/plugin-custom-editors'
import {
  shouldOpenTerminalFileWithSystemDefault,
  type TerminalFileContext
} from '../../host-files/terminal-file-path-mapping'
import { downloadAndOpenRemoteTerminalFile } from './terminal-remote-file-download-open'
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
 * OS cannot reach is downloaded first. Returns false when the editor should still open the file,
 * as for a granted file its host cannot page or one a plugin editor shows.
 */
export async function openInOsViewer(
  deps: TerminalFileOpenDeps,
  fileContext: TerminalFileContext,
  filePath: string,
  grant: { terminalArtifactGrantId: string } | null,
  isCurrent: () => boolean
): Promise<boolean> {
  if (
    !isPlainOpen(deps) ||
    !hasOsViewerOnlyFileExtension(filePath) ||
    pluginEditorShowsByDefault(filePath)
  ) {
    return false
  }
  if (!shouldOpenTerminalFileWithSystemDefault(fileContext)) {
    return downloadAndOpenRemoteTerminalFile(fileContext, filePath, { grant, isCurrent })
  }
  const opened = await window.api.shell.openFilePath(filePath, LOCAL_EXECUTION_HOST_ID)
  return opened || !isCurrent()
}
