import { HIGHEST_RANDOM, LOWEST_RANDOM, requireMsecs } from '../common/bounds'
import { copyBytes } from '../common/bytes'
import { pool, randomBytes, reserveRandom } from '../common/random'
import { isIntegerInRange, isWritableRange } from '../common/validation'
import { BufferError, InvalidInputError } from '../errors'
import { formatUuid, formatUuidUnchecked, isNilOrMaxBytes, isUuidVersion7, parseUuid } from './common/uuid'

export type UuidV7Options = {
  /**
   * 16 bytes of random data to use for UUID generation.
   * Note: Several bytes will be overwritten with timestamp, version, and variant data.
   */
  random?: Uint8Array
  /**
   * Timestamp in milliseconds since Unix epoch.
   * Defaults to Date.now().
   */
  msecs?: number
  /**
   * Unsigned 32-bit counter value.
   */
  counter?: number
  /**
   * Deprecated alias for `counter`; unsigned 32-bit sequence value.
   *
   * @deprecated Use `counter` instead. Will be removed in `1.0.0-rc.1`.
   */
  // TODO(v1-rc.1): remove this alias (tracked in docs/STABILITY.md).
  seq?: number
}

export type UuidV7 = {
  /** Generate a time-ordered UUID v7 string. */
  (): string
  /** Generate a UUID v7 with explicit options or write its 16 canonical bytes into a caller-owned buffer. */
  <TBuf extends Uint8Array = Uint8Array>(options: UuidV7Options | undefined, buf: TBuf, offset?: number): TBuf
  /** Generate a UUID v7 string with optional timestamp, counter, or random bytes. */
  (options?: UuidV7Options, buf?: undefined, offset?: number): string
  /**
   * Convert a UUID string to its canonical 16-byte representation.
   *
   * This is a byte codec, not a validator: it checks the 36-character shape —
   * length, separators, and hex characters — and accepts any version, including
   * the NIL/MAX sentinels. That is what lets it parse arbitrary namespaces (the
   * RFC 9562 v5 namespaces are themselves version 1 UUIDs) and stored
   * byte-compatible values. It does not check the version nibble or the variant;
   * use `isValid()` for the version-specific guard.
   */
  toBytes(id: string): Uint8Array
  /** Convert 16 canonical UUID bytes to a UUID v7 string. */
  fromBytes(bytes: Uint8Array): string
  /** Read the embedded Unix timestamp in milliseconds. */
  timestamp(id: string): number
  /** Return the lowest UUID v7 for a millisecond. Pair it with `max()` to select IDs by creation time. */
  min(msecs: number): string
  /** Return the highest UUID v7 for a millisecond. */
  max(msecs: number): string
  /** Return whether a value is a syntactically valid UUID v7 string. */
  isValid(id: unknown): id is string
  /** The nil UUID (all zeros) */
  NIL: string
  /** The max UUID (all ones) */
  MAX: string
}

const UUID_V7_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const UUID_BYTES = 16
const MAX_MSECS = 0xffffffffffff
const MAX_SEQ = 0xffffffff

// Reusable buffer for string output path - avoids allocation per call.
// Safe because bytes are consumed synchronously by formatUuidUnchecked().
const reusableBuf = new Uint8Array(UUID_BYTES)

type V7State = {
  msecs: number
  seq: number
}

/**
 * Module-level state for maintaining monotonic ordering within the same millisecond.
 *
 * IMPORTANT: This state persists across all uuidv7() calls in the module's lifetime.
 * - In serverless/edge functions with warm starts, state persists between invocations.
 * - For isolated state, pass explicit `msecs` and `seq` via options.
 * - Tests should mock Date.now() or provide explicit options for deterministic behavior.
 */
const state: V7State = { msecs: -Infinity, seq: 0 }

/** Write a UUID v7 whose random tail is the 16-byte block of `rnds` starting at `start`. */
function writeV7BytesUnchecked(
  rnds: Uint8Array,
  start: number,
  msecs: number,
  seq: number,
  buf: Uint8Array,
  offset: number,
): void {
  // Keep this inline on the UUID v7 hot path. Using writeTimestamp48() here
  // benchmarked slower than the direct byte writes.
  buf[offset++] = (msecs / 0x10000000000) & 0xff
  buf[offset++] = (msecs / 0x100000000) & 0xff
  buf[offset++] = (msecs / 0x1000000) & 0xff
  buf[offset++] = (msecs / 0x10000) & 0xff
  buf[offset++] = (msecs / 0x100) & 0xff
  buf[offset++] = msecs & 0xff

  // Set version (7) and variant (10xx), then pack sequence and random tail bytes.
  buf[offset++] = 0x70 | ((seq >>> 28) & 0x0f)
  buf[offset++] = (seq >>> 20) & 0xff
  buf[offset++] = 0x80 | ((seq >>> 14) & 0x3f)
  buf[offset++] = (seq >>> 6) & 0xff
  // Lower seq bits plus 2 random bits to complete the 128-bit payload.
  buf[offset++] = ((seq << 2) & 0xff) | (rnds[start + 10] & 0x03)
  buf[offset++] = rnds[start + 11]
  buf[offset++] = rnds[start + 12]
  buf[offset++] = rnds[start + 13]
  buf[offset++] = rnds[start + 14]
  buf[offset++] = rnds[start + 15]
}

function assertWritable(buf: Uint8Array, offset: number): void {
  if (!isWritableRange(buf, offset, UUID_BYTES)) {
    throw new BufferError(
      'BUFFER_OUT_OF_BOUNDS',
      `UUID byte range ${offset}:${offset + UUID_BYTES - 1} is out of buffer bounds`,
      { strategy: 'uuid' },
    )
  }
}

function timestampRangeExhausted(): InvalidInputError {
  return new InvalidInputError('TIMESTAMP_OUT_OF_RANGE', 'The clock is outside the UUID v7 timestamp range', {
    strategy: 'uuid',
  })
}

function v7WithOptions<TBuf extends Uint8Array = Uint8Array>(
  options: UuidV7Options,
  buf?: TBuf,
  offset = 0,
): string | TBuf {
  const optMsecs = options.msecs
  if (optMsecs !== undefined && !isIntegerInRange(optMsecs, 0, MAX_MSECS)) {
    throw new InvalidInputError('TIMESTAMP_OUT_OF_RANGE', `Timestamp must be an integer between 0 and ${MAX_MSECS}`, {
      strategy: 'uuid',
    })
  }
  if (options.counter !== undefined && options.seq !== undefined) {
    throw new InvalidInputError('CONFLICTING_OPTIONS', 'Pass only one of `counter` or `seq`, not both', {
      strategy: 'uuid',
    })
  }
  const optSeq = options.counter ?? options.seq
  if (optSeq !== undefined && !isIntegerInRange(optSeq, 0, MAX_SEQ)) {
    throw new InvalidInputError('COUNTER_OUT_OF_RANGE', `Counter must be an integer between 0 and ${MAX_SEQ}`, {
      strategy: 'uuid',
    })
  }
  const optRandom = options.random
  if (optRandom && optRandom.length < UUID_BYTES) {
    throw new InvalidInputError('RANDOM_BYTES_TOO_SHORT', `Random bytes length must be >= ${UUID_BYTES}`, {
      strategy: 'uuid',
    })
  }

  const rnds = optRandom ? copyBytes(optRandom, UUID_BYTES) : randomBytes(UUID_BYTES)
  const msecs = optMsecs ?? Date.now()
  // Derive a 31-bit sequence if not provided by the caller, matching the default hot path.
  const seq = optSeq ?? (rnds[6] << 23) | (rnds[7] << 16) | (rnds[8] << 8) | rnds[9]

  if (buf) {
    assertWritable(buf, offset)
    writeV7BytesUnchecked(rnds, 0, msecs, seq, buf, offset)
    return buf
  }
  writeV7BytesUnchecked(rnds, 0, msecs, seq, reusableBuf, 0)
  return formatUuidUnchecked(reusableBuf)
}

/*
 * Overload: no buffer => return a UUID string.
 */
function v7(options?: UuidV7Options, buf?: undefined, offset?: number): string
/*
 * Overload: caller provides a buffer slice to fill with UUID bytes.
 */
function v7<TBuf extends Uint8Array = Uint8Array>(options: UuidV7Options | undefined, buf: TBuf, offset?: number): TBuf
function v7<TBuf extends Uint8Array = Uint8Array>(options?: UuidV7Options, buf?: TBuf, offset = 0): string | TBuf {
  if (options) {
    return v7WithOptions(options, buf, offset)
  }

  // HOT PATH: Inline state management and byte generation for best performance
  const now = Date.now()
  const start = reserveRandom(UUID_BYTES)

  // Update state (inlined for performance)
  if (now > state.msecs) {
    if (now < 0 || now > MAX_MSECS) {
      throw timestampRangeExhausted()
    }
    state.seq = (pool[start + 6] << 23) | (pool[start + 7] << 16) | (pool[start + 8] << 8) | pool[start + 9]
    state.msecs = now
  } else {
    state.seq = (state.seq + 1) | 0
    if (state.seq < 0) {
      // The 31-bit sequence wrapped. Borrow the next millisecond instead of emitting a
      // duplicate, but never past the 48-bit timestamp field: saturation makes every further
      // call fail closed rather than write a timestamp that silently wraps to zero.
      if (state.msecs >= MAX_MSECS) {
        state.seq = 0x7fffffff
        throw timestampRangeExhausted()
      }
      state.seq = 0
      state.msecs++
    }
  }

  if (buf) {
    assertWritable(buf, offset)
    writeV7BytesUnchecked(pool, start, state.msecs, state.seq, buf, offset)
    return buf
  }
  writeV7BytesUnchecked(pool, start, state.msecs, state.seq, reusableBuf, 0)
  return formatUuidUnchecked(reusableBuf)
}

function timestamp(id: string): number {
  // `toBytes()` is a version-agnostic codec, so the version guard lives here: the first six
  // bytes of a UUID v4 or v5 are random, and reading them as a date would look plausible.
  // `typeid.timestamp()` applies the same rule through `isUuidVersion7`.
  const bytes = parseUuid(id)
  if (!isUuidVersion7(bytes) && !isNilOrMaxBytes(bytes)) {
    throw new InvalidInputError('UUID_NOT_V7', 'A UUID v7 timestamp requires a version 7 UUID', {
      strategy: 'uuid',
    })
  }

  let msecs = 0
  for (let i = 0; i < 6; i += 1) {
    msecs = msecs * 256 + bytes[i]
  }
  return msecs
}

function min(msecs: number): string {
  return v7({ msecs: requireMsecs(msecs), counter: 0, random: LOWEST_RANDOM })
}

function max(msecs: number): string {
  return v7({ msecs: requireMsecs(msecs), counter: MAX_SEQ, random: HIGHEST_RANDOM })
}

function isValid(id: unknown): id is string {
  return typeof id === 'string' && UUID_V7_REGEX.test(id)
}

/**
 * Generate a UUID v7 string or write the bytes into a buffer.
 *
 * UUID v7 is a time-ordered UUID that embeds a Unix timestamp in milliseconds,
 * making IDs naturally sortable by creation time. Ideal for database primary keys
 * where chronological ordering improves index performance.
 *
 * @example
 * ```ts
 * import { uuidv7 } from 'uniku/uuid/v7'
 *
 * const id = uuidv7()
 * // => "018e5e5c-7c8a-7000-8000-000000000000"
 *
 * // Extract timestamp
 * const ts = uuidv7.timestamp(id)
 * console.log(new Date(ts))
 *
 * // Validate
 * uuidv7.isValid(id) // true
 *
 * // Convert to/from bytes
 * const bytes = uuidv7.toBytes(id)
 * const restored = uuidv7.fromBytes(bytes)
 * ```
 */
export const uuidv7: UuidV7 = Object.assign(v7, {
  toBytes: parseUuid,
  fromBytes: formatUuid,
  timestamp,
  min,
  max,
  isValid,
  NIL: '00000000-0000-0000-0000-000000000000',
  MAX: 'ffffffff-ffff-ffff-ffff-ffffffffffff',
})

export { BufferError, InvalidInputError, ParseError, UniqueIdError } from '../errors'
