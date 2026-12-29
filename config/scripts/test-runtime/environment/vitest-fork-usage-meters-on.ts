import { vi } from 'vitest'
import type * as UsageMetersOff from '../../../../src/main/rate-limits/usage-meters-off'

// Fork (hub EW1346): Orca reads no provider usage (src/main/rate-limits/usage-meters-off.ts).
// Upstream's tests exercise those reads, so they run with ORCA_READS_NO_PROVIDER_USAGE false;
// the fork's own usage-meters-off test unmocks it and checks the switch as shipped.
vi.doMock('../../../../src/main/rate-limits/usage-meters-off', async (importOriginal) => ({
  ...(await importOriginal<typeof UsageMetersOff>()),
  ORCA_READS_NO_PROVIDER_USAGE: false
}))
