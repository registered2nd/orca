import { describe, expect, it } from 'vitest'
import { denyRpcMethodForCaller } from '../../callers/rpc-caller-scope'
import { APP_FUNCTION_METHODS } from './app-functions'

describe('app function RPC methods', () => {
  it("are reachable by this host only, never by a paired client, a phone or a shared agent's teammate", () => {
    for (const { name, permission, share } of APP_FUNCTION_METHODS) {
      expect(denyRpcMethodForCaller({ kind: 'owner' }, name, permission, share)).toBeNull()
      expect(
        denyRpcMethodForCaller(
          { kind: 'runtime-paired', grants: ['desktop-control'] },
          name,
          permission,
          share
        )
      ).not.toBeNull()
      expect(denyRpcMethodForCaller({ kind: 'mobile' }, name, permission, share)).not.toBeNull()
      for (const workspaceTier of [undefined, true] as const) {
        expect(
          denyRpcMethodForCaller(
            { kind: 'bot-share', botId: 'b1', accountId: 'a1', workspaceTier },
            name,
            permission,
            share
          )
        ).not.toBeNull()
      }
    }
  })

  it('list themselves among the RPC functions', async () => {
    const list = APP_FUNCTION_METHODS[0]
    const result = await list.handler({ name: 'appFunctions.invokeIpc' }, {} as never)

    expect(result.functions).toEqual([
      expect.objectContaining({ kind: 'rpc', name: 'appFunctions.invokeIpc', exposedByCli: false })
    ])
    // Why the long timeout: the call-time import loads the whole RPC method graph, slow under vitest.
  }, 120_000)
})
