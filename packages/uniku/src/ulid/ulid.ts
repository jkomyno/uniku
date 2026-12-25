import { HIGHEST_RANDOM, LOWEST_RANDOM, requireMsecs } from '../common/bounds'
import { incrementBytesInPlace, writeTimestamp48 } from '../common/bytes'
import { pool, randomBytes, reserveRandom } from '../common/random'
import { isIntegerInRange, isWritableRange } from '../common/validation'
import { BufferError, InvalidInputError } from '../errors'
import { bytesToUlid, bytesToUlidUnchecked, decodeToBytes, decodeUlidTime } from './crockford'

export type UlidOptions = {
  /**
   * 16 bytes of random data to use for ULID generation.
   * Only the first 10 bytes are used.
   */
  random?: Uint8Array
  /**
   * Timestamp in milliseconds since Unix epoch.
   * Defaults to Date.now().
   */
  msecs?: number
}

export type Ulid = {
  /** Generate a time-ordered ULID string. */
  (): string
  /** Generate a ULID with explicit options or write its 16 canonical bytes into a caller-owned buffer. */
  <TBuf extends Uint8Array = Uint8Array>(options: UlidOptions | undefined, buf: TBuf, offset?: number): TBuf
  /** Generate a ULID string with optional timestamp or random bytes. */
  (options?: UlidOptions, buf?: undefined, offset?: number): string
  /** Convert a ULID string to its canonical 16-byte representation. */
  toBytes(id: string): Uint8Array
  /** Convert 16 canonical ULID bytes to a ULID string. */
  fromBytes(bytes: Uint8Array): string
  /** Read the embedded Unix timestamp in milliseconds. */
  timestamp(id: string): number
  /** Return the lowest ULID for a millisecond. Pair it with `max()` to select IDs by creation time. */
  min(msecs: number): string
  /** Return the highest ULID for a millisecond. */
  max(msecs: number): string
  /** Return whether a value is a syntactically valid ULID string. */
  isValid(id: unknown): id is string
  /** The nil ULID (all zeros) */
  NIL: string
  /** The max ULID (maximum valid value) */
  MAX: string
}

// Validation regex: first char [0-7] to prevent overflow, rest from Crockford alphabet
const ULID_REGEX = /^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i
const ULID_BYTES = 16
const TIMESTAMP_BYTES = 6
const RANDOM_BYTES = 10
const MAX_MSECS = 0xffffffffffff

/**
 * Module-level state for maintaining monotonic ordering within the same millisecond.
 *
 * IMPORTANT: This state persists across all ulid() calls in the module's lifetime.
 * - In serverless/edge functions with warm starts, state persists between invocations.
 * - For isolated state, pass explicit `msecs` and `random` via options.
 * - Tests should mock Date.now() or provide explicit options for deterministic behavior.
 */
let lastMsecs = -Infinity
// The canonical bytes of the last generated ULID, and a view of their random portion.
const lastBytes = new Uint8Array(ULID_BYTES)
const lastRandom = lastBytes.subarray(TIMESTAMP_BYTES)

function timestampRangeExhausted(): InvalidInputError {
  return new InvalidInputError('TIMESTAMP_OUT_OF_RANGE', 'The clock is outside the ULID timestamp range', {
    strategy: 'ulid',
  })
}

/** Advance `lastBytes` to the next ULID in the monotonic sequence. */
function advanceSequence(): void {
  /**
   * Note: by default, Cloudflare Workers "freezes" time during request handling to prevent
   * side-channel attacks. This means that Date.now() will return the same value for the entire
   * duration of a request.
   * Implications:
   * - all ULIDs generated within a single request will have the same timestamp.
   * - the monotonic ordering will rely entirely on incrementing the random portion.
   */
  const now = Date.now()

  if (now > lastMsecs) {
    if (now < 0 || now > MAX_MSECS) {
      throw timestampRangeExhausted()
    }
    const start = reserveRandom(RANDOM_BYTES)
    for (let i = 0; i < RANDOM_BYTES; i += 1) {
      lastRandom[i] = pool[start + i]
    }
    lastMsecs = now
    writeTimestamp48(lastBytes, 0, now)
    return
  }

  // Same millisecond or clock rollback: keep the last timestamp and increment the random portion.
  if (incrementBytesInPlace(lastRandom)) {
    return
  }

  // The whole 80-bit random portion wrapped to zero. Advance virtual time by one
  // millisecond and start the new bucket from zero, mirroring how uuidv7 handles its
  // counter overflow, instead of failing the generator until the wall clock catches up.
  if (lastMsecs >= MAX_MSECS) {
    // There is no later millisecond left in the 48-bit timestamp field. Keep the counter
    // saturated so every further call fails closed, rather than emitting a timestamp that
    // does not fit and that `isValid()` would reject.
    lastRandom.fill(0xff)
    throw timestampRangeExhausted()
  }
  lastMsecs += 1
  writeTimestamp48(lastBytes, 0, lastMsecs)
}

/** Build the canonical bytes of a ULID from explicit options, without touching the sequence. */
function bytesFromOptions(options: UlidOptions): Uint8Array {
  const { msecs, random } = options
  if (msecs !== undefined && !isIntegerInRange(msecs, 0, MAX_MSECS)) {
    throw new InvalidInputError('TIMESTAMP_OUT_OF_RANGE', `Timestamp must be an integer between 0 and ${MAX_MSECS}`, {
      strategy: 'ulid',
    })
  }
  if (random && random.length < RANDOM_BYTES) {
    throw new InvalidInputError('RANDOM_BYTES_TOO_SHORT', `Random bytes length must be >= ${RANDOM_BYTES} for ULID`, {
      strategy: 'ulid',
    })
  }

  const bytes = new Uint8Array(ULID_BYTES)
  writeTimestamp48(bytes, 0, msecs ?? Date.now())
  bytes.set((random ?? randomBytes(RANDOM_BYTES)).subarray(0, RANDOM_BYTES), TIMESTAMP_BYTES)
  return bytes
}

/*
 * Overload: no buffer => return a ULID string.
 */
function ulidFn(options?: UlidOptions, buf?: undefined, offset?: number): string
/*
 * Overload: caller provides a buffer slice to fill with ULID bytes.
 */
function ulidFn<TBuf extends Uint8Array = Uint8Array>(
  options: UlidOptions | undefined,
  buf: TBuf,
  offset?: number,
): TBuf
function ulidFn<TBuf extends Uint8Array = Uint8Array>(options?: UlidOptions, buf?: TBuf, offset = 0): string | TBuf {
  let bytes: Uint8Array = lastBytes
  // Options that set nothing keep the monotonic default path.
  if (options && (options.msecs ?? options.random) !== undefined) {
    bytes = bytesFromOptions(options)
  } else {
    advanceSequence()
  }

  if (!buf) {
    return bytesToUlidUnchecked(bytes)
  }
  if (!isWritableRange(buf, offset, ULID_BYTES)) {
    throw new BufferError(
      'BUFFER_OUT_OF_BOUNDS',
      `ULID byte range ${offset}:${offset + ULID_BYTES - 1} is out of buffer bounds`,
      { strategy: 'ulid' },
    )
  }
  buf.set(bytes, offset)
  return buf
}

function min(msecs: number): string {
  return ulidFn({ msecs: requireMsecs(msecs), random: LOWEST_RANDOM })
}

function max(msecs: number): string {
  return ulidFn({ msecs: requireMsecs(msecs), random: HIGHEST_RANDOM })
}

function isValid(id: unknown): id is string {
  return typeof id === 'string' && ULID_REGEX.test(id)
}

/**
 * Generate a ULID string or write the bytes into a buffer.
 *
 * ULID (Universally Unique Lexicographically Sortable Identifier) is a 128-bit
 * identifier with millisecond timestamp precision and 80 bits of randomness.
 * ULIDs are URL-safe, use Crockford's Base32 encoding, and sort lexicographically
 * by creation time.
 *
 * @example
 * ```ts
 * import { ulid } from 'uniku/ulid'
 *
 * const id = ulid()
 * // => "01HW9T2W9W9YJ3JZ1H4P4M2T8Q"
 *
 * // Extract timestamp
 * const ts = ulid.timestamp(id)
 * console.log(new Date(ts))
 *
 * // Validate
 * ulid.isValid(id) // true
 *
 * // Convert to/from bytes (16 bytes)
 * const bytes = ulid.toBytes(id)
 * const restored = ulid.fromBytes(bytes)
 * ```
 */
export const ulid: Ulid = Object.assign(ulidFn, {
  toBytes: (id: string) => decodeToBytes(id),
  fromBytes: (bytes: Uint8Array) => bytesToUlid(bytes),
  timestamp: (id: string) => decodeUlidTime(id),
  min,
  max,
  isValid,
  NIL: '00000000000000000000000000',
  MAX: '7ZZZZZZZZZZZZZZZZZZZZZZZZZ',
})

export { BufferError, InvalidInputError, ParseError, UniqueIdError } from '../errors'
