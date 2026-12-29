import { describe, expect, it } from 'vitest'
import { denyRpcMethodForCaller, type RpcCallerScope } from './rpc-caller-scope'

const RELAYED: RpcCallerScope = { kind: 'runtime-paired', grants: [], relayCredentialSelf: true }
const DIRECT: RpcCallerScope = { kind: 'runtime-paired', grants: [] }

describe('runtime-paired callers and their own relay credential', () => {
  it('may install and confirm the relay credential of the device they authenticated as', () => {
    expect(
      denyRpcMethodForCaller(RELAYED, 'pairing.provisionRelay', 'pairing-admin', undefined)
    ).toBeNull()
    expect(
      denyRpcMethodForCaller(RELAYED, 'pairing.getEndpoints', 'pairing-admin', undefined)
    ).toBeNull()
  })

  it('still cannot reach any other pairing administration', () => {
    expect(
      denyRpcMethodForCaller(RELAYED, 'appFunctions.invokeIpc', 'pairing-admin', undefined)
    ).not.toBeNull()
    expect(
      denyRpcMethodForCaller(DIRECT, 'pairing.provisionRelay', 'pairing-admin', undefined)
    ).not.toBeNull()
    expect(
      denyRpcMethodForCaller(
        { kind: 'mobile', delegated: true },
        'pairing.provisionRelay',
        'pairing-admin',
        undefined
      )
    ).not.toBeNull()
  })
})
