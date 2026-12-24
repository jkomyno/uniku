import { isWritableRange } from '../common/validation'
import { BufferError, InvalidInputError } from '../errors'
import { formatUuid, formatUuidUnchecked, parseUuid } from './common/uuid'

const UUID_BYTES = 16
const UUID_V8_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const typedArrayTag = Object.getOwnPropertyDescriptor(
  Object.getPrototypeOf(Uint8Array.prototype),
  Symbol.toStringTag,
)?.get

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
  // Set RFC 9562 version (8) and variant (10xx) bits.
  const versionByte = (payload[6] & 0x0f) | 0x80
  const variantByte = (payload[8] & 0x3f) | 0x80
  if (!buf) {
    return formatUuidUnchecked(payload, versionByte, variantByte)
  }
  if (!isWritableRange(buf, offset, UUID_BYTES)) {
    throw new BufferError(
      'BUFFER_OUT_OF_BOUNDS',
      `UUID byte range ${offset}:${offset + UUID_BYTES - 1} is out of buffer bounds`,
      { strategy: 'uuid' },
    )
  }

  buf.set(payload, offset)
  buf[offset + 6] = versionByte
  buf[offset + 8] = variantByte
  return buf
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
