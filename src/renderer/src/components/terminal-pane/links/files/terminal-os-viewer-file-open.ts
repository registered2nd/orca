import { hasOsViewerOnlyFileExtension } from '#shared/file-preview/binary-file-extensions'
import { LOCAL_EXECUTION_HOST_ID } from '#shared/execution-host/execution-host'
import type { ShellOpenFilePathResult } from '#shared/shell/opening/shell-open-types'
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

export function openLocalFileInOsApp(
  filePath: string,
  line: number | null,
  column: number | null,
  htmlHash: string | undefined
): Promise<ShellOpenFilePathResult> {
  const location = line === null ? undefined : { line, column: column ?? undefined }
  return window.api.shell.openFilePath(filePath, LOCAL_EXECUTION_HOST_ID, location, htmlHash)
}
