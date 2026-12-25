import { alphabetCodes } from '../common/base32'
import { writeTimestamp32 } from '../common/bytes'
import { BufferError, ParseError } from '../errors'

/**
 * Base62 encoding/decoding for KSUID.
 * Alphabet: 0-9A-Za-z (standard Base62 ordering)
 *
 * KSUID binary format: 20 bytes (160 bits)
 * - 4 bytes: timestamp (seconds since KSUID epoch)
 * - 16 bytes: payload (cryptographically random)
 *
 * String format: 27 characters of Base62
 */

// Base62 alphabet: digits (0-9), uppercase (A-Z), lowercase (a-z)
const BASE62_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const BASE62_CODES = alphabetCodes(BASE62_ALPHABET)
const BASE = 62
const KSUID_BYTES = 20
const KSUID_STRING_LEN = 27

// The 160-bit value is held as five big-endian 32-bit limbs and converted three digits at a time.
// 62^3 keeps every intermediate below 2^50, inside the range where doubles are exact, so neither
// direction needs BigInt.
const LIMB_COUNT = 5
const LIMB = 0x100000000
const GROUP_DIGITS = 3
const GROUP = BASE ** GROUP_DIGITS

// Reused per call. Safe because both directions finish with them synchronously.
const limbs = [0, 0, 0, 0, 0]
const digits = new Uint8Array(KSUID_STRING_LEN)

// Pre-computed decode table covering every UTF-16 code unit charCodeAt can
// return, so lookups never go out of bounds and a single `=== 255` check
// rejects invalid input (including non-ASCII) without a per-character range
// check. Costs 64 KiB once at module load; valid inputs only touch the first
// 128 bytes, so cache behavior is unaffected.
// Note: Base62 is case-sensitive - 'A' (value 10) and 'a' (value 36) are different
const DECODING = new Uint8Array(65536)
DECODING.fill(255) // 255 = invalid marker

for (let i = 0; i < BASE62_ALPHABET.length; i += 1) {
  DECODING[BASE62_ALPHABET.charCodeAt(i)] = i
}

/**
 * Encode a 20-byte KSUID to a 27-character Base62 string.
 */
export function encodeBase62(bytes: Uint8Array): string {
  if (bytes.length !== KSUID_BYTES) {
    throw new BufferError(
      'BYTES_INVALID_LENGTH',
      `KSUID bytes must be exactly ${KSUID_BYTES} bytes, got ${bytes.length}`,
      { strategy: 'ksuid' },
    )
  }

  for (let i = 0; i < LIMB_COUNT; i += 1) {
    const at = i * 4
    limbs[i] = ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0
  }

  // Divide by 62^3 repeatedly. Each remainder holds three digits, least significant group first.
  let leading = 0
  for (let at = KSUID_STRING_LEN - GROUP_DIGITS; at >= 0; at -= GROUP_DIGITS) {
    let remainder = 0
    for (let i = leading; i < LIMB_COUNT; i += 1) {
      const value = remainder * LIMB + limbs[i]
      limbs[i] = Math.floor(value / GROUP)
      remainder = value - limbs[i] * GROUP
    }
    while (limbs[leading] === 0) {
      leading += 1
    }

    const upper = Math.floor(remainder / BASE)
    const first = Math.floor(upper / BASE)
    digits[at] = BASE62_CODES[first]
    digits[at + 1] = BASE62_CODES[upper - first * BASE]
    digits[at + 2] = BASE62_CODES[remainder - upper * BASE]
  }

  // Building the string in one call matters: V8 defers concatenation, then pays for it when the
  // ID is first read.
  return String.fromCharCode(
    digits[0],
    digits[1],
    digits[2],
    digits[3],
    digits[4],
    digits[5],
    digits[6],
    digits[7],
    digits[8],
    digits[9],
    digits[10],
    digits[11],
    digits[12],
    digits[13],
    digits[14],
    digits[15],
    digits[16],
    digits[17],
    digits[18],
    digits[19],
    digits[20],
    digits[21],
    digits[22],
    digits[23],
    digits[24],
    digits[25],
    digits[26],
  )
}

/**
 * Decode a 27-character Base62 string to a 20-byte KSUID.
 */
export function decodeBase62(str: string): Uint8Array {
  if (str.length !== KSUID_STRING_LEN) {
    throw new ParseError('INVALID_LENGTH', `KSUID string must be ${KSUID_STRING_LEN} characters, got ${str.length}`, {
      strategy: 'ksuid',
    })
  }

  for (let i = 0; i < KSUID_STRING_LEN; i += 1) {
    const value = DECODING[str.charCodeAt(i)]
    if (value === 255) {
      throw new ParseError('INVALID_CHAR', `Invalid KSUID character: ${str[i]}`, { strategy: 'ksuid' })
    }
    digits[i] = value
  }

  limbs.fill(0)
  for (let at = 0; at < KSUID_STRING_LEN; at += GROUP_DIGITS) {
    let carry = (digits[at] * BASE + digits[at + 1]) * BASE + digits[at + 2]
    for (let i = LIMB_COUNT - 1; i >= 0; i -= 1) {
      const value = limbs[i] * GROUP + carry
      carry = Math.floor(value / LIMB)
      limbs[i] = value - carry * LIMB
    }
    if (carry > 0) {
      throw new ParseError('VALUE_OUT_OF_RANGE', 'KSUID string exceeds 160-bit range', { strategy: 'ksuid' })
    }
  }

  const bytes = new Uint8Array(KSUID_BYTES)
  for (let i = 0; i < LIMB_COUNT; i += 1) {
    writeTimestamp32(bytes, i * 4, limbs[i])
  }
  return bytes
}
