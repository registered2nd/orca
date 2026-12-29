// Fork (hub EW1346): agentSession.close as `orca chat close` calls it, locally and paired.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AGENT_LAUNCH_RUNTIME_CAPABILITY } from '../../../../../../shared/agent-launch/contracts/agent-launch-runtime-capability'
import { AGENT_SESSION_CLOSE_ONLY_CLIENT_CAPABILITY } from '../../../../../../shared/agent-session/capabilities/agent-session-close-only-capability'
import { AGENT_SESSION_RENAME_ONLY_CLIENT_CAPABILITY } from '../../../../../../shared/agent-session/capabilities/structured-agent-session-surface-capabilities'
import { setStructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import { noClientBrowserPages } from '../../../testing/no-client-browser-pages.test-fixtures'
import { STRUCTURED_AGENT_SESSION_CLOSE_METHOD } from './structured-agent-session-close-method'
import {
  call,
  clearStructuredHostStub,
  hostCalls,
  hostStub
} from '../protocol/structured-agent-session-rpc.test-fixture'
import {
  SESSION,
  STRUCTURED_MOBILE_CLIENT
} from '../protocol/structured-agent-session-rpc-client.test-fixture'

const CLEARED_ROOT = 'session-root-before-clear'
const UNKNOWN = 'session-nobody-has'

vi.mock(
  '../../../../orchestration/addressing/session-lineage/structured-session-lineage',
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    readAgentSessionRecordStore: () => ({}),
    lineageLiveSession: (_store: unknown, sessionId: string) =>
      sessionId === CLEARED_ROOT ? { sessionId: SESSION } : null
  })
)

const PAIRED_CLI = {
  clientKind: 'runtime' as const,
  clientCapabilities: [
    AGENT_LAUNCH_RUNTIME_CAPABILITY,
    AGENT_SESSION_RENAME_ONLY_CLIENT_CAPABILITY,
    AGENT_SESSION_CLOSE_ONLY_CLIENT_CAPABILITY
  ]
}

const CAPABILITY_MISSING = {
  ok: false,
  error: { message: 'structured_agent_session_unsupported' }
}

let closeChatTabs: ReturnType<typeof vi.fn>

async function expectClosed(response: ReturnType<typeof close>): Promise<void> {
  const reply = await response
  expect('error' in reply ? reply.error : undefined).toBeUndefined()
  expect(reply).toMatchObject({ ok: true, result: { ok: true } })
}

function close(sessionId: string, client?: Parameters<typeof call>[2]) {
  return call(
    'agentSession.close',
    { sessionId },
    client,
    {
      parts: {
        browser: noClientBrowserPages,
        layout: {
          answerLayoutWrite: async (request: () => Promise<object>) => ({
            ...(await request()),
            frameSeq: 0
          })
        },
        tabClose: { closeChatTabs }
      }
    },
    [STRUCTURED_AGENT_SESSION_CLOSE_METHOD]
  )
}

beforeEach(() => {
  setStructuredAgentSessionHost(hostStub())
  // The host's records: only SESSION exists.
  const store = Reflect.get(Reflect.get(hostCalls, 'deps'), 'store')
  store.getConversation = vi.fn((sessionId: string) =>
    sessionId === SESSION ? { sessionId, location: { workspaceId: 'workspace-1' } } : null
  )
  // No tab in the host's own list: the close goes straight to the host.
  closeChatTabs = vi.fn(async () => ({ hostList: false }))
})

afterEach(() => {
  clearStructuredHostStub()
})

describe('agentSession.close from the CLI', () => {
  it('closes the chat the local CLI names', async () => {
    await expectClosed(close(SESSION))
    expect(closeChatTabs).toHaveBeenCalledWith(expect.objectContaining({ sessionId: SESSION }))
    expect(hostCalls.close).toHaveBeenCalledWith(SESSION, 'user-close')
  })

  it('closes the session running a /clear root that agent list prints', async () => {
    await expectClosed(close(CLEARED_ROOT))
    expect(closeChatTabs).toHaveBeenCalledWith(expect.objectContaining({ sessionId: SESSION }))
    expect(hostCalls.close).toHaveBeenCalledWith(SESSION, 'user-close')
  })

  it('refuses a session id this host does not have, closing nothing', async () => {
    await expect(close(UNKNOWN)).resolves.toMatchObject({
      ok: false,
      error: { message: 'agent_session_identity_required' }
    })
    await expect(close(UNKNOWN, PAIRED_CLI)).resolves.toMatchObject({
      ok: false,
      error: { message: 'agent_session_identity_required' }
    })
    expect(closeChatTabs).not.toHaveBeenCalled()
    expect(hostCalls.close).not.toHaveBeenCalled()
  })

  it('admits a paired CLI that asks for close alone', async () => {
    await expectClosed(close(CLEARED_ROOT, PAIRED_CLI))
    expect(hostCalls.close).toHaveBeenCalledWith(SESSION, 'user-close')
  })

  it('refuses a paired CLI without the close capability, and a phone claiming it', async () => {
    const renameOnly = {
      ...PAIRED_CLI,
      clientCapabilities: PAIRED_CLI.clientCapabilities.slice(0, 2)
    }
    await expect(close(SESSION, renameOnly)).resolves.toMatchObject(CAPABILITY_MISSING)
    const phoneSpoofing = {
      clientKind: 'mobile' as const,
      clientCapabilities: [AGENT_SESSION_CLOSE_ONLY_CLIENT_CAPABILITY]
    }
    await expect(close(SESSION, phoneSpoofing)).resolves.toMatchObject(CAPABILITY_MISSING)
    expect(hostCalls.close).not.toHaveBeenCalled()
  })

  it('leaves a window or phone close of the exact session it names as it was', async () => {
    await expectClosed(close(CLEARED_ROOT, STRUCTURED_MOBILE_CLIENT))
    expect(hostCalls.close).toHaveBeenCalledWith(CLEARED_ROOT, 'user-close')
    await expectClosed(close(UNKNOWN, STRUCTURED_MOBILE_CLIENT))
    expect(hostCalls.close).toHaveBeenCalledWith(UNKNOWN, 'user-close')
  })
})
