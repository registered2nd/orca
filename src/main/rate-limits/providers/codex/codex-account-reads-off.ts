import type { ProviderRateLimits } from '../../../../shared/agent-usage/rate-limits/rate-limit-types'

/** Fork (hub EW1276): Orca itself sends no Codex account's token. Its usage meter, reset-credit
 *  reads and spends, and a native chat's usage read would each reach ChatGPT's backend directly,
 *  outside the route Switchy gives the account, so they stay off; Switchy reads Codex usage. */
export const ORCA_SENDS_NO_CODEX_ACCOUNT_READS: boolean = true

export const CODEX_ACCOUNT_READS_OFF_MESSAGE = 'Codex usage is read by Switchy, not by this Orca.'

/** The meter's reading while Orca's own Codex reads are off; null when they are on. */
export function codexAccountReadsOff(): ProviderRateLimits | null {
  return ORCA_SENDS_NO_CODEX_ACCOUNT_READS
    ? {
        provider: 'codex',
        session: null,
        weekly: null,
        updatedAt: Date.now(),
        error: CODEX_ACCOUNT_READS_OFF_MESSAGE,
        status: 'unavailable'
      }
    : null
}

/** Refuses an account call (a reset-credit spend) before it reaches Codex while Orca's own reads are off. */
export function throwIfCodexAccountReadsOff(): void {
  if (ORCA_SENDS_NO_CODEX_ACCOUNT_READS) {
    throw new Error(CODEX_ACCOUNT_READS_OFF_MESSAGE)
  }
}
