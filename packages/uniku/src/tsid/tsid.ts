import { randomUint32 } from '../common/random'
import { isIntegerInRange, isWritableRange } from '../common/validation'
import { BufferError, InvalidInputError } from '../errors'
import { decodeTsidString, encodeTsidString } from './crockford64'

/**
 * TSID (Time-Sorted Unique Identifier)
 *
 * A 64-bit Snowflake-style identifier consisting of:
 * - 42 bits: millisecond timestamp relative to a custom epoch (default 2020-01-01T00:00:00.000Z)
 * - 10 bits: node ID (default; configurable via `nodeBits`)
 * - 12 bits: per-millisecond counter (default; `22 - nodeBits`)
 *
 * Unlike every other uniku generator, `tsid()` returns a `bigint` by default -
 * this is a deliberate design decision reflecting that TSID's value proposition
 * is native numeric storage (e.g. a database BIGINT primary key), not a
 * string-first identifier that happens to have a byte encoding. `toString`/
 * `fromString` are the boundary conversions to/from the 13-character canonical
 * Crockford Base32 string.
 *
 * Encoded as 8 big-endian bytes in buffer mode.
 */

const TSID_EPOCH = 1577836800000 // 2020-01-01T00:00:00.000Z
const TSID_BYTES = 8
const RANDOM_BITS = 22 // combined node + counter bits
const TIMESTAMP_SHIFT = BigInt(RANDOM_BITS)
const DEFAULT_NODE_BITS = 10
const MAX_NODE_BITS = 20
const MAX_ELAPSED = 2 ** 42 - 1

/** Settings that shape every ID of one deployment, so all writers of a column should agree on them. */
export type TsidCreateOptions = {
  /**
   * Custom epoch in milliseconds since Unix epoch.
   * Defaults to 1577836800000 (2020-01-01T00:00:00.000Z).
   */
  epoch?: number
  /**
   * Node ID (0 to 2^nodeBits - 1).
   * Defaults to a persistent random value for stateful generation, or a fresh
   * random value when an explicit timestamp or counter bypasses state.
   */
  node?: number
  /**
   * Number of bits allocated to the node ID (0-20).
   * The remaining bits (22 - nodeBits) are allocated to the counter.
   * Defaults to 10.
   */
  nodeBits?: number
}

/** Values for one ID. Setting either one bypasses the shared sequence. */
export type TsidCallOptions = {
  /**
   * Timestamp in milliseconds since Unix epoch.
   * Defaults to Date.now().
   */
  msecs?: number
  /**
   * Per-millisecond counter (0 to 2^(22 - nodeBits) - 1).
   * Defaults to a fresh random value on a new millisecond, or the previous
   * value incremented by 1 within the same millisecond. An explicit msecs
   * bypasses sequencing and draws a fresh counter when this is omitted.
   */
  counter?: number
}

export type TsidOptions = TsidCreateOptions & TsidCallOptions

/** A TSID generator bound to one epoch and node layout. */
export type CustomTsid = {
  /** Generate a TSID with explicit options or write its 8 canonical bytes into a caller-owned buffer. */
  <TBuf extends Uint8Array = Uint8Array>(options: TsidCallOptions | undefined, buf: TBuf, offset?: number): TBuf
  /** Generate a time-sorted TSID bigint. */
  (options?: TsidCallOptions, buf?: undefined, offset?: number): bigint
  /** Read a TSID timestamp in milliseconds, using this generator's epoch. */
  timestamp(id: bigint): number
  /** Return the lowest TSID for a millisecond, using this generator's epoch. */
  min(msecs: number): bigint
  /** Return the highest TSID for a millisecond, using this generator's epoch. */
  max(msecs: number): bigint
}

export type Tsid = {
  /** Generate a time-sorted TSID bigint. */
  (): bigint
  /** Generate a TSID with explicit options or write its 8 canonical bytes into a caller-owned buffer. */
  <TBuf extends Uint8Array = Uint8Array>(options: TsidOptions | undefined, buf: TBuf, offset?: number): TBuf
  /** Generate a TSID bigint with optional timestamp, epoch, node, or counter controls. */
  (options?: TsidOptions, buf?: undefined, offset?: number): bigint
  /** Convert a TSID bigint to its canonical 8-byte representation. */
  toBytes(id: bigint): Uint8Array
  /** Convert 8 canonical TSID bytes to a TSID bigint. */
  fromBytes(bytes: Uint8Array): bigint
  /** Convert a TSID bigint to its canonical 13-character string. */
  toString(id: bigint): string
  /** Convert a canonical TSID string to a bigint. */
  fromString(str: string): bigint
  /** Read a TSID timestamp in milliseconds, using the supplied or default epoch. */
  timestamp(id: bigint, epoch?: number): number
  /** Return the lowest TSID for a millisecond. Pair it with `max()` to select IDs by creation time. */
  min(msecs: number, epoch?: number): bigint
  /** Return the highest TSID for a millisecond. */
  max(msecs: number, epoch?: number): bigint
  /**
   * Validate an epoch and node layout once and return a generator bound to them.
   * Every generator in a process shares one clock and counter, so two with the same layout never repeat an ID.
   */
  create(options?: TsidCreateOptions): CustomTsid
  /** Return whether a value is a valid 64-bit TSID bigint. */
  isValid(id: unknown): id is bigint
  /** The nil TSID (all zeros) */
  NIL: bigint
  /** The max TSID (maximum valid 64-bit value) */
  MAX: bigint
}

type TsidState = {
  node: number | undefined
  msecs: number
  counter: number
}

/**
 * Module-level state for the lazily-initialized persistent node ID and the
 * per-millisecond-reset counter.
 *
 * IMPORTANT: This state persists across all tsid() calls in the module's lifetime.
 * - In serverless/edge functions with warm starts, state persists between invocations.
 * - Node, nodeBits, and epoch configure generation while retaining the shared
 *   clock and counter. An explicit msecs or counter bypasses this state.
 * - Tests should mock Date.now() or provide explicit options for deterministic behavior.
 */
const state: TsidState = {
  node: undefined,
  msecs: -Infinity,
  counter: 0,
}

function persistentNode(mask: number): number {
  state.node ??= randomUint32()
  return state.node & mask
}

function assertValidEpoch(epoch: number): void {
  if (!Number.isInteger(epoch)) {
    throw new InvalidInputError('EPOCH_INVALID', 'epoch must be a finite integer', { strategy: 'tsid' })
  }
}

/** The time since the epoch, checked against the 42 bits that hold it. */
function elapsedSince(epoch: number, msecs: number): number {
  if (!Number.isInteger(msecs)) {
    throw new InvalidInputError('TIMESTAMP_OUT_OF_RANGE', 'msecs must be a finite integer', { strategy: 'tsid' })
  }
  // Exact for every accepted value: a difference this small between two integers never rounds.
  const elapsed = msecs - epoch
  if (elapsed < 0 || elapsed > MAX_ELAPSED) {
    throw new InvalidInputError('TIMESTAMP_OUT_OF_RANGE', `msecs - epoch must be between 0 and ${MAX_ELAPSED}`, {
      strategy: 'tsid',
    })
  }
  return elapsed
}

/** Advance the shared sequence and return its time since the epoch. The new counter is `state.counter`. */
function advanceSequence(epoch: number, counterMask: number): number {
  /**
   * Note: by default, Cloudflare Workers "freezes" time during request handling
   * to prevent side-channel attacks, so Date.now() returns the same value for
   * the entire duration of a request. Monotonic ordering within such a request
   * relies entirely on the counter (and its clock-drift-ahead overflow below).
   */
  const now = Date.now()
  let msecs = state.msecs
  let counter = state.counter
  if (now > msecs) {
    msecs = now
    counter = randomUint32() & counterMask
  } else {
    counter += 1
    if (counter > counterMask) {
      msecs += 1
      counter = 0
    }
  }

  const elapsed = elapsedSince(epoch, msecs)
  state.msecs = msecs
  state.counter = counter
  return elapsed
}

function pack(elapsed: number, node: number, counterBits: number, counter: number): bigint {
  // Node and counter share 22 bits, so they combine as integers before the slower BigInt step.
  return (BigInt(elapsed) << TIMESTAMP_SHIFT) | BigInt((node << counterBits) | counter)
}

function writeTsidBytesUnchecked(value: bigint, buf: Uint8Array, offset: number): void {
  for (let i = 0; i < TSID_BYTES; i += 1) {
    buf[offset + i] = Number((value >> BigInt((TSID_BYTES - 1 - i) * 8)) & 0xffn)
  }
}

/** Validated create options, with the bit masks they imply. */
type TsidLayout = {
  epoch: number
  node: number | undefined
  nodeMask: number
  counterBits: number
  counterMask: number
}

function resolveLayout({ epoch = TSID_EPOCH, node, nodeBits = DEFAULT_NODE_BITS }: TsidCreateOptions): TsidLayout {
  if (!isIntegerInRange(nodeBits, 0, MAX_NODE_BITS)) {
    throw new InvalidInputError('NODE_BITS_OUT_OF_RANGE', `nodeBits must be between 0 and ${MAX_NODE_BITS}`, {
      strategy: 'tsid',
    })
  }
  const nodeMask = (1 << nodeBits) - 1
  if (node !== undefined && !isIntegerInRange(node, 0, nodeMask)) {
    throw new InvalidInputError('NODE_OUT_OF_RANGE', `node must be between 0 and ${nodeMask}`, { strategy: 'tsid' })
  }
  assertValidEpoch(epoch)

  const counterBits = RANDOM_BITS - nodeBits
  return { epoch, node, nodeMask, counterBits, counterMask: (1 << counterBits) - 1 }
}

const DEFAULT_LAYOUT = resolveLayout({})

function generate(layout: TsidLayout, options: TsidCallOptions | undefined): bigint {
  const { epoch, nodeMask, counterBits, counterMask } = layout
  const msecs = options?.msecs
  const counter = options?.counter

  if (msecs === undefined && counter === undefined) {
    const node = layout.node ?? persistentNode(nodeMask)
    const elapsed = advanceSequence(epoch, counterMask)
    return pack(elapsed, node, counterBits, state.counter)
  }

  if (counter !== undefined && !isIntegerInRange(counter, 0, counterMask)) {
    throw new InvalidInputError('COUNTER_OUT_OF_RANGE', `counter must be between 0 and ${counterMask}`, {
      strategy: 'tsid',
    })
  }
  return pack(
    elapsedSince(epoch, msecs ?? Date.now()),
    layout.node ?? randomUint32() & nodeMask,
    counterBits,
    counter ?? randomUint32() & counterMask,
  )
}

/** Return the ID, or write it into the caller's buffer. */
function output<TBuf extends Uint8Array>(id: bigint, buf: TBuf | undefined, offset: number): bigint | TBuf {
  if (!buf) {
    return id
  }
  if (!isWritableRange(buf, offset, TSID_BYTES)) {
    throw new BufferError(
      'BUFFER_OUT_OF_BOUNDS',
      `TSID byte range ${offset}:${offset + TSID_BYTES - 1} is out of buffer bounds`,
      { strategy: 'tsid' },
    )
  }
  writeTsidBytesUnchecked(id, buf, offset)
  return buf
}

/*
 * Overload: no buffer => return a TSID bigint.
 */
function tsidFn(options?: TsidOptions, buf?: undefined, offset?: number): bigint
/*
 * Overload: caller provides a buffer slice to fill with TSID bytes.
 */
function tsidFn<TBuf extends Uint8Array = Uint8Array>(
  options: TsidOptions | undefined,
  buf: TBuf,
  offset?: number,
): TBuf
function tsidFn<TBuf extends Uint8Array = Uint8Array>(options?: TsidOptions, buf?: TBuf, offset = 0): bigint | TBuf {
  return output(generate(options ? resolveLayout(options) : DEFAULT_LAYOUT, options), buf, offset)
}

function create(options: TsidCreateOptions = {}): CustomTsid {
  const layout = resolveLayout(options)

  function customTsid(callOptions?: TsidCallOptions, buf?: undefined, offset?: number): bigint
  function customTsid<TBuf extends Uint8Array = Uint8Array>(
    callOptions: TsidCallOptions | undefined,
    buf: TBuf,
    offset?: number,
  ): TBuf
  function customTsid<TBuf extends Uint8Array = Uint8Array>(
    callOptions?: TsidCallOptions,
    buf?: TBuf,
    offset = 0,
  ): bigint | TBuf {
    return output(generate(layout, callOptions), buf, offset)
  }

  return Object.assign(customTsid, {
    timestamp: (id: bigint) => timestamp(id, layout.epoch),
    min: (msecs: number) => min(msecs, layout.epoch),
    max: (msecs: number) => max(msecs, layout.epoch),
  })
}

/**
 * Convert a TSID bigint to 8 bytes.
 */
function toBytes(id: bigint): Uint8Array {
  assertValidTsid(id)
  const bytes = new Uint8Array(TSID_BYTES)
  writeTsidBytesUnchecked(id, bytes, 0)
  return bytes
}

/**
 * Convert 8 bytes to a TSID bigint.
 */
function fromBytes(bytes: Uint8Array): bigint {
  if (bytes.length !== TSID_BYTES) {
    throw new BufferError(
      'BYTES_INVALID_LENGTH',
      `TSID bytes must be exactly ${TSID_BYTES} bytes, got ${bytes.length}`,
      { strategy: 'tsid' },
    )
  }

  let value = 0n
  for (let i = 0; i < TSID_BYTES; i += 1) {
    value = (value << 8n) | BigInt(bytes[i])
  }
  return value
}

/**
 * Extract the timestamp (milliseconds since Unix epoch) from a TSID.
 * The epoch is not self-describing in the packed value - pass the same
 * `epoch` used at generation time if it was overridden from the default.
 */
function timestamp(id: bigint, epoch: number = TSID_EPOCH): number {
  assertValidTsid(id)
  assertValidEpoch(epoch)
  return epoch + Number(id >> TIMESTAMP_SHIFT)
}

function min(msecs: number, epoch: number = TSID_EPOCH): bigint {
  assertValidEpoch(epoch)
  return pack(elapsedSince(epoch, msecs), 0, 0, 0)
}

function max(msecs: number, epoch: number = TSID_EPOCH): bigint {
  assertValidEpoch(epoch)
  return pack(elapsedSince(epoch, msecs), 0, 0, (1 << RANDOM_BITS) - 1)
}

/**
 * Validate that a value is a TSID bigint within the 64-bit range.
 */
function isValid(id: unknown): id is bigint {
  return typeof id === 'bigint' && id >= 0n && id <= MAX
}

const NIL = 0n
const MAX = (1n << 64n) - 1n

function assertValidTsid(id: bigint): void {
  if (id < NIL || id > MAX) {
    throw new InvalidInputError('VALUE_OUT_OF_RANGE', `TSID value must be between ${NIL} and ${MAX}`, {
      strategy: 'tsid',
    })
  }
}

function toString(id: bigint): string {
  assertValidTsid(id)
  return encodeTsidString(id)
}

/**
 * Generate a TSID bigint or write the bytes into a buffer.
 *
 * TSID (Time-Sorted Unique Identifier) is a 64-bit Snowflake-style identifier
 * combining a millisecond timestamp, a node ID, and a per-millisecond counter.
 * Unlike every other uniku generator, it returns a `bigint` by default, since
 * TSID's entire value proposition is native numeric storage (e.g. a database
 * BIGINT primary key).
 *
 * @example
 * ```ts
 * import { tsid } from 'uniku/tsid'
 *
 * const id = tsid()
 * // => 862301223059968074n
 *
 * // Canonical string form
 * const str = tsid.toString(id)
 * // => "0QXW2CK4XZM2A"
 * tsid.fromString(str) === id // true
 *
 * // Bind a node ID and epoch once
 * const orderId = tsid.create({ node: 7, epoch: 1704067200000 })
 *
 * // Extract timestamp
 * const ts = tsid.timestamp(id)
 * console.log(new Date(ts))
 *
 * // Validate
 * tsid.isValid(id) // true
 *
 * // Convert to/from bytes (8 bytes)
 * const bytes = tsid.toBytes(id)
 * const restored = tsid.fromBytes(bytes)
 * ```
 */
export const tsid: Tsid = Object.assign(tsidFn, {
  toBytes,
  fromBytes,
  toString,
  fromString: decodeTsidString,
  timestamp,
  min,
  max,
  create,
  isValid,
  NIL,
  MAX,
})

export { BufferError, InvalidInputError, ParseError, UniqueIdError } from '../errors'
