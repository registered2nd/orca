import type {
  AppFunctionsListResult,
  AppIpcInvokeResult
} from '../../../../../shared/app-functions-contract'
import {
  AppFunctionsInvokeIpcParams,
  AppFunctionsListParams
} from '../../../../../shared/rpc-contract/app-functions/app-functions-params'
import { getAppIpcHost } from '../../../../app-functions/app-ipc-host'
import {
  invokeAppIpcFunction,
  listAppFunctions,
  type ListedRpcMethod
} from '../../../../app-functions/app-function-listing'
import { defineMethod, type RpcTypedMethod } from '../../core'

let servedRpcMethods: Promise<readonly ListedRpcMethod[]> | null = null

// Why the dispatch groups, not ALL_RPC_METHODS: they partition the same methods, and loading each
// group on its own keeps every method module out of one lazy chunk (main-chunk-budget-guard).
function loadServedRpcMethods(): Promise<readonly ListedRpcMethod[]> {
  servedRpcMethods ??= import('../eager-rpc-method-registry')
    .then(async ({ DEFAULT_RPC_DISPATCH_CONFIG: config }) => [
      ...config.methods,
      ...(await Promise.all(config.lazyGroups.map((group) => group.load()))).flat()
    ])
    .catch((error: unknown) => {
      servedRpcMethods = null
      throw error
    })
  return servedRpcMethods
}

// Why annotated: the list handler reads the registry these methods belong to, so an inferred type
// would be circular.
type AppFunctionMethods = readonly [
  RpcTypedMethod<
    'appFunctions.list',
    typeof AppFunctionsListParams,
    Promise<AppFunctionsListResult>
  >,
  RpcTypedMethod<
    'appFunctions.invokeIpc',
    typeof AppFunctionsInvokeIpcParams,
    Promise<AppIpcInvokeResult>
  >
]

// Why pairing-admin: a UI function can do anything the desktop can, and this is the one permission
// no paired client is ever granted, so only this host's own CLI and desktop reach these.
export const APP_FUNCTION_METHODS: AppFunctionMethods = [
  defineMethod({
    name: 'appFunctions.list',
    permission: 'pairing-admin',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AppFunctionsListParams,
    handler: async (params) =>
      listAppFunctions({
        host: getAppIpcHost(),
        rpcMethods: await loadServedRpcMethods(),
        name: params?.name
      })
  }),
  defineMethod({
    name: 'appFunctions.invokeIpc',
    permission: 'pairing-admin',
    share: 'not-shared',
    callers: { phone: 'refused', teammate: 'refused' },
    params: AppFunctionsInvokeIpcParams,
    handler: (params) => invokeAppIpcFunction(getAppIpcHost(), params.channel, params.args)
  })
]
