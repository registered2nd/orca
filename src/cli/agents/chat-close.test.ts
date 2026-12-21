// Fork (hub EW1346): `orca chat close`.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CHAT_CLOSE_HANDLERS } from './chat-close'
import { CHAT_COMMAND_SPECS } from '../specs/chat'
import { RuntimeClientError } from '../runtime/connection/types'

const SESSION = '0c092edc-aa68-4fe8-acd8-0c718432e16e'

type Client = Parameters<(typeof CHAT_CLOSE_HANDLERS)['chat close']>[0]['client']

function client(call: ReturnType<typeof vi.fn>): Client {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: only call is used.
  return { call, isRemote: false } as unknown as Client
}

function close(flags: [string, string][], call: ReturnType<typeof vi.fn>) {
  return CHAT_CLOSE_HANDLERS['chat close']({
    flags: new Map(flags),
    client: client(call),
    cwd: process.cwd(),
    json: true
  })
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('orca chat close', () => {
  it('is a destructive chat command that takes only --session', () => {
    const spec = CHAT_COMMAND_SPECS.find((entry) => entry.path.join(' ') === 'chat close')
    expect(spec).toMatchObject({ destructive: true })
    expect(spec?.allowedFlags).toContain('session')
    expect(spec?.allowedFlags).not.toContain('name')
  })

  it('closes the chat agent list names by its orca_session_id address', async () => {
    const call = vi.fn(async () => ({ id: 'r1', ok: true, result: { ok: true } }))
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    await close([['session', `orca_session_id:${SESSION}`]], call)
    expect(call).toHaveBeenCalledWith('agentSession.close', { sessionId: SESSION })
    expect(JSON.parse(String(log.mock.calls[0]?.[0]))).toMatchObject({
      ok: true,
      result: { sessionId: SESSION, closed: true }
    })
  })

  it('never falls back to the chat it runs in', async () => {
    vi.stubEnv('ORCA_AGENT_SESSION_ID', SESSION)
    const call = vi.fn()
    await expect(close([], call)).rejects.toMatchObject({
      code: 'invalid_argument',
      message: 'Missing required --session'
    })
    expect(call).not.toHaveBeenCalled()
  })

  it('says what the host refusals mean', async () => {
    const unknown = vi.fn(async () => {
      throw new RuntimeClientError('runtime_error', 'agent_session_identity_required')
    })
    await expect(close([['session', SESSION]], unknown)).rejects.toMatchObject({
      code: 'agent_session_identity_required',
      message: `No chat with session id ${SESSION} on this host.`
    })
    const old = vi.fn(async () => {
      throw new RuntimeClientError('method_not_found', 'Unknown method')
    })
    await expect(close([['session', SESSION]], old)).rejects.toMatchObject({
      code: 'incompatible_runtime'
    })
  })
})
