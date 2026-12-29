import { getEffectiveKeybindingsForDefinition } from '../../shared/keybindings/effective'
import { isKeybindingActionId, KEYBINDING_DEFINITIONS } from '../../shared/keybindings/definitions'
import type { KeybindingActionId, KeybindingFileSnapshot } from '../../shared/keybindings/types'
import type { CliPreferences, CliShortcut } from '../../shared/cli-preferences-types'
import type { KeybindingService } from '../keybindings/keybinding-service'
import type { Store } from '../persistence/loading-store/store'

// Why: the RPC surface (CLI) writes the same owners the Settings page does, without threading them through the runtime class.
let preferencesStore: Store | null = null
let keybindingService: KeybindingService | null = null
// Why: main broadcasts to its windows and menu; the backend process loads these RPC methods without Electron.
let keybindingsChanged: ((snapshot: KeybindingFileSnapshot) => void) | null = null

export function setCliPreferencesOwners(
  store: Store,
  keybindings: KeybindingService | null,
  broadcastKeybindings: (snapshot: KeybindingFileSnapshot) => void
): void {
  preferencesStore = store
  keybindingService = keybindings
  keybindingsChanged = broadcastKeybindings
}

function requireStore(): Store {
  if (!preferencesStore) {
    throw new Error('preferences_unavailable')
  }
  return preferencesStore
}

function requireKeybindings(): KeybindingService {
  if (!keybindingService) {
    throw new Error('keybindings_unavailable')
  }
  return keybindingService
}

export function getCliPreferences(): CliPreferences {
  return { terminalRightClickToPaste: requireStore().getSettings().terminalRightClickToPaste }
}

export function updateCliPreferences(update: Partial<CliPreferences>): CliPreferences {
  requireStore().updateSettings(update, { notifyListeners: true })
  return getCliPreferences()
}

export function listCliShortcuts(): CliShortcut[] {
  const overrides = requireKeybindings().getOverrides()
  return KEYBINDING_DEFINITIONS.map((definition) => ({
    actionId: definition.id,
    title: definition.title,
    group: definition.group,
    bindings: getEffectiveKeybindingsForDefinition(definition, process.platform, overrides),
    customized: Array.isArray(overrides[definition.id])
  }))
}

export function setCliShortcut(actionId: string, bindings: string[] | null): CliShortcut {
  if (!isKeybindingActionId(actionId)) {
    throw new Error(
      `Unknown shortcut action "${actionId}". Run \`orca shortcut list\` for the ids.`
    )
  }
  const id: KeybindingActionId = actionId
  const snapshot = requireKeybindings().setActionBindings(id, bindings)
  keybindingsChanged?.(snapshot)
  const shortcut = listCliShortcuts().find((candidate) => candidate.actionId === id)
  if (!shortcut) {
    throw new Error(`Unknown shortcut action "${actionId}".`)
  }
  return shortcut
}
