import { withTimeout } from '../../../../shared/concurrency/promise-timeout-fallback'
import { withRelayInvite } from './pairing/runtime-relay-test-invite'
import { RuntimeRpcMobilePairing } from './runtime-rpc-mobile-pairing'
import type { PairingOfferUnavailable } from './runtime-rpc-pairing-types'

// How long a mint waits for an on-demand Relay install before reporting it missing.
const RELAY_PROVIDER_INSTALL_WAIT_MS = 15_000

export type RuntimeRelayPairingOffer =
  | PairingOfferUnavailable
  | { available: true; pairingUrl: string; endpoint: string; deviceId: string }

export class RuntimeRpcRuntimeRelayPairing extends RuntimeRpcMobilePairing {
  /**
   * A server-sharing link that reaches this desktop through Orca Relay, as a phone QR does. The
   * direct endpoint stays loopback: the relay carries the traffic, so the listener never widens.
   */
  async createRuntimeRelayPairingOffer(args: {
    name?: string
    rotate?: boolean
  }): Promise<RuntimeRelayPairingOffer> {
    const direct = this.createPairingOffer({
      address: '127.0.0.1',
      rotate: args.rotate,
      name: args.name,
      scope: 'runtime',
      reach: 'this-computer'
    })
    if (!direct.available) {
      return direct
    }
    const offer = await withRelayInvite(direct, {
      provider: async () => {
        const install = this.mobileRelayPairingProviderInstaller
        if (!this.mobileRelayPairingProvider && install) {
          await withTimeout(install(), RELAY_PROVIDER_INSTALL_WAIT_MS, undefined)
        }
        return this.mobileRelayPairingProvider
      },
      bind: (deviceId, binding) => this.setRelayDeviceBinding(deviceId, binding),
      retain: (deviceId, binding) => this.queueOrRetainRelayDeviceRevoke(deviceId, binding)
    })
    return offer.available
      ? {
          available: true,
          pairingUrl: offer.pairingUrl,
          endpoint: offer.endpoint,
          deviceId: offer.deviceId
        }
      : offer
  }
}
