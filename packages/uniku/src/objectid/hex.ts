import { HEX_CODES, HEX_VALUES } from '../common/hex'
import { BufferError, ParseError } from '../errors'

/**
 * Hex encoding/decoding for ObjectID.
 * Alphabet: 0-9a-f (lowercase on encode, case-insensitive on decode)
 *
 * ObjectID binary format: 12 bytes (96 bits)
 * - 4 bytes: big-endian Unix timestamp in seconds
 * - 5 bytes: per-process random value
 * - 3 bytes: big-endian counter
 *
 * String format: 24 characters of hex
 */

const OBJECTID_BYTES = 12
const OBJECTID_STRING_LEN = 24

/**
 * Encode 12 ObjectID bytes to a 24-character lowercase hex string.
 */
export function encodeObjectIdHex(bytes: Uint8Array): string {
  if (bytes.length !== OBJECTID_BYTES) {
    throw new BufferError(
      'BYTES_INVALID_LENGTH',
      `ObjectID bytes must be exactly ${OBJECTID_BYTES} bytes, got ${bytes.length}`,
      { strategy: 'objectid' },
    )
  }

  const byte0 = HEX_CODES[bytes[0]]
  const byte1 = HEX_CODES[bytes[1]]
  const byte2 = HEX_CODES[bytes[2]]
  const byte3 = HEX_CODES[bytes[3]]
  const byte4 = HEX_CODES[bytes[4]]
  const byte5 = HEX_CODES[bytes[5]]
  const byte6 = HEX_CODES[bytes[6]]
  const byte7 = HEX_CODES[bytes[7]]
  const byte8 = HEX_CODES[bytes[8]]
  const byte9 = HEX_CODES[bytes[9]]
  const byte10 = HEX_CODES[bytes[10]]
  const byte11 = HEX_CODES[bytes[11]]

  // Building the string in one call matters: V8 defers concatenation, then pays for it when the
  // ID is first read.
  return String.fromCharCode(
    byte0 >> 8,
    byte0 & 0xff,
    byte1 >> 8,
    byte1 & 0xff,
    byte2 >> 8,
    byte2 & 0xff,
    byte3 >> 8,
    byte3 & 0xff,
    byte4 >> 8,
    byte4 & 0xff,
    byte5 >> 8,
    byte5 & 0xff,
    byte6 >> 8,
    byte6 & 0xff,
    byte7 >> 8,
    byte7 & 0xff,
    byte8 >> 8,
    byte8 & 0xff,
    byte9 >> 8,
    byte9 & 0xff,
    byte10 >> 8,
    byte10 & 0xff,
    byte11 >> 8,
    byte11 & 0xff,
  )
}

/**
 * Decode a 24-character hex string to 12 ObjectID bytes.
 */
export function decodeObjectIdHex(str: string): Uint8Array {
  if (str.length !== OBJECTID_STRING_LEN) {
    throw new ParseError(
      'INVALID_LENGTH',
      `ObjectID string must be ${OBJECTID_STRING_LEN} characters, got ${str.length}`,
      { strategy: 'objectid' },
    )
  }

  const bytes = new Uint8Array(OBJECTID_BYTES)
  for (let i = 0; i < OBJECTID_BYTES; i += 1) {
    const hiIndex = i * 2
    const loIndex = hiIndex + 1
    const hi = HEX_VALUES[str.charCodeAt(hiIndex)]
    const lo = HEX_VALUES[str.charCodeAt(loIndex)]

    if (hi === 255) {
      throw new ParseError('INVALID_CHAR', `Invalid ObjectID character: ${str[hiIndex]}`, { strategy: 'objectid' })
    }
    if (lo === 255) {
      throw new ParseError('INVALID_CHAR', `Invalid ObjectID character: ${str[loIndex]}`, { strategy: 'objectid' })
    }

    bytes[i] = (hi << 4) | lo
  }

  return bytes
}
