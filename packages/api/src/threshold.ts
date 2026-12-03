// Pragul t-din-n al trustees: câți dintre ei ajung la decriptarea rezultatului.

import { ApiError } from './contract/index.js'

/**
 * Pragul cerut la crearea scrutinului: lipsă sau egal cu n înseamnă „toți” (null, protocolul n-din-n);
 * altfel între 2 și n − 1, ca un singur trustee să nu poată decripta nimic de unul singur.
 */
export function parseThreshold(value: unknown, trustees: number): number | null {
  if (value === undefined || value === null || value === trustees) return null
  if (!Number.isInteger(value) || (value as number) < 2 || (value as number) > trustees) {
    throw new ApiError(
      400,
      trustees < 3 ? 'Pragul t-din-n cere cel puțin trei trustees (cu doi, decriptarea îi cere pe amândoi)' : `Pragul trebuie să fie între 2 și ${trustees}`,
    )
  }
  return value as number
}

/** „toți cei 3 trustees”, „oricare 2 din 3 trustees”. */
export const thresholdLabel = (threshold: number | null, trustees: number) =>
  threshold === null ? (trustees === 1 ? 'trustee-ul unic' : `toți cei ${trustees} trustees`) : `oricare ${threshold} din ${trustees} trustees`
