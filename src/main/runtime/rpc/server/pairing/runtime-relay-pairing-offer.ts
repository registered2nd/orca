import type { OrcaRuntimeRpcServer } from '../runtime-rpc'
import type { PairingOfferUnavailable } from '../runtime-rpc-pairing-types'

export type RuntimeRelayPairingOffer =
  | PairingOfferUnavailable
  | { available: true; pairingUrl: string; endpoint: string; deviceId: string }

/**
 * A server-sharing link that reaches this desktop through Orca Relay, as a phone QR does. The
 * direct endpoint stays loopback: the relay carries the traffic, so the listener never widens.
 */
export async function createRuntimeRelayPairingOffer(
  server: Pick<OrcaRuntimeRpcServer, 'createPairingOffer' | 'withRelayInvite'>,
  args: { name?: string; rotate?: boolean }
): Promise<RuntimeRelayPairingOffer> {
  const direct = server.createPairingOffer({
    address: '127.0.0.1',
    rotate: args.rotate,
    name: args.name,
    scope: 'runtime',
    reach: 'this-computer'
  })
  if (!direct.available) {
    return direct
  }
  const offer = await server.withRelayInvite(direct)
  return offer.available
    ? {
        available: true,
        pairingUrl: offer.pairingUrl,
        endpoint: offer.endpoint,
        deviceId: offer.deviceId
      }
    : offer
}
