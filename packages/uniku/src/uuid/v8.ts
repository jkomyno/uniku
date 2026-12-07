import { isWritableRange } from '../common/validation'
import { BufferError, InvalidInputError } from '../errors'
import { formatUuid, parseUuid } from './common/uuid'

const UUID_BYTES = 16
const UUID_V8_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const typedArrayTag = Object.getOwnPropertyDescriptor(
  Object.getPrototypeOf(Uint8Array.prototype),
  Symbol.toStringTag,
)?.get
const DASH = 45
const HEX_CHAR_CODES = Array.from({ length: 256 }, (_, byte) => {
  const hex = byte.toString(16).padStart(2, '0')
  return (hex.charCodeAt(0) << 8) | hex.charCodeAt(1)
})

export type UuidV8 = {
  /** Encode 16 payload bytes as a UUID v8 string. */
  (payload: Uint8Array, buf?: undefined, offset?: number): string
  /** Encode 16 payload bytes into a caller-owned buffer at the given byte offset. */
  <TBuf extends Uint8Array>(payload: Uint8Array, buf: TBuf, offset?: number): TBuf
  /** Parse the canonical string of any UUID version into 16 bytes. */
  toBytes(id: string): Uint8Array
  /** Format 16 canonical UUID bytes without changing the version or variant. */
  fromBytes(bytes: Uint8Array): string
  /** Check the UUID string format, version 8, and RFC variant. */
  isValid(id: unknown): id is string
  /** The nil UUID (all zeros). */
  NIL: string
  /** The max UUID (all ones). */
  MAX: string
}

function v8(payload: Uint8Array, buf?: undefined, offset?: number): string
function v8<TBuf extends Uint8Array>(payload: Uint8Array, buf: TBuf, offset?: number): TBuf
function v8<TBuf extends Uint8Array>(payload: Uint8Array, buf?: TBuf, offset = 0): string | TBuf {
  if (typedArrayTag?.call(payload) !== 'Uint8Array') {
    throw new InvalidInputError('INVALID_FORMAT', 'UUID v8 payload must be a Uint8Array', { strategy: 'uuid' })
  }
  if (payload.length !== UUID_BYTES) {
    throw new InvalidInputError(
      'BYTES_INVALID_LENGTH',
      `UUID v8 payload must be exactly ${UUID_BYTES} bytes, got ${payload.length}`,
      { strategy: 'uuid' },
    )
  }
  if (!buf) {
    return formatV8(payload)
  }
  if (!isWritableRange(buf, offset, UUID_BYTES)) {
    throw new BufferError(
      'BUFFER_OUT_OF_BOUNDS',
      `UUID byte range ${offset}:${offset + UUID_BYTES - 1} is out of buffer bounds`,
      { strategy: 'uuid' },
    )
  }

  buf.set(payload, offset)
  buf[offset + 6] = versionByte(buf[offset + 6])
  buf[offset + 8] = variantByte(buf[offset + 8])
  return buf
}

function versionByte(byte: number): number {
  return (byte & 0x0f) | 0x80
}

function variantByte(byte: number): number {
  return (byte & 0x3f) | 0x80
}

function formatV8(payload: Uint8Array): string {
  const byte0 = HEX_CHAR_CODES[payload[0]]
  const byte1 = HEX_CHAR_CODES[payload[1]]
  const byte2 = HEX_CHAR_CODES[payload[2]]
  const byte3 = HEX_CHAR_CODES[payload[3]]
  const byte4 = HEX_CHAR_CODES[payload[4]]
  const byte5 = HEX_CHAR_CODES[payload[5]]
  const byte6 = HEX_CHAR_CODES[versionByte(payload[6])]
  const byte7 = HEX_CHAR_CODES[payload[7]]
  const byte8 = HEX_CHAR_CODES[variantByte(payload[8])]
  const byte9 = HEX_CHAR_CODES[payload[9]]
  const byte10 = HEX_CHAR_CODES[payload[10]]
  const byte11 = HEX_CHAR_CODES[payload[11]]
  const byte12 = HEX_CHAR_CODES[payload[12]]
  const byte13 = HEX_CHAR_CODES[payload[13]]
  const byte14 = HEX_CHAR_CODES[payload[14]]
  const byte15 = HEX_CHAR_CODES[payload[15]]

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

function isValid(id: unknown): id is string {
  return typeof id === 'string' && id.length === 36 && UUID_V8_REGEX.test(id)
}

/**
 * Encode a caller-defined payload as a UUID v8.
 *
 * RFC 9562 section 5.8 reserves six bits for the version and variant.
 * The caller defines the remaining 122 bits and how they avoid collisions.
 */
export const uuidv8: UuidV8 = Object.assign(v8, {
  toBytes: parseUuid,
  fromBytes: formatUuid,
  isValid,
  NIL: '00000000-0000-0000-0000-000000000000',
  MAX: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
})

export { BufferError, InvalidInputError, ParseError, UniqueIdError } from '../errors'
