import { setMainHttpClient, type MainHttpClient } from '../../../network/http-client'

// Fork (hub EW1276): Claude OAuth requests go out only through fetchThroughProxy; hand them to the test's fetch.
export function setRoutedHttpClient(client: MainHttpClient): void {
  setMainHttpClient({
    ...client,
    fetchThroughProxy: (_proxy, url, init) => client.fetch(url, init)
  })
}
