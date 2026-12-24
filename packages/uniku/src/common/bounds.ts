/** Fillers for the random field of the lowest and highest ID in a time window. Never write to them. */
export const LOWEST_RANDOM: Uint8Array = new Uint8Array(16)
export const HIGHEST_RANDOM: Uint8Array = new Uint8Array(16).fill(0xff)
