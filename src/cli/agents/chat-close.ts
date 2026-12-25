// Fork (hub EW1346): `orca chat close` closes a chat as its tab's Close button does. Unlike
// `chat rename` it never defaults to the calling chat: an agent that left out --session would
// close itself mid-turn.

import type { CommandHandler } from '../dispatch/dispatch'
import { getRequiredStringFlag } from '../arguments/flags'
import { printResult } from '../output/command-result-output'
import { RuntimeClientError } from '../runtime/connection/types'
import { normalizeAgentReference } from '../tab-reference/copied-tab-reference'
import { parseOrcaSessionAddress } from '../../shared/agent-session/identity/orca-session-address'

export const CHAT_CLOSE_HANDLERS: Record<string, CommandHandler> = {
  'chat close': async ({ flags, client, json }) => {
    // Accept copied chat tab IDs and the `orca_session_id:` address `orca agent list` prints.
    const reference = normalizeAgentReference(getRequiredStringFlag(flags, 'session'))
    const sessionId = parseOrcaSessionAddress(reference) ?? reference
    const response = await client
      .call<{ ok: true }>('agentSession.close', { sessionId })
      .catch((error: unknown) => {
        throw explainCloseRefusal(error, sessionId)
      })
    printResult(
      { ...response, result: { sessionId, closed: true } },
      json,
      (value) => `Closed chat ${value.sessionId}.`
    )
  }
}

// The host answers with bare wire codes; say what they mean for this command.
function explainCloseRefusal(error: unknown, sessionId: string): unknown {
  if (!(error instanceof RuntimeClientError)) {
    return error
  }
  if (error.message === 'agent_session_identity_required') {
    return new RuntimeClientError(
      'agent_session_identity_required',
      `No chat with session id ${sessionId} on this host.`
    )
  }
  if (
    error.message === 'structured_agent_session_unsupported' ||
    error.code === 'method_not_found'
  ) {
    return new RuntimeClientError(
      'incompatible_runtime',
      'This Orca host cannot close chats from the CLI. Update Orca on that host to the personal fork build, or check that it has chats turned on.'
    )
  }
  return error
}
