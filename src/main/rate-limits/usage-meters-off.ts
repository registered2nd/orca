import type {
  CopilotAccountStatus,
  ProviderRateLimits
} from '../../shared/agent-usage/rate-limits/rate-limit-types'
import { disabledUsageSnapshot } from './service/disabled-usage-snapshot'

/** Fork (hub EW1346): Orca reads no provider's usage, quota, billing or rate limits on its own.
 *  Every status-bar meter stays off, so nothing polls, refreshes on focus or wake, or sweeps
 *  inactive accounts; Switchy reads usage. The usage policy reports every provider disabled,
 *  Claude's OAuth usage reads stay off, and each provider's usage read returns the off reading
 *  before it reaches the provider. A chat's `/usage` (Claude's, through its proxy) stays. */
export const ORCA_READS_NO_PROVIDER_USAGE: boolean = true

/** A meter's reading while Orca's own usage reads are off: settled and empty, not an error. */
export function usageMeterOff(provider: ProviderRateLimits['provider']): ProviderRateLimits {
  return { ...disabledUsageSnapshot(provider), status: 'unavailable' }
}

/** Copilot's usage resolution while the reads are off: no `gh` call and no sign-in read. */
export function copilotUsageOff(): {
  configured: boolean
  rateLimits: ProviderRateLimits
  accountStatus: CopilotAccountStatus
} {
  return {
    configured: false,
    rateLimits: usageMeterOff('copilot'),
    accountStatus: {
      signedIn: false,
      login: null,
      host: null,
      planType: null,
      source: null,
      mismatchLogin: null,
      error: null
    }
  }
}
