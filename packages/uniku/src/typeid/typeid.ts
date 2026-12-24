import { alphabetCodes, encodeBase32 } from '../common/base32'
import { HIGHEST_RANDOM, LOWEST_RANDOM, requireMsecs } from '../common/bounds'
import { isIntegerInRange, isWritableRange } from '../common/validation'
import { BufferError, InvalidInputError, ParseError } from '../errors'
import { formatUuidUnchecked, isUuidVersion7, parseUuidFor } from '../uuid/common/uuid'
import type { UuidV7Options } from '../uuid/v7'
import { uuidv7 } from '../uuid/v7'

export type TypeidOptions = UuidV7Options

/** The string type of a TypeID: `user_${string}` for the literal prefix `'user'`, and `string` otherwise. */
export type TypeidString<TPrefix extends string> = string extends TPrefix
  ? string
  : TPrefix extends ''
    ? string
    : `${TPrefix}_${string}`

export type Typeid = {
  /** Generate a TypeID from a lowercase entity prefix and a UUID v7 suffix. */
  <TPrefix extends string>(prefix: TPrefix, options?: TypeidOptions): TypeidString<TPrefix>
  /** Generate a TypeID with explicit options or write its 16 canonical UUID v7 bytes into a caller-owned buffer. */
  <TBuf extends Uint8Array = Uint8Array>(
    prefix: string,
    options: TypeidOptions | undefined,
    buf: TBuf,
    offset?: number,
  ): TBuf
  /** Generate a TypeID string with optional timestamp, counter, or random bytes. */
  <TPrefix extends string>(
    prefix: TPrefix,
    options?: TypeidOptions,
    buf?: undefined,
    offset?: number,
  ): TypeidString<TPrefix>
  /** Convert a TypeID's suffix to its 16 UUID bytes. */
  toBytes(id: string): Uint8Array
  /** Build a TypeID from a prefix and 16 UUID bytes of any version. */
  fromBytes<TPrefix extends string>(prefix: TPrefix, bytes: Uint8Array): TypeidString<TPrefix>
  /** Convert a TypeID to its UUID string. */
  toUuid(id: string): string
  /** Build a TypeID from a prefix and a UUID string of any version. */
  fromUuid<TPrefix extends string>(prefix: TPrefix, uuid: string): TypeidString<TPrefix>
  /** Read the UUID v7 timestamp embedded in a TypeID, in milliseconds. Throws for a TypeID that does not wrap a UUID v7. */
  timestamp(id: string): number
  /** Return the lowest TypeID of a prefix for a millisecond. Pair it with `max()` to select IDs by creation time. */
  min<TPrefix extends string>(prefix: TPrefix, msecs: number): TypeidString<TPrefix>
  /** Return the highest TypeID of a prefix for a millisecond. */
  max<TPrefix extends string>(prefix: TPrefix, msecs: number): TypeidString<TPrefix>
  /** Read a TypeID's entity prefix. */
  prefix(id: string): string
  /** Read a TypeID's base32 suffix. */
  suffix(id: string): string
  /** Return whether a value is a syntactically valid TypeID, whatever UUID version it wraps. */
  isValid(id: unknown): id is string
}

const TYPEID_SUFFIX_LENGTH = 26
const TYPEID_UUID_BYTE_LENGTH = 16
// 48-bit UUID v7 timestamp capacity, mirrored from uuid/v7 alongside the
// 32-bit counter capacity, so option validation is attributed to the typeid
// boundary instead of leaking `strategy: 'uuid'` through delegation.
const MAX_MSECS = 0xffffffffffff
const MAX_COUNTER = 0xffffffff
const TYPEID_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'
const TYPEID_CODES = alphabetCodes(TYPEID_ALPHABET)

// Reused for string output. Safe because encodeBase32() consumes it synchronously.
const stringBuffer = new Uint8Array(TYPEID_UUID_BYTE_LENGTH)

const BASE32_DECODE: number[] = Array.from({ length: 128 }, () => -1)
for (let i = 0; i < TYPEID_ALPHABET.length; i += 1) {
  BASE32_DECODE[TYPEID_ALPHABET.charCodeAt(i)] = i
}

type ParsedTypeid = {
  prefix: string
  suffix: string
  bytes: Uint8Array
}

/**
 * A bad prefix argument is invalid input. The same fault inside a TypeID string is a parse error.
 */
function assertValidPrefix(prefix: string, ErrorClass: typeof InvalidInputError | typeof ParseError): void {
  if (prefix.length === 0) {
    return
  }

  if (prefix.length > 63) {
    throw new ErrorClass('PREFIX_TOO_LONG', 'TypeID prefix must be at most 63 characters', {
      strategy: 'typeid',
    })
  }

  for (let i = 0; i < prefix.length; i += 1) {
    const code = prefix.charCodeAt(i)
    const isLowercaseLetter = code >= 97 && code <= 122
    const isUnderscore = code === 95

    if (!isLowercaseLetter && !isUnderscore) {
      throw new ErrorClass(
        'PREFIX_INVALID_CHAR',
        'TypeID prefix must contain only lowercase ASCII letters and underscores',
        { strategy: 'typeid' },
      )
    }

    if ((i === 0 || i === prefix.length - 1) && !isLowercaseLetter) {
      throw new ErrorClass('PREFIX_INVALID_BOUNDARY', 'TypeID prefix must start and end with a-z', {
        strategy: 'typeid',
      })
    }
  }
}

function decodeSuffixValue(suffix: string, index: number): number {
  const code = suffix.charCodeAt(index)
  const value = code < BASE32_DECODE.length ? BASE32_DECODE[code] : -1

  if (value === -1) {
    throw new ParseError('INVALID_CHAR', `TypeID suffix contains invalid character at position ${index}`, {
      strategy: 'typeid',
    })
  }

  return value
}

function encodeBytesToSuffix(bytes: Uint8Array): string {
  if (bytes.length !== TYPEID_UUID_BYTE_LENGTH) {
    throw new BufferError('BYTES_INVALID_LENGTH', `UUID bytes must be 16 bytes, got ${bytes.length}`, {
      strategy: 'typeid',
    })
  }

  return encodeBase32(bytes, TYPEID_CODES)
}

function decodeSuffixToBytes(suffix: string): Uint8Array {
  if (suffix.length !== TYPEID_SUFFIX_LENGTH) {
    throw new ParseError('INVALID_LENGTH', `TypeID suffix must be 26 characters, got ${suffix.length}`, {
      strategy: 'typeid',
    })
  }

  const values = new Array<number>(TYPEID_SUFFIX_LENGTH)
  for (let i = 0; i < TYPEID_SUFFIX_LENGTH; i += 1) {
    values[i] = decodeSuffixValue(suffix, i)
  }
  // The first character carries only 3 bits of the 128-bit value.
  if (values[0] > 7) {
    throw new ParseError('VALUE_OUT_OF_RANGE', 'TypeID suffix must encode a 128-bit value', {
      strategy: 'typeid',
    })
  }

  const bytes = new Uint8Array(TYPEID_UUID_BYTE_LENGTH)
  bytes[0] = (values[0] << 5) | values[1]
  bytes[1] = (values[2] << 3) | (values[3] >> 2)
  bytes[2] = ((values[3] & 0x03) << 6) | (values[4] << 1) | (values[5] >> 4)
  bytes[3] = ((values[5] & 0x0f) << 4) | (values[6] >> 1)
  bytes[4] = ((values[6] & 0x01) << 7) | (values[7] << 2) | (values[8] >> 3)
  bytes[5] = ((values[8] & 0x07) << 5) | values[9]
  bytes[6] = (values[10] << 3) | (values[11] >> 2)
  bytes[7] = ((values[11] & 0x03) << 6) | (values[12] << 1) | (values[13] >> 4)
  bytes[8] = ((values[13] & 0x0f) << 4) | (values[14] >> 1)
  bytes[9] = ((values[14] & 0x01) << 7) | (values[15] << 2) | (values[16] >> 3)
  bytes[10] = ((values[16] & 0x07) << 5) | values[17]
  bytes[11] = (values[18] << 3) | (values[19] >> 2)
  bytes[12] = ((values[19] & 0x03) << 6) | (values[20] << 1) | (values[21] >> 4)
  bytes[13] = ((values[21] & 0x0f) << 4) | (values[22] >> 1)
  bytes[14] = ((values[22] & 0x01) << 7) | (values[23] << 2) | (values[24] >> 3)
  bytes[15] = ((values[24] & 0x07) << 5) | values[25]

  return bytes
}

function parseTypeid(id: string): ParsedTypeid {
  const separatorIndex = id.lastIndexOf('_')

  if (separatorIndex === 0) {
    throw new ParseError('INVALID_FORMAT', 'TypeID must not start with "_"', { strategy: 'typeid' })
  }

  const prefix = separatorIndex === -1 ? '' : id.slice(0, separatorIndex)
  const suffix = separatorIndex === -1 ? id : id.slice(separatorIndex + 1)

  assertValidPrefix(prefix, ParseError)
  const bytes = decodeSuffixToBytes(suffix)

  return { prefix, suffix, bytes }
}

function formatTypeid<TPrefix extends string>(prefix: TPrefix, bytes: Uint8Array): TypeidString<TPrefix> {
  assertValidPrefix(prefix, InvalidInputError)
  const suffix = encodeBytesToSuffix(bytes)
  const id = prefix === '' ? suffix : `${prefix}_${suffix}`
  // SAFETY: only the empty prefix omits the separator, and TypeidString maps that prefix to string.
  return id as TypeidString<TPrefix>
}

function timestampFromUuidV7Bytes(bytes: Uint8Array): number {
  if (!isUuidVersion7(bytes)) {
    throw new InvalidInputError('UUID_NOT_V7', 'TypeID must wrap a UUID v7 to have a timestamp', {
      strategy: 'typeid',
    })
  }

  let msecs = 0
  for (let i = 0; i < 6; i += 1) {
    msecs = msecs * 256 + bytes[i]
  }
  return msecs
}

/**
 * Mirror uuid/v7's option validation at the typeid boundary, so failures are
 * attributed to `strategy: 'typeid'` instead of leaking `strategy: 'uuid'`
 * through delegation.
 */
function validateTypeidOptions(options: TypeidOptions): void {
  const msecs = options.msecs
  if (msecs !== undefined && !isIntegerInRange(msecs, 0, MAX_MSECS)) {
    throw new InvalidInputError('TIMESTAMP_OUT_OF_RANGE', `Timestamp must be an integer between 0 and ${MAX_MSECS}`, {
      strategy: 'typeid',
    })
  }

  const counter = options.counter
  if (counter !== undefined && !isIntegerInRange(counter, 0, MAX_COUNTER)) {
    throw new InvalidInputError('COUNTER_OUT_OF_RANGE', `Counter must be an integer between 0 and ${MAX_COUNTER}`, {
      strategy: 'typeid',
    })
  }

  const random = options.random
  if (random && random.length < TYPEID_UUID_BYTE_LENGTH) {
    throw new InvalidInputError('RANDOM_BYTES_TOO_SHORT', `Random bytes length must be >= ${TYPEID_UUID_BYTE_LENGTH}`, {
      strategy: 'typeid',
    })
  }
}

function typeidFn<TPrefix extends string>(
  prefix: TPrefix,
  options?: TypeidOptions,
  buf?: undefined,
  offset?: number,
): TypeidString<TPrefix>
function typeidFn<TBuf extends Uint8Array = Uint8Array>(
  prefix: string,
  options: TypeidOptions | undefined,
  buf: TBuf,
  offset?: number,
): TBuf
function typeidFn<TBuf extends Uint8Array = Uint8Array>(
  prefix: string,
  options?: TypeidOptions,
  buf?: TBuf,
  offset = 0,
): string | TBuf {
  if (options !== undefined) {
    validateTypeidOptions(options)
  }

  if (buf) {
    if (!isWritableRange(buf, offset, TYPEID_UUID_BYTE_LENGTH)) {
      throw new BufferError(
        'BUFFER_OUT_OF_BOUNDS',
        `TypeID byte range ${offset}:${offset + TYPEID_UUID_BYTE_LENGTH - 1} is out of buffer bounds`,
        { strategy: 'typeid' },
      )
    }
    assertValidPrefix(prefix, InvalidInputError)
    return uuidv7(options, buf, offset)
  }

  return formatTypeid(prefix, uuidv7(options, stringBuffer))
}

function typeidToBytes(id: string): Uint8Array {
  return parseTypeid(id).bytes
}

function typeidToUuid(id: string): string {
  return formatUuidUnchecked(typeidToBytes(id))
}

function typeidFromUuid<TPrefix extends string>(prefix: TPrefix, uuid: string): TypeidString<TPrefix> {
  return formatTypeid(prefix, parseUuidFor(uuid, 'typeid'))
}

function timestamp(id: string): number {
  return timestampFromUuidV7Bytes(parseTypeid(id).bytes)
}

function min<TPrefix extends string>(prefix: TPrefix, msecs: number): TypeidString<TPrefix> {
  return typeidFn(prefix, { msecs: requireMsecs(msecs), counter: 0, random: LOWEST_RANDOM })
}

function max<TPrefix extends string>(prefix: TPrefix, msecs: number): TypeidString<TPrefix> {
  return typeidFn(prefix, { msecs: requireMsecs(msecs), counter: MAX_COUNTER, random: HIGHEST_RANDOM })
}

function prefix(id: string): string {
  return parseTypeid(id).prefix
}

function suffix(id: string): string {
  return parseTypeid(id).suffix
}

function isValid(id: unknown): id is string {
  if (typeof id !== 'string') {
    return false
  }

  try {
    parseTypeid(id)
  } catch {
    return false
  }

  return true
}

/**
 * Generate a TypeID string backed by UUID v7.
 *
 * TypeID combines a lowercase snake_case type prefix with a 26-character
 * modified base32 encoding of a UUID, producing domain identifiers such as
 * `user_01h2xcejqtf2nbrexx3vqjhp41`. Generated TypeIDs always wrap a UUID v7,
 * so they sort by creation time. As the TypeID specification recommends, the
 * conversion and validation functions accept any 128-bit value, such as a
 * name-based UUID v5.
 *
 * @example
 * ```ts
 * import { typeid } from 'uniku/typeid'
 *
 * const id = typeid('user')
 * // => "user_01h2xcejqtf2nbrexx3vqjhp41"
 *
 * const uuid = typeid.toUuid(id)
 * const restored = typeid.fromUuid('user', uuid)
 * ```
 */
export const typeid: Typeid = Object.assign(typeidFn, {
  toBytes: typeidToBytes,
  fromBytes: formatTypeid,
  toUuid: typeidToUuid,
  fromUuid: typeidFromUuid,
  timestamp,
  min,
  max,
  prefix,
  suffix,
  isValid,
})

export { BufferError, InvalidInputError, ParseError, UniqueIdError } from '../errors'
