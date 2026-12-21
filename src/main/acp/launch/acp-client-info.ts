import type { Implementation } from '../generated/acp-protocol.generated'
import type { AcpSessionRuntimeOptions } from '../protocol/acp-session-runtime-options'
import type { AcpLaunchSpec } from './acp-launch-contract'

/** The identity initialize sends to a spec's agent. Fork (hub EW1346): ACP's clientInfo is
 *  optional and the agent's CLI in a terminal names no client, so Orca names none unless the
 *  spec sets one. */
export function acpClientInfo(spec: Pick<AcpLaunchSpec, 'clientInfo'>): Implementation | undefined {
  return spec.clientInfo
}

/** Shared client identity and protocol error rules derived from an ACP launch spec. */
export function acpConnectionProtocolOptions(
  spec: Pick<AcpLaunchSpec, 'clientInfo' | 'dialect'>
): {
  clientInfo?: Implementation
  nonAuthServerError?: AcpSessionRuntimeOptions['nonAuthServerError']
} {
  return {
    clientInfo: acpClientInfo(spec),
    nonAuthServerError: spec.dialect.nonAuthServerError
  }
}
