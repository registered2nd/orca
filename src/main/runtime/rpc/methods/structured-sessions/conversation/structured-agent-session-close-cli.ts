// Fork (hub EW1346): `orca chat close` closes a chat as its tab's Close button does. The CLI names
// a chat by the ID `orca agent list` prints (its /clear root) and, paired, asks for close alone,
// as it asks for rename alone: closing reads no journal.

import type { RpcContext } from '../../../core'
import { isAgentRpcCaller } from '../../../callers/rpc-caller-identity'
import { AGENT_SESSION_CLOSE_ONLY_CLIENT_CAPABILITY } from '../../../../../../shared/agent-session/capabilities/agent-session-close-only-capability'
import { agentSessionRefusalError } from '../../../../../../shared/agent-session/failures/agent-session-wire-refusals'
import { getStructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-registry'
import type { StructuredAgentSessionHost } from '../../../../../native-chat/agent-session-wire/host/structured-agent-session-host'
import { structuredAgentSessionHostRefusal } from '../../../../agent-session/installation/structured-agent-session-host-refusal'
import {
  lineageLiveSession,
  readAgentSessionRecordStore
} from '../../../../orchestration/addressing/session-lineage/structured-session-lineage'
import {
  requireStructuredCapability,
  requireStructuredCleanupHost
} from '../creation/structured-agent-session-gate'

function closeOnlyClient(ctx: RpcContext): boolean {
  return (
    ctx.clientKind === 'runtime' &&
    ctx.clientCapabilities?.includes(AGENT_SESSION_CLOSE_ONLY_CLIENT_CAPABILITY) === true
  )
}

function cliCaller(ctx: RpcContext): boolean {
  return isAgentRpcCaller(ctx.caller) || closeOnlyClient(ctx)
}

export function requireCloseCapability(ctx: RpcContext): void {
  if (!closeOnlyClient(ctx)) {
    requireStructuredCapability(ctx)
  }
}

export function requireCloseHost(ctx: RpcContext): StructuredAgentSessionHost {
  if (!closeOnlyClient(ctx)) {
    return requireStructuredCleanupHost(ctx)
  }
  const host = getStructuredAgentSessionHost()
  if (host) {
    return host
  }
  throw (
    structuredAgentSessionHostRefusal() ??
    agentSessionRefusalError('structured_agent_session_unsupported', { reason: 'hostDisabled' })
  )
}

/** The session the close is for. A CLI caller means the chat running the named lineage now and
 *  must name one this host has; windows and phones name the exact session their tab holds. */
export function closeTargetSessionId(ctx: RpcContext, sessionId: string): string {
  if (!cliCaller(ctx)) {
    return sessionId
  }
  const store = readAgentSessionRecordStore()
  const live = (store && lineageLiveSession(store, sessionId)?.sessionId) ?? sessionId
  const host = getStructuredAgentSessionHost()
  if (host && host.deps.store.getConversation(live) === null) {
    throw new Error('agent_session_identity_required')
  }
  return live
}
