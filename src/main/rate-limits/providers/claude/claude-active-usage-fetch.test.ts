import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setMainHttpClient } from '../../../network/http-client'
import { PROXY_ENVIRONMENT_KEYS } from '../../../../shared/network/network-proxy'
import { fetchActiveClaudeRateLimits } from './claude-active-usage-fetch'
import type { ClaudeRateLimitFetchOptions } from './claude-usage-fetch-options'
import { clearClaudeUsageAdmissionForTests } from './claude-usage-admission'

vi.mock('./claude-oauth-credentials', () => ({
  readClaudeOAuthCredentials: async () => ({ token: 'token', source: 'credentials-file' }),
  resolveClaudeOAuthCredentialReadOptions: () => undefined
}))

const managed = vi.hoisted(() => ({ file: '' }))
vi.mock('../../../claude/configuration/claude-managed-settings-file', () => ({
  claudeManagedSettingsFile: () => managed.file
}))

let configDir: string
const realPlatform = process.platform

function setPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', { value: platform, configurable: true })
}

function writeSettings(path: string, env: Record<string, string>): void {
  writeFileSync(path, JSON.stringify({ env }))
}

beforeEach(() => {
  for (const key of PROXY_ENVIRONMENT_KEYS) {
    vi.stubEnv(key, '')
  }
  configDir = mkdtempSync(join(tmpdir(), 'orca-claude-usage-proxy-'))
  managed.file = join(configDir, 'managed-settings.json')
  writeSettings(join(configDir, 'settings.json'), {
    HTTPS_PROXY: 'http://127.0.0.1:7890',
    NO_PROXY: 'localhost,.internal'
  })
})

afterEach(() => {
  clearClaudeUsageAdmissionForTests()
  setPlatform(realPlatform)
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  setMainHttpClient(null)
  rmSync(configDir, { recursive: true, force: true })
})

type Read = { routed: unknown[]; direct: number; status: string }

async function readUsage(
  options: Omit<ClaudeRateLimitFetchOptions, 'authPreparation'> = {},
  {
    runtime,
    proxyDown,
    headless
  }: { runtime?: 'wsl'; proxyDown?: boolean; headless?: boolean } = {}
): Promise<Read> {
  clearClaudeUsageAdmissionForTests()
  const routed: unknown[] = []
  let direct = 0
  const response = (): Response => Response.json({ five_hour: { utilization: 12 } })
  setMainHttpClient({
    fetch: async () => {
      direct += 1
      return response()
    },
    ...(headless
      ? {}
      : {
          fetchThroughProxy: async (proxy: unknown) => {
            routed.push(proxy)
            if (proxyDown) {
              throw new TypeError('net::ERR_PROXY_CONNECTION_FAILED')
            }
            return response()
          }
        }),
    proxySession: () => null
  })
  const usage = await fetchActiveClaudeRateLimits({
    includeResetGrants: false,
    ...options,
    authPreparation: { configDir, envPatch: {}, provenance: 'system', runtime }
  })
  return { routed, direct, status: usage.status }
}

const orcaProxy: Pick<ClaudeRateLimitFetchOptions, 'networkProxySettings'> = {
  networkProxySettings: { httpProxyUrl: 'http://127.0.0.1:8080' }
}
const via = (httpProxyUrl: string): Read => ({
  routed: [{ httpProxyUrl, httpProxyBypassRules: '' }],
  direct: 0,
  status: 'ok'
})
const refused = (routed: unknown[] = []): Read => ({ routed, direct: 0, status: 'error' })

it("routes the usage request through the proxy in the account's settings.json", async () => {
  expect(await readUsage()).toEqual(via('http://127.0.0.1:7890'))
  // Claude splits NO_PROXY on whitespace too; an exempted API host means Claude goes direct, so Orca sends nothing.
  writeSettings(join(configDir, 'settings.json'), {
    HTTPS_PROXY: 'http://127.0.0.1:7890',
    NO_PROXY: 'localhost api.anthropic.com'
  })
  expect(await readUsage()).toEqual(refused())
  writeSettings(join(configDir, 'settings.json'), {
    HTTPS_PROXY: 'http://127.0.0.1:7890',
    NO_PROXY: '.anthropic.com'
  })
  expect(await readUsage()).toEqual(refused())
})

it('reads a settings.json saved with a UTF-8 BOM', async () => {
  writeFileSync(
    join(configDir, 'settings.json'),
    `\uFEFF${JSON.stringify({ env: { HTTPS_PROXY: 'http://127.0.0.1:7890' } })}`
  )
  expect(await readUsage()).toEqual(via('http://127.0.0.1:7890'))
})

it('lets the managed settings proxy win, as it does for Claude', async () => {
  writeSettings(managed.file, { HTTPS_PROXY: 'http://10.0.0.1:3128' })
  expect(await readUsage()).toEqual(via('http://10.0.0.1:3128'))
})

it('follows the proxy Claude picks over the env Orca launches it with', async () => {
  setPlatform('linux')
  // Orca sets both spellings and Claude reads https_proxy first, so an uppercase-only override loses.
  writeSettings(join(configDir, 'settings.json'), { HTTPS_PROXY: 'http://127.0.0.1:7890' })
  expect(await readUsage(orcaProxy)).toEqual(via('http://127.0.0.1:8080'))
  writeSettings(join(configDir, 'settings.json'), { https_proxy: 'http://127.0.0.1:7890' })
  expect(await readUsage(orcaProxy)).toEqual(via('http://127.0.0.1:7890'))
  // Claude ignores ALL_PROXY, so with nothing else it connects directly and Orca sends nothing.
  writeSettings(join(configDir, 'settings.json'), { ALL_PROXY: 'http://127.0.0.1:7890' })
  expect(await readUsage()).toEqual(refused())
})

it("lets an uppercase settings proxy replace Orca's on Windows, where env names ignore case", async () => {
  setPlatform('win32')
  writeSettings(join(configDir, 'settings.json'), { HTTPS_PROXY: 'http://127.0.0.1:7890' })
  expect(await readUsage(orcaProxy)).toEqual(via('http://127.0.0.1:7890'))
})

it("uses Orca's own proxy, which Claude inherits, when settings.json names none", async () => {
  writeSettings(join(configDir, 'settings.json'), {})
  expect(await readUsage(orcaProxy)).toEqual(via('http://127.0.0.1:8080'))
})

it("follows the proxy in Claude's agent launch env over Orca's own, under settings.json", async () => {
  const withAgentEnv = (claude: Record<string, string>): typeof orcaProxy => ({
    networkProxySettings: { ...orcaProxy.networkProxySettings, agentDefaultEnv: { claude } }
  })
  writeSettings(join(configDir, 'settings.json'), {})
  expect(await readUsage(withAgentEnv({ HTTPS_PROXY: 'http://127.0.0.1:7893' }))).toEqual(
    via('http://127.0.0.1:7893')
  )
  // Claude goes direct for an API host its launch env exempts, so Orca sends nothing.
  expect(await readUsage(withAgentEnv({ NO_PROXY: '.anthropic.com' }))).toEqual(refused())
  writeSettings(join(configDir, 'settings.json'), { https_proxy: 'http://127.0.0.1:7890' })
  expect(await readUsage(withAgentEnv({ HTTPS_PROXY: 'http://127.0.0.1:7893' }))).toEqual(
    via('http://127.0.0.1:7890')
  )
})

it('sends nothing when Claude would connect directly', async () => {
  writeSettings(join(configDir, 'settings.json'), {})
  expect(await readUsage()).toEqual(refused())
})

it('fails the read when the proxy is down, with no direct retry then or later', async () => {
  expect(await readUsage({}, { proxyDown: true })).toEqual(
    refused([via('http://127.0.0.1:7890').routed[0]])
  )
  expect(await readUsage()).toEqual(via('http://127.0.0.1:7890'))
})

it('sends nothing for WSL accounts or from a host without per-request proxies', async () => {
  expect(await readUsage({}, { runtime: 'wsl' })).toEqual(refused())
  expect(await readUsage({}, { headless: true })).toEqual(refused())
})

it('gives slow proxied usage GETs the regular API timeout', async () => {
  vi.useFakeTimers()
  try {
    writeSettings(join(configDir, 'settings.json'), { HTTPS_PROXY: 'http://127.0.0.1:7892' })
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController()
      setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), ms)
      return controller.signal
    })
    const { promise: requestEntered, resolve: enterRequest } = Promise.withResolvers<void>()
    const proxied = Promise.withResolvers<Response>()
    setMainHttpClient({
      fetch: async () => Response.json({ five_hour: { utilization: 12 } }),
      fetchThroughProxy: (_proxy, _url, init) => {
        init?.signal?.addEventListener('abort', () => proxied.reject(init.signal?.reason))
        enterRequest()
        return proxied.promise
      },
      proxySession: () => null
    })
    const usage = fetchActiveClaudeRateLimits({
      includeResetGrants: false,
      authPreparation: { configDir, envPatch: {}, provenance: 'system' }
    })
    await requestEntered
    await vi.advanceTimersByTimeAsync(5_000)
    proxied.resolve(Response.json({ five_hour: { utilization: 12 } }))
    expect((await usage).status).toBe('ok')
  } finally {
    vi.useRealTimers()
  }
})
