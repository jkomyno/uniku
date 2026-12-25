import { HEX_CODES, HEX_VALUES } from '../../common/hex'
import { BufferError, ParseError } from '../../errors'
import type { IdGenerator } from '../../generators'

const UUID_BYTE_LENGTH = 16
const UUID_STRING_LENGTH = 36

// Where each byte's first hex digit sits in the canonical string.
const BYTE_POSITIONS: number[] = [0, 2, 4, 6, 9, 11, 14, 16, 19, 21, 24, 26, 28, 30, 32, 34]
const DASH = 45

export function formatUuid(bytes: Uint8Array): string {
  if (bytes.length !== UUID_BYTE_LENGTH) {
    throw new BufferError(
      'BYTES_INVALID_LENGTH',
      `UUID bytes must be exactly ${UUID_BYTE_LENGTH} bytes, got ${bytes.length}`,
      {
        strategy: 'uuid',
      },
    )
  }

  return formatUuidUnchecked(bytes)
}

/**
 * Format 16 bytes without checking their length.
 *
 * Bytes 6 and 8 hold the version and variant, so callers can override them without a copy.
 *
 * Building the string in one call matters: V8 defers concatenation, then pays for it when the ID
 * is first read.
 */
export function formatUuidUnchecked(
  bytes: Uint8Array,
  versionByte: number = bytes[6],
  variantByte: number = bytes[8],
): string {
  const byte0 = HEX_CODES[bytes[0]]
  const byte1 = HEX_CODES[bytes[1]]
  const byte2 = HEX_CODES[bytes[2]]
  const byte3 = HEX_CODES[bytes[3]]
  const byte4 = HEX_CODES[bytes[4]]
  const byte5 = HEX_CODES[bytes[5]]
  const byte6 = HEX_CODES[versionByte]
  const byte7 = HEX_CODES[bytes[7]]
  const byte8 = HEX_CODES[variantByte]
  const byte9 = HEX_CODES[bytes[9]]
  const byte10 = HEX_CODES[bytes[10]]
  const byte11 = HEX_CODES[bytes[11]]
  const byte12 = HEX_CODES[bytes[12]]
  const byte13 = HEX_CODES[bytes[13]]
  const byte14 = HEX_CODES[bytes[14]]
  const byte15 = HEX_CODES[bytes[15]]

  return String.fromCharCode(
    byte0 >> 8,
    byte0 & 0xff,
    byte1 >> 8,
    byte1 & 0xff,
    byte2 >> 8,
    byte2 & 0xff,
    byte3 >> 8,
    byte3 & 0xff,
    DASH,
    byte4 >> 8,
    byte4 & 0xff,
    byte5 >> 8,
    byte5 & 0xff,
    DASH,
    byte6 >> 8,
    byte6 & 0xff,
    byte7 >> 8,
    byte7 & 0xff,
    DASH,
    byte8 >> 8,
    byte8 & 0xff,
    byte9 >> 8,
    byte9 & 0xff,
    DASH,
    byte10 >> 8,
    byte10 & 0xff,
    byte11 >> 8,
    byte11 & 0xff,
    byte12 >> 8,
    byte12 & 0xff,
    byte13 >> 8,
    byte13 & 0xff,
    byte14 >> 8,
    byte14 & 0xff,
    byte15 >> 8,
    byte15 & 0xff,
  )
}

export function parseUuid(value: string): Uint8Array {
  return parseUuidFor(value, 'uuid')
}

/** Whether the 16 canonical bytes carry the RFC 9562 version 7 and `10xx` variant bits. */
export function isUuidVersion7(bytes: Uint8Array): boolean {
  return bytes[6] >> 4 === 7 && (bytes[8] & 0xc0) === 0x80
}

/**
 * Whether the 16 canonical bytes are the NIL (all `0x00`) or MAX (all `0xff`) sentinel.
 *
 * RFC 9562 defines both without a version or variant, so version-specific helpers must
 * accept them as well as values of their own version.
 */
export function isNilOrMaxBytes(bytes: Uint8Array): boolean {
  for (let i = 1; i < bytes.length; i += 1) {
    if (bytes[i] !== bytes[0]) {
      return false
    }
  }

  return bytes[0] === 0x00 || bytes[0] === 0xff
}

/** Parse a UUID string of any version, attributing errors to `strategy`. */
export function parseUuidFor(value: string, strategy: IdGenerator): Uint8Array {
  if (value.length !== UUID_STRING_LENGTH) {
    throw new ParseError('INVALID_LENGTH', `UUID string must be 36 characters, got ${value.length}`, {
      strategy,
    })
  }

  // Validate separator positions directly (more efficient than full loop)
  if (value[8] !== '-' || value[13] !== '-' || value[18] !== '-' || value[23] !== '-') {
    throw new ParseError(
      'INVALID_FORMAT',
      `UUID string has invalid separators at positions 8, 13, 18, 23. Received: "${value}"`,
      { strategy },
    )
  }

  const bytes = new Uint8Array(UUID_BYTE_LENGTH)
  let digits = 0

  for (let i = 0; i < UUID_BYTE_LENGTH; i += 1) {
    const position = BYTE_POSITIONS[i]
    const high = HEX_VALUES[value.charCodeAt(position)]
    const low = HEX_VALUES[value.charCodeAt(position + 1)]
    digits |= high | low
    bytes[i] = (high << 4) | low
  }

  // Valid digits never set a bit above the low nibble, so one check covers all 32.
  if (digits > 0xf) {
    const invalid = BYTE_POSITIONS.flatMap((position) => [position, position + 1]).find(
      (position) => HEX_VALUES[value.charCodeAt(position)] > 0xf,
    )
    throw new ParseError('INVALID_CHAR', `UUID string contains invalid hex character at position ${invalid}`, {
      strategy,
    })
  }

  return bytes
}
