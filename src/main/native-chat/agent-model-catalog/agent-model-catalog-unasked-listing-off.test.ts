// Fork (hub EW1346): no model listing runs at startup on its own.
import { expect, it, vi } from 'vitest'
import { prewarmAgentModelCatalog } from './agent-model-catalog-prewarm'

it('lists no agent models at startup, whatever agents have chats', async () => {
  const read = vi.fn(async () => undefined)
  const hasEntryForAgent = vi.fn(() => true)
  await prewarmAgentModelCatalog(
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the guard returns before reading deps; a read fails the test.
    { probes: { codex: vi.fn(), claude: vi.fn() }, store: { hasEntryForAgent } } as never,
    new AbortController().signal,
    read as never
  )
  expect(read).not.toHaveBeenCalled()
  expect(hasEntryForAgent).not.toHaveBeenCalled()
})
