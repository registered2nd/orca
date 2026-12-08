import { afterEach, expect, it, vi } from 'vitest'
import { setMainHttpClient } from '../../../network/http-client'
import { consumeCodexRateLimitResetCredit, fetchCodexRateLimits } from './codex-fetcher'
import { CODEX_ACCOUNT_READS_OFF_MESSAGE } from './codex-account-reads-off'

const spawned = vi.hoisted(() => ({ count: 0 }))
vi.mock('../../../worker-thread-child-process/worker-thread-child-process', () => ({
  spawnProcessOnWorkerThread: () => {
    spawned.count += 1
    throw new Error('a Codex process was started')
  }
}))

afterEach(() => {
  setMainHttpClient(null)
  spawned.count = 0
})

// Fork (hub EW1276): Orca sends no Codex account's token itself; Switchy reads Codex usage.
it('reads no Codex account and spends no reset credit', async () => {
  let requests = 0
  const refuse = async (): Promise<Response> => {
    requests += 1
    throw new Error('a Codex account request was sent')
  }
  setMainHttpClient({ fetch: refuse, fetchThroughProxy: refuse, proxySession: () => null })

  const usage = await fetchCodexRateLimits({ codexHomePath: null })
  expect(usage).toMatchObject({ status: 'unavailable', error: CODEX_ACCOUNT_READS_OFF_MESSAGE })
  await expect(
    consumeCodexRateLimitResetCredit({ codexHomePath: null, idempotencyKey: 'k' })
  ).rejects.toThrow(CODEX_ACCOUNT_READS_OFF_MESSAGE)
  expect(requests).toBe(0)
  expect(spawned.count).toBe(0)
})
