import { setMainHttpClient, type MainHttpClient } from '../../../network/http-client'
import type { NetworkProxySettings } from '../../../../shared/network/network-proxy'

// Fork (hub EW1276): a Claude login's OAuth requests leave only through Claude's proxy, so tests give every login one.
export const TEST_PROXY: NetworkProxySettings = {
  httpProxyUrl: 'http://127.0.0.1:7890',
  httpProxyBypassRules: ''
}

export type ProxyRead = () => Promise<NetworkProxySettings | null>

// Claude OAuth requests go out only through fetchThroughProxy; hand them to the test's fetch.
export function setRoutedHttpClient(client: MainHttpClient): void {
  setMainHttpClient({
    ...client,
    fetchThroughProxy: (_proxy, url, init) => client.fetch(url, init)
  })
}
