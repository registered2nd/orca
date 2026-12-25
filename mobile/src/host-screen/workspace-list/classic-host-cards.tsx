import { useMemo } from 'react'
import { View } from 'react-native'
import type { useMobileBotsListParts } from '../../bots/use-mobile-bots-list-parts'
import type {
  WorkspaceListItem,
  WorktreeRowView
} from '../../worktree/workspace-list/workspace-list-types'
import { useThemedStyles } from '../../theme/themed-styles'
import { hostScreenStylesSheet } from '../host-screen-styles'
import { useRepoLookById } from '../catalog/host-repo-looks'
import type { HostScreenController } from '../use-host-screen-controller'
import { HostSectionHeader } from './classic-host-section-header'

/**
 * Fork: a computer's page draws the desktop's workspace cards, each listing its agents, in the
 * desktop sidebar's order and with its card layout, every workspace shown (no "N more" fold).
 * Home's Workspaces and Sessions tabs ship in the phone app and keep upstream's Simple rows.
 */
export const CLASSIC_CARDS = true

type BotsListParts = ReturnType<typeof useMobileBotsListParts>

/** The list's bot parts, whose header also draws every other section's card-list header. */
export function useClassicHeaders(
  bots: BotsListParts,
  controller: HostScreenController
): BotsListParts {
  const { rawSections, repoById } = controller.sectionsResult
  const repoLookById = useRepoLookById(repoById)
  // Rows before folds, so a collapsed project still shows its count.
  const rawCounts = useMemo(
    () => new Map(rawSections.map((section) => [section.key, section.data.length])),
    [rawSections]
  )
  if (!CLASSIC_CARDS) {
    return bots
  }
  const { groupBy } = controller.state.view
  const searching = controller.state.search.trim().length > 0
  const header: BotsListParts['header'] = (section, collapsedKeys, pendingKeys, toggle) => {
    const botHeader = bots.header(section, collapsedKeys, pendingKeys, toggle)
    if (botHeader) {
      return botHeader
    }
    const collapseKey = section.collapseKey ?? section.key
    const groupByRepo = groupBy === 'repo'
    return (
      <HostSectionHeader
        title={section.title}
        icon={section.icon}
        isProjectGroup={section.isProjectGroup}
        projectGroupDepth={section.projectGroupDepth}
        pendingCreations={section.pendingCreations}
        collapseKey={collapseKey}
        // A search lists every match open, so its headers do not fold.
        collapsed={searching ? false : collapsedKeys.has(collapseKey)}
        count={section.count ?? rawCounts.get(section.key) ?? 0}
        pending={pendingKeys.has(collapseKey)}
        groupByRepo={groupByRepo}
        repoLook={groupByRepo && section.repo ? repoLookById.get(section.repo.id) : null}
        onToggle={searching ? ignoreToggle : toggle}
      />
    )
  }
  return { ...bots, header }
}

/** A row of the Bots list, which draws its own dividers: above each bot or group after the first,
 *  none between a bot's chats and lines, which nest by indent alone, as the desktop's do. */
function isBotsListRow(view: WorktreeRowView | undefined): boolean {
  return Boolean(
    view &&
    (view.botFacts ||
      view.botGroupFacts ||
      view.botWorkspace ||
      view.botChat ||
      view.botChatPaging ||
      view.botsShowMore ||
      view.botsPaused)
  )
}

export function CardSeparator({ leadingItem }: { leadingItem?: WorkspaceListItem }) {
  const styles = useThemedStyles(hostScreenStylesSheet)
  // A separator keeps the neighbours it mounted with, so the Bots list draws its own dividers.
  return isBotsListRow(leadingItem?.view) ? null : <View style={styles.separator} />
}

const ignoreToggle = (): void => {}
