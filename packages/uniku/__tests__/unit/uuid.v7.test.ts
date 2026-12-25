import { afterEach } from 'vitest'
import { InvalidInputError, uuidv7 } from '@/src/uuid/v7'
import { expectValidTypeGuard } from '../helpers/assertions'

const MAX_MSECS = 0xffffffffffff

async function importFreshUuidV7Module() {
  vi.resetModules()
  return import('@/src/uuid/v7')
}

/** Import a fresh module whose first counter is 0x7fffffff, the last value before overflow. */
async function importUuidV7AtLastCounter() {
  vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((array) => {
    if (array instanceof Uint8Array) array.fill(0xff)
    return array
  })
  return importFreshUuidV7Module()
}

function compareBytes(left: Uint8Array, right: Uint8Array): number {
  for (let i = 0; i < left.length; i += 1) {
    if (left[i] !== right[i]) {
      return left[i] - right[i]
    }
  }
  return 0
}

describe('uuidv7', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('generates a valid UUID v7 string', () => {
    const id = uuidv7()
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    expect(id.length).toBe(36)
  })

  describe('NIL and MAX constants', () => {
    it('has correct NIL constant', () => {
      expect(uuidv7.NIL).toBe('00000000-0000-0000-0000-000000000000')
      expect(uuidv7.NIL.length).toBe(36)
    })

    it('has correct MAX constant', () => {
      expect(uuidv7.MAX).toBe('ffffffff-ffff-ffff-ffff-ffffffffffff')
      expect(uuidv7.MAX.length).toBe(36)
    })

    it('NIL round-trips through bytes', () => {
      const bytes = uuidv7.toBytes(uuidv7.NIL)
      expect(bytes.every((b) => b === 0)).toBe(true)
      expect(uuidv7.fromBytes(bytes)).toBe(uuidv7.NIL)
    })

    it('MAX round-trips through bytes', () => {
      const bytes = uuidv7.toBytes(uuidv7.MAX)
      expect(bytes.every((b) => b === 0xff)).toBe(true)
      expect(uuidv7.fromBytes(bytes)).toBe(uuidv7.MAX)
    })

    it('NIL has timestamp 0', () => {
      expect(uuidv7.timestamp(uuidv7.NIL)).toBe(0)
    })
  })

  it('sets version and variant bits', () => {
    const bytes = uuidv7.toBytes(uuidv7())
    expect(bytes[6] >> 4).toBe(7)
    expect((bytes[8] & 0xc0) === 0x80).toBe(true)
  })

  it('encodes the timestamp in the first 6 bytes', () => {
    const ms = 1_702_387_456_789
    const bytes = uuidv7.toBytes(uuidv7({ msecs: ms, counter: 0, random: new Uint8Array(16) }))

    let decoded = 0
    for (let i = 0; i < 6; i += 1) {
      decoded = decoded * 256 + bytes[i]
    }

    expect(decoded).toBe(ms)
  })

  it('extracts the timestamp from a UUID v7 string', () => {
    const ms = 1_702_387_456_789
    const id = uuidv7({ msecs: ms, counter: 0, random: new Uint8Array(16) })
    expect(uuidv7.timestamp(id)).toBe(ms)
  })

  describe('timestamp version guard', () => {
    it('rejects UUIDs that are not version 7', () => {
      const notV7 = [
        'f47ac10b-58cc-4372-a567-0e02b2c3d479',
        '2ed6657d-e927-568b-95e1-2665a8aea6a2',
        // Version 7 nibble with a non-RFC variant is not a UUID v7 either.
        '01890a5d-ac96-774b-ccce-b302099a8057',
      ]

      for (const id of notV7) {
        expect(() => uuidv7.timestamp(id), id).toThrow(
          expect.objectContaining({ _tag: 'InvalidInputError', code: 'UUID_NOT_V7', strategy: 'uuid' }),
        )
      }
    })

    it('still accepts the NIL and MAX sentinels', () => {
      expect(uuidv7.timestamp(uuidv7.NIL)).toBe(0)
      expect(uuidv7.timestamp(uuidv7.MAX)).toBe(0xffffffffffff)
    })
  })

  it('increases lexicographically within the same millisecond', async () => {
    const { uuidv7: freshUuidV7 } = await importFreshUuidV7Module()
    const ms = 1_702_387_456_789
    vi.spyOn(Date, 'now').mockReturnValue(ms)
    const samples = 1_000
    const bytesList = new Array<Uint8Array>(samples)

    for (let i = 0; i < samples; i += 1) {
      bytesList[i] = freshUuidV7.toBytes(freshUuidV7())
    }

    for (let i = 0; i < samples - 1; i += 1) {
      expect(compareBytes(bytesList[i], bytesList[i + 1])).toBeLessThan(0)
    }
  })

  it('preserves monotonic order and timestamp when the clock moves backwards', async () => {
    const { uuidv7: freshUuidV7 } = await importFreshUuidV7Module()
    const ms = 1_702_387_456_789
    vi.spyOn(Date, 'now')
      .mockReturnValueOnce(ms)
      .mockReturnValueOnce(ms - 5_000)

    const first = freshUuidV7()
    const second = freshUuidV7()

    expect(compareBytes(freshUuidV7.toBytes(first), freshUuidV7.toBytes(second))).toBeLessThan(0)
    expect(freshUuidV7.timestamp(first)).toBe(ms)
    expect(freshUuidV7.timestamp(second)).toBe(ms)
  })

  it('round-trips through byte helpers', () => {
    const id = uuidv7()
    expect(uuidv7.fromBytes(uuidv7.toBytes(id))).toBe(id.toLowerCase())
  })

  it('supports options and buffer output', () => {
    const options = {
      msecs: 1_702_387_456_789,
      counter: 0x12345678,
      random: new Uint8Array(16),
    }
    const buffer = new Uint8Array(32)
    const offset = 8

    const result = uuidv7(options, buffer, offset)
    expect(result).toBe(buffer)

    const fromString = uuidv7.toBytes(uuidv7(options))
    for (let i = 0; i < fromString.length; i += 1) {
      expect(buffer[offset + i]).toBe(fromString[i])
    }
  })

  describe('deprecated seq alias', () => {
    // TODO(v1-rc.1): remove this block together with the `seq` option.
    it('produces the same output as counter until 1.0.0-rc.1', () => {
      const msecs = 1_702_387_456_789
      const random = new Uint8Array(16).fill(42)
      expect(uuidv7({ msecs, seq: 0x12345678, random })).toBe(uuidv7({ msecs, counter: 0x12345678, random }))
    })

    it('validates the seq range', () => {
      let error: unknown
      try {
        uuidv7({ seq: -1 })
      } catch (caught) {
        error = caught
      }

      expect(error).toBeInstanceOf(InvalidInputError)
      expect(error).toMatchObject({ code: 'COUNTER_OUT_OF_RANGE', strategy: 'uuid' })
    })

    it('rejects passing both counter and seq', () => {
      let error: unknown
      try {
        uuidv7({ counter: 1, seq: 1 })
      } catch (caught) {
        error = caught
      }

      expect(error).toBeInstanceOf(InvalidInputError)
      expect(error).toMatchObject({ code: 'CONFLICTING_OPTIONS', strategy: 'uuid' })
    })
  })

  describe('isValid', () => {
    it('returns true for valid UUID v7 strings', () => {
      expect(uuidv7.isValid(uuidv7())).toBe(true)
      expect(uuidv7.isValid('01890f41-6b46-7e38-8f1d-7a5a8b7d83f1')).toBe(true)
      expect(uuidv7.isValid('01890F41-6B46-7E38-8F1D-7A5A8B7D83F1')).toBe(true)
    })

    it('returns true for 1,000 generated ids', () => {
      for (let i = 0; i < 1_000; i += 1) {
        expect(uuidv7.isValid(uuidv7())).toBe(true)
      }
    })

    it('returns false for wrong length or format', () => {
      expect(uuidv7.isValid('01890f41-6b46-7e38-8f1d-7a5a8b7d83f')).toBe(false)
      expect(uuidv7.isValid('01890f416b467e388f1d7a5a8b7d83f1')).toBe(false)
      expect(uuidv7.isValid('')).toBe(false)
    })

    it('returns false for invalid characters', () => {
      expect(uuidv7.isValid('g1890f41-6b46-7e38-8f1d-7a5a8b7d83f1')).toBe(false)
    })

    it('returns false for wrong version or variant', () => {
      expect(uuidv7.isValid('01890f41-6b46-4e38-8f1d-7a5a8b7d83f1')).toBe(false)
      expect(uuidv7.isValid('01890f41-6b46-7e38-7f1d-7a5a8b7d83f1')).toBe(false)
      expect(uuidv7.isValid('01890f41-6b46-7e38-cf1d-7a5a8b7d83f1')).toBe(false)
    })

    it('returns false for non-strings', () => {
      expect(uuidv7.isValid(null)).toBe(false)
      expect(uuidv7.isValid(undefined)).toBe(false)
      expect(uuidv7.isValid(123)).toBe(false)
      expect(uuidv7.isValid({})).toBe(false)
      expect(uuidv7.isValid([])).toBe(false)
    })

    it('acts as type guard', () => {
      const maybeId: unknown = uuidv7()
      expectValidTypeGuard<string>(maybeId, uuidv7.isValid)
      expect(maybeId.length).toBe(36)
    })
  })

  describe('sequence overflow', () => {
    it('increments timestamp when sequence overflows', async () => {
      const { uuidv7: freshUuidV7 } = await importUuidV7AtLastCounter()
      const ms = 1_702_387_456_789
      vi.spyOn(Date, 'now').mockReturnValue(ms)

      const first = freshUuidV7()
      const second = freshUuidV7()

      expect(freshUuidV7.isValid(first)).toBe(true)
      expect(freshUuidV7.isValid(second)).toBe(true)
      expect(freshUuidV7.timestamp(first)).toBe(ms)
      expect(freshUuidV7.timestamp(second)).toBe(ms + 1)
      expect(compareBytes(freshUuidV7.toBytes(first), freshUuidV7.toBytes(second))).toBeLessThan(0)
    })

    it('rejects a clock past 48 bits and recovers with it', async () => {
      const { uuidv7: freshUuidV7 } = await importFreshUuidV7Module()
      const clock = vi.spyOn(Date, 'now').mockReturnValue(MAX_MSECS + 1)
      expect(() => freshUuidV7()).toThrow(expect.objectContaining({ code: 'TIMESTAMP_OUT_OF_RANGE' }))

      clock.mockReturnValue(1_702_387_456_789)
      expect(freshUuidV7.timestamp(freshUuidV7())).toBe(1_702_387_456_789)
    })

    it('fails closed instead of wrapping the timestamp past 48 bits', async () => {
      const { uuidv7: freshUuidV7 } = await importUuidV7AtLastCounter()
      vi.spyOn(Date, 'now').mockReturnValue(MAX_MSECS)

      const first = freshUuidV7()
      expect(freshUuidV7.timestamp(first)).toBe(MAX_MSECS)

      // No later millisecond fits in the 48-bit field, so every further call must fail.
      expect(() => freshUuidV7()).toThrow(expect.objectContaining({ code: 'TIMESTAMP_OUT_OF_RANGE', strategy: 'uuid' }))
      expect(() => freshUuidV7()).toThrow(expect.objectContaining({ code: 'TIMESTAMP_OUT_OF_RANGE' }))
    })
  })
})
