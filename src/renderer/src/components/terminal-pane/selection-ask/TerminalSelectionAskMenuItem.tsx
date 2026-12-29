import { useContext } from 'react'
import { MessageCircleQuestion } from 'lucide-react'
import { DropdownMenuItem, DropdownMenuShortcut } from '@/components/ui/dropdown-menu'
import { formatPrimaryShortcutLabel } from '@/lib/keyboard/useShortcutLabel'
import { useTranslate } from '@/i18n/use-translate'
import type { KeybindingOverrides } from '../../../../../shared/keybindings/types'
import { TerminalSelectionAskContext } from './terminal-selection-ask-context'

/** The terminal menu's Ask row, kept out of the menu, which is at its line limit. */
export function TerminalSelectionAskMenuItem({
  onOpenChange,
  keybindings
}: {
  onOpenChange: (open: boolean) => void
  keybindings: KeybindingOverrides
}): React.JSX.Element | null {
  const t = useTranslate()
  const selectionAsk = useContext(TerminalSelectionAskContext)
  if (!selectionAsk?.canAskAboutSelection) {
    return null
  }
  const shortcut = formatPrimaryShortcutLabel('terminal.askAboutSelection', keybindings)
  return (
    <DropdownMenuItem
      onSelect={() => {
        // Why: the Ask box takes focus; close first so the menu's focus guards let go.
        onOpenChange(false)
        selectionAsk.onAskAboutSelection()
      }}
    >
      <MessageCircleQuestion />
      {t(
        'auto.components.terminal.pane.TerminalContextMenu.askAboutSelection',
        'Ask About Selection…'
      )}
      {shortcut !== 'Unassigned' ? <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut> : null}
    </DropdownMenuItem>
  )
}
