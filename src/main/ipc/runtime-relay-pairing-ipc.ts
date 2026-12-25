import { ipcMain } from 'electron'
import type { OrcaRuntimeRpcServer } from '../runtime/rpc/server/runtime-rpc'
import { createRuntimeRelayPairingOffer } from '../runtime/rpc/server/pairing/runtime-relay-pairing-offer'
import { registerLazyMobileHandlers } from './register-lazy-mobile-handlers'

/** The phone pairing handlers, plus the relay link a desktop or CLI client pairs with. */
export function registerMobileAndRuntimeRelayPairingHandlers(
  rpcServer: OrcaRuntimeRpcServer,
  dependencies: Parameters<typeof registerLazyMobileHandlers>[1]
): void {
  registerLazyMobileHandlers(rpcServer, dependencies)
  registerRuntimeRelayPairingHandler(rpcServer)
}

// Why its own channel: the direct-address link widens the listener; a relay link never does.
export function registerRuntimeRelayPairingHandler(rpcServer: OrcaRuntimeRpcServer): void {
  ipcMain.handle(
    'mobile:getRuntimeRelayPairingUrl',
    async (_event, args?: { rotate?: boolean }) => {
      const offer = await createRuntimeRelayPairingOffer(rpcServer, {
        rotate: args?.rotate,
        name: `Runtime ${new Date().toLocaleDateString()} (Relay)`
      })
      return offer.available
        ? {
            available: true as const,
            pairingUrl: offer.pairingUrl,
            endpoint: offer.endpoint,
            deviceId: offer.deviceId
          }
        : { available: false as const, reason: offer.reason, guidance: offer.guidance }
    }
  )
}
