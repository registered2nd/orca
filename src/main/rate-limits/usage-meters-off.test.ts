import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProviderRateLimits } from '../../shared/agent-usage/rate-limits/rate-limit-types'
import { setMainHttpClient } from '../network/http-client'
import { fetchAntigravityRateLimits } from './providers/antigravity/antigravity-usage-fetcher'
import { fetchInactiveAntigravityAccountUsage } from './providers/antigravity/antigravity-inactive-account-usage'
import { fetchInactiveClaudeAccountUsage } from './providers/claude/claude-managed-account-usage'
import { resolveCopilotUsage } from './providers/copilot/copilot-fetcher'
import { readCopilotUsageForTarget } from './providers/copilot/copilot-wsl-usage'
import { fetchCursorRateLimits } from './providers/cursor/cursor-fetcher'
import { fetchDeepSeekUsage } from './providers/deepseek/deepseek-fetcher'
import { fetchGeminiRateLimits } from './providers/gemini/gemini-usage-fetcher'
import { fetchGrokRateLimits } from './providers/grok/grok-fetcher'
import { readGrokUsageForTarget } from './providers/grok/grok-wsl-usage'
import { fetchKimiRateLimits } from './providers/kimi/kimi-fetcher'
import { fetchMiniMaxRateLimits } from './providers/minimax/minimax-fetcher'
import { fetchMistralVibeRateLimits } from './providers/mistral-vibe/mistral-vibe-usage-fetcher'
import { fetchMuseRateLimits } from './providers/muse/muse-usage-fetcher'
import { fetchOpenCodeGoUsage } from './providers/opencode-go/opencode-go-usage-source-selection'
import { fetchZcodeRateLimits } from './providers/zcode/zcode-usage-fetcher'
import { GATED_PROVIDER_STATE_SLOTS, ProviderUsageGate } from './service/provider-usage-gate'
import { RateLimitService } from './service/rate-limit-service'
import { ORCA_READS_NO_PROVIDER_USAGE } from './usage-meters-off'

// Fork (hub EW1346): Orca reads no provider's usage on its own; every meter stays off. Upstream's
// tests run with the switch false (unit setup); this one checks it as shipped.
vi.unmock('./usage-meters-off')

let requests: string[] = []
const refuse = async (url: string | URL | Request): Promise<Response> => {
  requests.push(String(url))
  throw new Error('a usage request was sent')
}
const refuseProxied = async (_proxy: unknown, url: string): Promise<Response> => refuse(url)
const notRun = (): never => {
  throw new Error('a usage read was started')
}

function useRefusingNetwork(): void {
  requests = []
  setMainHttpClient({ fetch: refuse, fetchThroughProxy: refuseProxied, proxySession: () => null })
}

afterEach(() => {
  setMainHttpClient(null)
})

function expectOff(reading: ProviderRateLimits | null, provider: ProviderRateLimits['provider']) {
  expect(reading).toMatchObject({
    provider,
    session: null,
    weekly: null,
    error: null,
    status: 'unavailable'
  })
}

it('keeps the switch on', () => {
  expect(ORCA_READS_NO_PROVIDER_USAGE).toBe(true)
})

it("returns every provider's usage read before it reaches the provider", async () => {
  useRefusingNetwork()
  const signal = new AbortController().signal
  expectOff(
    await fetchAntigravityRateLimits({ beforeUsage: notRun, runCommand: notRun }),
    'antigravity'
  )
  expect(
    await fetchInactiveAntigravityAccountUsage(
      { id: 'saved', credentials: 'stored' },
      {
        homePath: 'unused',
        env: {},
        platform: 'linux',
        run: notRun,
        verifyVersion: notRun,
        verifiedVersion: '9.9.9'
      }
    )
  ).toEqual({ kind: 'skipped' })
  expectOff(await fetchInactiveClaudeAccountUsage({ id: 'saved' }), 'claude')
  const copilot = await resolveCopilotUsage({
    readCliLogin: notRun,
    readCliCache: notRun,
    fetchGh: notRun
  })
  expect(copilot.configured).toBe(false)
  expect(copilot.accountStatus.signedIn).toBe(false)
  expectOff(copilot.rateLimits, 'copilot')
  expectOff(
    await readCopilotUsageForTarget({ runtime: 'wsl', wslDistro: 'Ubuntu' }, signal),
    'copilot'
  )
  expectOff(await fetchCursorRateLimits({ authReadResult: { status: 'missing' } }), 'cursor')
  expectOff(await fetchDeepSeekUsage('saved-key', 'saved'), 'deepseek')
  expectOff(await fetchGeminiRateLimits(true), 'gemini')
  expectOff(await fetchGrokRateLimits({ runCommand: notRun, resolveCommand: notRun }), 'grok')
  expectOff(await readGrokUsageForTarget({ runtime: 'wsl', wslDistro: 'Ubuntu' }, signal), 'grok')
  expectOff(
    await fetchKimiRateLimits({ home: { runtime: 'host', wslDistro: null, path: 'unused' } }),
    'kimi'
  )
  expectOff(await fetchMiniMaxRateLimits({ apiKey: 'saved-key' }), 'minimax')
  expectOff(await fetchMistralVibeRateLimits({ force: true }), 'mistral-vibe')
  expectOff(
    await fetchMuseRateLimits({
      runCommand: notRun,
      resolveCommand: notRun,
      resolveEnvironment: notRun
    }),
    'muse'
  )
  expectOff(
    await fetchOpenCodeGoUsage({ settingsApiKey: 'saved-key', cookie: 'saved', force: true }),
    'opencode-go'
  )
  expectOff(
    await fetchZcodeRateLimits({
      planCredential: { apiKey: 'saved-key', baseUrl: 'https://api.z.ai' }
    }),
    'zcode'
  )
  expect(requests).toEqual([])
})

it('reports every provider disabled, whatever the usage policy resolver says', () => {
  const gate = new ProviderUsageGate()
  gate.setProviderUsagePolicyResolver(() => 'enabled')
  gate.viewers = 1
  for (const [provider] of GATED_PROVIDER_STATE_SLOTS) {
    expect(gate.getPolicy(provider)).toBe('disabled')
    expect(gate.isEnabledForPreview(provider)).toBe(false)
    expect(gate.isActiveForPolling(provider)).toBe(false)
  }
})

describe('the usage service', () => {
  let service: RateLimitService | null = null
  afterEach(() => {
    service?.stop()
    service = null
  })

  it('starts, refreshes and sweeps without reading any provider', async () => {
    useRefusingNetwork()
    service = new RateLimitService()
    service.setProviderUsagePolicyResolver(() => 'enabled')
    service.setClaudeOAuthUsageEnabledResolver(() => true)
    service.setGeminiCliOAuthEnabledResolver(() => true)
    service.start()
    const state = await service.refresh()
    await service.refreshIfStale()
    await service.fetchInactiveClaudeAccountsOnOpen(false, true)
    await service.fetchInactiveAntigravityAccountsOnOpen(true)
    expect(service.requestUsageReading('claude')).toBe(false)
    for (const [provider, slot] of GATED_PROVIDER_STATE_SLOTS) {
      expectOff(state[slot], provider)
    }
    expect(requests).toEqual([])
  })
})
