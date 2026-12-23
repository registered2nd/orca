import { createElement, isValidElement, type ReactElement } from 'react'
import { act, create } from 'react-test-renderer'
import { describe, expect, it, vi } from 'vitest'
import type { Section } from '../../worktree/workspace-list/workspace-list-types'
import type { HostScreenController } from '../use-host-screen-controller'
import { CLASSIC_CARDS, useClassicHeaders } from './classic-host-cards'

vi.mock('react-native', () => ({ View: 'View' }))
vi.mock('../../bots/use-mobile-bots-list-parts', () => ({
  isBotsListRow: (view: { botFacts?: unknown } | undefined) => Boolean(view?.botFacts)
}))
vi.mock('../../theme/themed-styles', () => ({ useThemedStyles: () => ({ separator: {} }) }))
vi.mock('../host-screen-styles', () => ({ hostScreenStylesSheet: {} }))
vi.mock('../catalog/host-repo-looks', () => ({
  useRepoLookById: () => new Map([['repo-1', { color: '#123456', icon: null }]])
}))
vi.mock('./host-section-header', () => ({ HostSectionHeader: 'HostSectionHeader' }))

type Parts = Parameters<typeof useClassicHeaders>[0]

const botHeader = createElement('BotsHeader')
const bots: Parts = {
  header: (section) => (section.botPreview ? botHeader : null),
  footer: () => null,
  groupRow: () => null,
  toggleBot: () => {}
}

function section(key: string, rows: number, extra: Partial<Section> = {}): Section {
  return {
    key,
    title: key,
    data: Array.from({ length: rows }, () => ({}) as Section['data'][number]),
    ...extra
  } as Section
}

function headersFor(search: string): Parts {
  const controller = {
    sectionsResult: {
      rawSections: [section('Projects', 3, { repo: { id: 'repo-1' } as Section['repo'] })],
      repoById: new Map()
    },
    state: { view: { groupBy: 'repo' }, search }
  } as unknown as HostScreenController
  let parts: Parts | null = null
  function Probe() {
    parts = useClassicHeaders(bots, controller)
    return null
  }
  act(() => {
    create(createElement(Probe))
  })
  return parts!
}

function props(element: ReactElement | null): Record<string, unknown> {
  expect(isValidElement(element)).toBe(true)
  return (element as ReactElement<Record<string, unknown>>).props
}

describe('classic host cards', () => {
  it('is on for the fork', () => {
    expect(CLASSIC_CARDS).toBe(true)
  })

  it('draws a project header with the count its rows had before folding', () => {
    const toggle = vi.fn()
    // A collapsed project's rows are folded away; its header still counts them.
    const folded = section('Projects', 0, { repo: { id: 'repo-1' } as Section['repo'] })
    const header = headersFor('').header(folded, new Set(['Projects']), new Set(), toggle)
    expect((header as ReactElement).type).toBe('HostSectionHeader')
    expect(props(header)).toMatchObject({
      title: 'Projects',
      count: 3,
      collapsed: true,
      pending: false,
      groupByRepo: true,
      repoLook: { color: '#123456', icon: null },
      onToggle: toggle
    })
  })

  it('leaves the Bots header to the bot parts', () => {
    const botSection = section('Bots', 2, { botPreview: true } as Partial<Section>)
    expect(headersFor('').header(botSection, new Set(), new Set(), vi.fn())).toBe(botHeader)
  })

  it('keeps every header open and unfoldable while searching', () => {
    const toggle = vi.fn()
    const header = headersFor('agent').header(
      section('Projects', 1),
      new Set(['Projects']),
      new Set(),
      toggle
    )
    const { collapsed, onToggle } = props(header)
    expect(collapsed).toBe(false)
    expect(onToggle).not.toBe(toggle)
  })
})
