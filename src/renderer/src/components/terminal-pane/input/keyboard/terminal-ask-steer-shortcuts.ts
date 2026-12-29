import { keybindingMatchesAction } from '../../../../../../shared/keybindings/matching'
import type {
  KeybindingOverrides,
  TerminalShortcutPolicy
} from '../../../../../../shared/keybindings/types'
import type { PaneManager } from '@/lib/pane-manager/pane-manager'
import { createActivePaneSteerCheck } from '../../agent-steer/terminal-agent-steer'
import type { resolveTerminalShortcutAction } from './terminal-shortcut-policy'
import { createTerminalKeyboardRuntime as createUpstreamKeyboardRuntime } from './terminal-keyboard-runtime'

export type TerminalAskSteerAction = { type: 'askAboutSelection' } | { type: 'steerAgent' }

type TerminalShortcutEvent = Parameters<typeof resolveTerminalShortcutAction>[0]

type AskSteerShortcutOptions = {
  isMac: boolean
  isWindows: boolean
  keybindings?: KeybindingOverrides
  terminalShortcutPolicy: TerminalShortcutPolicy
}

/** Ask and steer chords; no other terminal shortcut claims them, so they resolve first. */
export function resolveAskSteerAction(
  event: TerminalShortcutEvent,
  options: AskSteerShortcutOptions,
  canSteerActivePaneAgent: () => boolean
): TerminalAskSteerAction | null {
  if (event.repeat) {
    return null
  }
  const platform: NodeJS.Platform = options.isMac ? 'darwin' : options.isWindows ? 'win32' : 'linux'
  const matchOptions = {
    context: 'terminal' as const,
    terminalShortcutPolicy: options.terminalShortcutPolicy
  }
  const matches = (action: 'terminal.askAboutSelection' | 'terminal.steerAgent'): boolean =>
    keybindingMatchesAction(action, event, platform, options.keybindings, matchOptions)
  if (matches('terminal.askAboutSelection')) {
    return { type: 'askAboutSelection' }
  }
  // Why: the input-box read runs only when the steer chord is pressed.
  if (matches('terminal.steerAgent') && canSteerActivePaneAgent()) {
    return { type: 'steerAgent' }
  }
  return null
}

function createAskSteerResolver(
  options: AskSteerShortcutOptions,
  managerRef: React.RefObject<PaneManager | null>,
  tabId: string
): (event: TerminalShortcutEvent) => TerminalAskSteerAction | null {
  const canSteer = createActivePaneSteerCheck(managerRef, tabId)
  return (event) => resolveAskSteerAction(event, options, canSteer)
}

/** Upstream's terminal keyboard runtime with the Ask and steer chords resolved ahead of its shortcuts. */
export function createTerminalKeyboardRuntime(
  options: Parameters<typeof createUpstreamKeyboardRuntime>[0]
) {
  const runtime = createUpstreamKeyboardRuntime(options)
  const resolveAskSteer = createAskSteerResolver(options, options.managerRef, options.tabId)
  return {
    ...runtime,
    resolveShortcutEvent: (event: TerminalShortcutEvent) =>
      resolveAskSteer(event) ?? runtime.resolveShortcutEvent(event)
  }
}
