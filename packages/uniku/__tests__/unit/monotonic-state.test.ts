import fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Replays random clock histories against a small reference model of each stateful generator.
 *
 * Every random byte is one constant per run, so the model can predict the counter a new
 * millisecond starts from. A `0xff` run starts at the counter's maximum, which puts overflow one
 * call away.
 */

const START_MSECS = 1_702_387_456_789

type Step = {
  /** Milliseconds the wall clock moves before the call. Negative values are rollbacks. */
  advance: number
  /** `options` passes an empty options object, which must behave like passing none. */
  output: 'string' | 'buffer' | 'options'
}

const steps = fc.array(
  fc.record<Step>({
    advance: fc.oneof(
      { weight: 4, arbitrary: fc.constant(0) },
      { weight: 1, arbitrary: fc.constant(1) },
      { weight: 1, arbitrary: fc.integer({ min: -5_000, max: 5_000 }) },
    ),
    output: fc.constantFrom('string', 'buffer', 'options'),
  }),
  { minLength: 1, maxLength: 40 },
)
const randomByte = fc.oneof(fc.constantFrom(0x00, 0xff), fc.integer({ min: 0x00, max: 0xff }))

function toInteger(bytes: Uint8Array): bigint {
  return bytes.reduce((value, byte) => value * 256n + BigInt(byte), 0n)
}

/** `count` copies of the run's random byte, read as a big-endian integer. */
function repeated(byte: number, count: number): bigint {
  return toInteger(new Uint8Array(count).fill(byte))
}

type SequenceState = { time: bigint; counter: bigint }

/** The contract UUID v7, ULID, and TSID share: never go back, and borrow the next millisecond on overflow. */
function nextSequence(state: SequenceState | undefined, now: bigint, fresh: bigint, maxCounter: bigint): SequenceState {
  if (state === undefined || now > state.time) return { time: now, counter: fresh }
  if (state.counter === maxCounter) return { time: state.time + 1n, counter: 0n }
  return { time: state.time, counter: state.counter + 1n }
}

/** The arguments that make a generator return its primary form. */
function argumentsFor(output: 'string' | 'options'): [options?: object] {
  return output === 'options' ? [{}] : []
}

/** Run one clock history and return the canonical bytes of every generated ID as an integer. */
function generate(
  history: readonly Step[],
  setNow: (msecs: number) => void,
  toCanonicalInteger: (output: Step['output']) => bigint,
): { now: number; id: bigint }[] {
  let now = START_MSECS
  return history.map(({ advance, output }) => {
    now += advance
    setNow(now)
    return { now, id: toCanonicalInteger(output) }
  })
}

function expectStrictlyIncreasing(ids: readonly bigint[]): void {
  for (let i = 1; i < ids.length; i += 1) {
    expect(ids[i]).toBeGreaterThan(ids[i - 1])
  }
}

describe('monotonic state under arbitrary clocks', () => {
  let byte = 0
  let now = START_MSECS
  const setNow = (msecs: number): void => {
    now = msecs
  }

  beforeEach(() => {
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((array) => {
      if (array instanceof Uint8Array) array.fill(byte)
      return array
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function freshModule<TModule>(randomFill: number, load: () => Promise<TModule>): Promise<TModule> {
    byte = randomFill
    vi.resetModules()
    return load()
  }

  it('uuidv7 follows its reference model and strictly increases', async () => {
    await fc.assert(
      fc.asyncProperty(steps, randomByte, async (history, fill) => {
        const { uuidv7 } = await freshModule(fill, () => import('@/src/uuid/v7'))
        const samples = generate(history, setNow, (output) =>
          toInteger(
            output === 'buffer'
              ? uuidv7(undefined, new Uint8Array(16))
              : uuidv7.toBytes(uuidv7(...argumentsFor(output))),
          ),
        )

        const fresh = (BigInt(fill) << 23n) | (BigInt(fill) << 16n) | (BigInt(fill) << 8n) | BigInt(fill)
        let state: SequenceState | undefined
        for (const sample of samples) {
          state = nextSequence(state, BigInt(sample.now), fresh, 0x7fffffffn)
          const { counter } = state
          expect(sample.id).toBe(
            (state.time << 80n) |
              (0x7n << 76n) |
              ((counter >> 20n) << 64n) |
              (0b10n << 62n) |
              ((counter & 0xfffffn) << 42n) |
              (repeated(fill, 6) & 0x3ffffffffffn),
          )
        }
        expectStrictlyIncreasing(samples.map(({ id }) => id))
      }),
    )
  })

  it('ulid follows its reference model and strictly increases', async () => {
    await fc.assert(
      fc.asyncProperty(steps, randomByte, async (history, fill) => {
        const { ulid } = await freshModule(fill, () => import('@/src/ulid/ulid'))
        const samples = generate(history, setNow, (output) =>
          toInteger(
            output === 'buffer' ? ulid(undefined, new Uint8Array(16)) : ulid.toBytes(ulid(...argumentsFor(output))),
          ),
        )

        let state: SequenceState | undefined
        for (const sample of samples) {
          state = nextSequence(state, BigInt(sample.now), repeated(fill, 10), (1n << 80n) - 1n)
          expect(sample.id).toBe((state.time << 80n) | state.counter)
        }
        expectStrictlyIncreasing(samples.map(({ id }) => id))
      }),
    )
  })

  it('tsid follows its reference model and strictly increases', async () => {
    await fc.assert(
      fc.asyncProperty(steps, randomByte, async (history, fill) => {
        const { tsid } = await freshModule(fill, () => import('@/src/tsid/tsid'))
        const samples = generate(history, setNow, (output) =>
          output === 'buffer' ? toInteger(tsid(undefined, new Uint8Array(8))) : tsid(...argumentsFor(output)),
        )

        let state: SequenceState | undefined
        for (const sample of samples) {
          state = nextSequence(state, BigInt(sample.now), repeated(fill, 4) & 0xfffn, 0xfffn)
          expect(sample.id).toBe(
            ((state.time - 1_577_836_800_000n) << 22n) | ((repeated(fill, 4) & 0x3ffn) << 12n) | state.counter,
          )
        }
        expectStrictlyIncreasing(samples.map(({ id }) => id))
      }),
    )
  })

  // ObjectID and XID follow the wall clock and rely on a wrapping counter for uniqueness, as their
  // formats require, so a rollback may order a later ID first.
  it('objectid keeps one identity and advances its counter on every call', async () => {
    await fc.assert(
      fc.asyncProperty(steps, randomByte, async (history, fill) => {
        const { objectid } = await freshModule(fill, () => import('@/src/objectid/objectid'))
        const samples = generate(history, setNow, (output) =>
          toInteger(
            output === 'buffer'
              ? objectid(undefined, new Uint8Array(12))
              : objectid.toBytes(objectid(...argumentsFor(output))),
          ),
        )

        let counter = repeated(fill, 3)
        for (const sample of samples) {
          counter = (counter + 1n) & 0xffffffn
          const secs = BigInt(Math.floor(sample.now / 1000))
          expect(sample.id).toBe((secs << 64n) | (repeated(fill, 5) << 24n) | counter)
        }
      }),
    )
  })

  it('xid keeps one identity and advances its counter on every call', async () => {
    await fc.assert(
      fc.asyncProperty(steps, randomByte, async (history, fill) => {
        const { xid } = await freshModule(fill, () => import('@/src/xid/xid'))
        const samples = generate(history, setNow, (output) =>
          toInteger(
            output === 'buffer' ? xid(undefined, new Uint8Array(12)) : xid.toBytes(xid(...argumentsFor(output))),
          ),
        )

        let counter = repeated(fill, 3)
        for (const sample of samples) {
          counter = (counter + 1n) & 0xffffffn
          const secs = BigInt(Math.floor(sample.now / 1000))
          expect(sample.id).toBe((secs << 64n) | (repeated(fill, 5) << 24n) | counter)
        }
      }),
    )
  })
})
