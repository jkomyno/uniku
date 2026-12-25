import fc from 'fast-check'
import { ksuid } from '@/src/ksuid/ksuid'
import { objectid } from '@/src/objectid/objectid'
import { tsid } from '@/src/tsid/tsid'
import { typeid } from '@/src/typeid/typeid'
import { ulid } from '@/src/ulid/ulid'
import { uuidv7 } from '@/src/uuid/v7'
import { xid } from '@/src/xid/xid'

type Bounds = {
  readonly name: string
  readonly earliest: number
  /** How many milliseconds one timestamp value covers. */
  readonly resolution: number
  readonly generate: (msecs: number, random: Uint8Array) => string
  readonly min: (msecs: number) => string
  readonly max: (msecs: number) => string
  readonly timestamp: (id: string) => number
}

const TSID_EPOCH = 1_577_836_800_000

const FORMATS: readonly Bounds[] = [
  {
    name: 'uuidv7',
    earliest: 0,
    resolution: 1,
    generate: (msecs, random) => uuidv7({ msecs, random }),
    min: uuidv7.min,
    max: uuidv7.max,
    timestamp: uuidv7.timestamp,
  },
  {
    name: 'ulid',
    earliest: 0,
    resolution: 1,
    generate: (msecs, random) => ulid({ msecs, random }),
    min: ulid.min,
    max: ulid.max,
    timestamp: ulid.timestamp,
  },
  {
    name: 'typeid',
    earliest: 0,
    resolution: 1,
    generate: (msecs, random) => typeid('user', { msecs, random }),
    min: (msecs) => typeid.min('user', msecs),
    max: (msecs) => typeid.max('user', msecs),
    timestamp: typeid.timestamp,
  },
  {
    name: 'tsid',
    earliest: TSID_EPOCH,
    resolution: 1,
    generate: (msecs) => tsid.toString(tsid({ msecs })),
    min: (msecs) => tsid.toString(tsid.min(msecs)),
    max: (msecs) => tsid.toString(tsid.max(msecs)),
    timestamp: (id) => tsid.timestamp(tsid.fromString(id)),
  },
  {
    name: 'ksuid',
    earliest: 1_400_000_000_000,
    resolution: 1000,
    generate: (msecs, random) => ksuid({ msecs, random }),
    min: ksuid.min,
    max: ksuid.max,
    timestamp: ksuid.timestamp,
  },
  {
    name: 'objectid',
    earliest: 0,
    resolution: 1000,
    generate: (msecs, random) => objectid({ msecs, random }),
    min: objectid.min,
    max: objectid.max,
    timestamp: objectid.timestamp,
  },
  {
    name: 'xid',
    earliest: 0,
    resolution: 1000,
    generate: (msecs, random) => xid({ msecs, machineId: random }),
    min: xid.min,
    max: xid.max,
    timestamp: xid.timestamp,
  },
]

describe('timestamp bounds', () => {
  it.each(FORMATS)('$name: min and max enclose every ID of their window and nothing else', (format) => {
    const { earliest, resolution, generate, min, max, timestamp } = format

    fc.assert(
      fc.property(
        // Every format can represent the 42 bits after its epoch that TSID stores, up to 32-bit seconds.
        fc.integer({ min: earliest + resolution, max: 0xffffffff * 1000 - resolution }),
        fc.uint8Array({ minLength: 16, maxLength: 16 }),
        (msecs, random) => {
          const id = generate(msecs, random)
          const windowStart = Math.floor(msecs / resolution) * resolution

          expect(min(msecs) <= id).toBe(true)
          expect(id <= max(msecs)).toBe(true)
          expect(timestamp(min(msecs))).toBe(windowStart)
          expect(timestamp(max(msecs))).toBe(windowStart)
          expect(max(msecs - resolution) < min(msecs)).toBe(true)
          expect(max(msecs) < min(msecs + resolution)).toBe(true)
        },
      ),
    )
  })

  it('returns valid IDs with the version bits set', () => {
    const msecs = 1_702_387_456_789

    expect(uuidv7.min(msecs)).toBe('018c5e33-1b15-7000-8000-000000000000')
    expect(uuidv7.max(msecs)).toBe('018c5e33-1b15-7fff-bfff-ffffffffffff')
    expect(uuidv7.isValid(uuidv7.min(msecs))).toBe(true)
    expect(uuidv7.isValid(uuidv7.max(msecs))).toBe(true)
    expect(typeid.toUuid(typeid.min('user', msecs))).toBe(uuidv7.min(msecs))
    expect(typeid.toUuid(typeid.max('user', msecs))).toBe(uuidv7.max(msecs))
    expect(xid.isValid(xid.max(msecs))).toBe(true)
  })

  it('does not advance the monotonic sequence', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_702_387_456_789)
    // The last byte of consecutive IDs differs by one, modulo a carry.
    const lastByte = (id: string) => ulid.toBytes(id)[15]
    const before = ulid()
    ulid.min(1_702_387_456_789)
    ulid.max(1_702_387_456_789)

    expect(lastByte(ulid())).toBe((lastByte(before) + 1) % 256)
    vi.restoreAllMocks()
  })

  it.each(FORMATS)('$name rejects a timestamp it cannot store', ({ min, max }) => {
    const failure = expect.objectContaining({ code: 'TIMESTAMP_OUT_OF_RANGE' })

    expect(() => min(-1)).toThrow(failure)
    expect(() => max(Number.NaN)).toThrow(failure)
    // @ts-expect-error A missing timestamp must not fall back to the current time.
    expect(() => min(undefined)).toThrow(failure)
    // @ts-expect-error Same for the upper bound.
    expect(() => max(undefined)).toThrow(failure)
  })
})
