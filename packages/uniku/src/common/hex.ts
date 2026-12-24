/** The two lowercase hex digits of every byte value, packed as `high << 8 | low` ASCII codes. */
export const HEX_CODES: number[] = /*@__PURE__*/ Array.from({ length: 256 }, (_, byte) => {
  const hex = byte.toString(16).padStart(2, '0')
  return (hex.charCodeAt(0) << 8) | hex.charCodeAt(1)
})

const INVALID = 0xff

/**
 * The value of every hex digit, in either case, and 255 for every other character.
 *
 * Covering each UTF-16 code unit `charCodeAt` can return costs 64 KiB once at module load and
 * lets decoders skip a range check per character.
 */
export const HEX_VALUES: Uint8Array = /*@__PURE__*/ (() => {
  const values = new Uint8Array(0x10000).fill(INVALID)
  for (let value = 0; value < 16; value += 1) {
    const digit = value.toString(16)
    values[digit.charCodeAt(0)] = value
    values[digit.toUpperCase().charCodeAt(0)] = value
  }
  return values
})()
