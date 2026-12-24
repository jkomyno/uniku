/**
 * Turn a missing timestamp into one that every format rejects.
 *
 * Generators read an undefined `msecs` as "now", which would make a wrong but plausible bound.
 */
export function requireMsecs(msecs: number): number {
  return msecs ?? Number.NaN
}

/** Fillers for the random field of the lowest and highest ID in a time window. Never write to them. */
export const LOWEST_RANDOM: Uint8Array = new Uint8Array(16)
export const HIGHEST_RANDOM: Uint8Array = new Uint8Array(16).fill(0xff)
