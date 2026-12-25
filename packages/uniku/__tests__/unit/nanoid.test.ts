import { InvalidInputError, nanoid, URL_ALPHABET } from '@/src/nanoid/nanoid'
import { expectValidTypeGuard } from '../helpers/assertions'
import { expectDistinctRandomSamples, expectIidDuplicateRatio } from '../helpers/randomness'

describe('nanoid', () => {
  it('generates a 21-character string by default', () => {
    const id = nanoid()
    expect(id).toHaveLength(21)
  })

  it('generates URL-safe characters only', () => {
    const id = nanoid()
    expect(id).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('maps and consumes pooled random bytes sequentially', async () => {
    let nextByte = 0
    const getRandomValues = vi.fn((bytes: Uint8Array): Uint8Array => {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = nextByte
        nextByte = (nextByte + 1) & 0xff
      }
      return bytes
    })
    vi.stubGlobal('crypto', { getRandomValues })
    vi.resetModules()

    try {
      const { nanoid: isolatedNanoid } = await import('@/src/nanoid/nanoid')

      expect(isolatedNanoid(4)).toBe('ABCD')
      expect(isolatedNanoid(4)).toBe('EFGH')
      expect(getRandomValues).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('maps one pooled random byte to each character at every short length', async () => {
    let nextByte = 0
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array): Uint8Array => {
        for (let i = 0; i < bytes.length; i++) {
          bytes[i] = nextByte
          nextByte = (nextByte + 1) & 0xff
        }
        return bytes
      },
    })

    try {
      // Bytes count up, so every ID is a run of consecutive alphabet characters.
      const runs = URL_ALPHABET.repeat(2)
      for (const size of [...Array.from({ length: 24 }, (_, i) => i + 1), 32]) {
        nextByte = 0
        vi.resetModules()
        const { nanoid: isolatedNanoid } = await import('@/src/nanoid/nanoid')

        expect(isolatedNanoid(size) + isolatedNanoid(size)).toBe(URL_ALPHABET.slice(0, size * 2))

        // Enough IDs to refill the 4 KB pool at every size.
        const ids = Array.from({ length: 5000 }, () => isolatedNanoid(size))
        expect(ids.filter((id) => id.length !== size || !runs.includes(id))).toEqual([])
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('generates custom size with number argument', () => {
    expect(nanoid(10)).toHaveLength(10)
    expect(nanoid(50)).toHaveLength(50)
  })

  it('generates custom length with options', () => {
    expect(nanoid({ length: 10 })).toHaveLength(10)
  })

  describe('deprecated size alias', () => {
    // TODO(v1-rc.1): remove this block together with the `size` option.
    it('produces the same output as length until 1.0.0-rc.1', () => {
      const random = new Uint8Array(32).fill(7)
      expect(nanoid({ size: 10, random })).toBe(nanoid({ length: 10, random }))
    })

    it('validates the size range', () => {
      expect(() => nanoid({ size: -1 })).toThrow(InvalidInputError)
      expect(() => nanoid({ size: 3000 })).toThrow(InvalidInputError)
    })

    it('rejects passing both length and size', () => {
      let error: unknown
      try {
        nanoid({ length: 10, size: 10 })
      } catch (caught) {
        error = caught
      }

      expect(error).toBeInstanceOf(InvalidInputError)
      expect(error).toMatchObject({ code: 'CONFLICTING_OPTIONS', strategy: 'nanoid' })
    })
  })

  it('generates with custom alphabet', () => {
    const id = nanoid({ alphabet: '0123456789abcdef', length: 12 })
    expect(id).toHaveLength(12)
    expect(id).toMatch(/^[0-9a-f]+$/)
  })

  it('generates deterministic output with random option', () => {
    const random = new Uint8Array(128).fill(42)
    const id1 = nanoid({ random: new Uint8Array(random) })
    const id2 = nanoid({ random: new Uint8Array(random) })
    expect(id1).toBe(id2)
  })

  it('generates unique IDs', () => {
    expectDistinctRandomSamples({
      count: 100_000,
      randomBits: 126,
      generate: nanoid,
    })
  })

  it('matches the IID duplicate ratio for a deliberately small configured namespace', () => {
    expectIidDuplicateRatio({
      count: 20_000,
      possibleValues: 16 ** 4,
      generate: () => nanoid({ alphabet: '0123456789abcdef', length: 4 }),
    })
  })

  it('handles high-throughput generation', { timeout: 30000 }, () => {
    expectDistinctRandomSamples({
      count: 50_000,
      randomBits: 126,
      generate: nanoid,
    })
  })

  it('exports URL_ALPHABET constant', () => {
    expect(URL_ALPHABET).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-')
    expect(URL_ALPHABET).toHaveLength(64)
  })

  describe('isValid', () => {
    it('returns true for valid nanoid strings', () => {
      expect(nanoid.isValid(nanoid())).toBe(true)
      expect(nanoid.isValid('V1StGXR8_Z5jdHi6B-myT')).toBe(true)
      expect(nanoid.isValid('abc')).toBe(true)
    })

    it('returns false for invalid inputs', () => {
      expect(nanoid.isValid('')).toBe(false)
      expect(nanoid.isValid('invalid!@#')).toBe(false)
    })

    it('returns false for non-strings', () => {
      expect(nanoid.isValid(null)).toBe(false)
      expect(nanoid.isValid(undefined)).toBe(false)
      expect(nanoid.isValid(123)).toBe(false)
      expect(nanoid.isValid({})).toBe(false)
      expect(nanoid.isValid([])).toBe(false)
    })

    it('acts as type guard', () => {
      const maybeId: unknown = nanoid()
      expectValidTypeGuard<string>(maybeId, nanoid.isValid)
      expect(maybeId.length).toBe(21)
    })
  })

  describe('create', () => {
    const HEX = '0123456789abcdef'

    it('binds an alphabet and length', () => {
      const hexId = nanoid.create({ alphabet: HEX, length: 12 })

      expect(hexId()).toMatch(/^[0-9a-f]{12}$/)
      expect(hexId()).not.toBe(hexId())
    })

    it('uses the default alphabet and length for the options it is not given', () => {
      expect(nanoid.create()()).toMatch(/^[A-Za-z0-9_-]{21}$/)
      expect(nanoid.create({ length: 5 })()).toMatch(/^[A-Za-z0-9_-]{5}$/)
      expect(nanoid.create({ alphabet: HEX })()).toMatch(/^[0-9a-f]{21}$/)
    })

    it('validates the exact length and alphabet, unlike nanoid.isValid', () => {
      const hexId = nanoid.create({ alphabet: HEX, length: 12 })

      expect(hexId.isValid(hexId())).toBe(true)
      expect(hexId.isValid('0123456789a')).toBe(false)
      expect(hexId.isValid('0123456789abc')).toBe(false)
      expect(hexId.isValid('0123456789aG')).toBe(false)
      expect(hexId.isValid('0123456789\u{1F984}')).toBe(false)
      expect(hexId.isValid(123456789012)).toBe(false)
    })

    it('treats regular expression characters in an alphabet literally', () => {
      const id = nanoid.create({ alphabet: ']^-\\', length: 4 })

      expect(id.isValid(']^-\\')).toBe(true)
      expect(id.isValid('abcd')).toBe(false)
    })

    it('rejects bad options when it is created', () => {
      expect(() => nanoid.create({ alphabet: 'aa' })).toThrow(expect.objectContaining({ code: 'ALPHABET_DUPLICATE' }))
      expect(() => nanoid.create({ length: 0 })).toThrow(expect.objectContaining({ code: 'LENGTH_OUT_OF_RANGE' }))
    })
  })

  describe('edge cases', () => {
    it('rejects size 0 instead of returning an empty id', () => {
      expect(() => nanoid(0)).toThrow(
        expect.objectContaining({ _tag: 'InvalidInputError', code: 'LENGTH_OUT_OF_RANGE', strategy: 'nanoid' }),
      )
      expect(() => nanoid({ length: 0 })).toThrow(expect.objectContaining({ code: 'LENGTH_OUT_OF_RANGE' }))
    })

    it('reports the supported length range', () => {
      expect(() => nanoid(2049)).toThrow(
        expect.objectContaining({
          code: 'LENGTH_OUT_OF_RANGE',
          message: 'Length must be an integer between 1 and 2048',
        }),
      )
      expect(nanoid(2048)).toHaveLength(2048)
    })

    it('handles size 1', () => {
      const id = nanoid(1)
      expect(id).toHaveLength(1)
      expect(id).toMatch(/^[A-Za-z0-9_-]$/)
    })

    it('handles large sizes', () => {
      const id = nanoid(1000)
      expect(id).toHaveLength(1000)
    })

    it('throws for negative size', () => {
      expect(() => nanoid(-1)).toThrow(InvalidInputError)
    })

    it('throws for non-integer size', () => {
      expect(() => nanoid(3.5)).toThrow(InvalidInputError)
    })

    it('throws for size exceeding MAX_SIZE', () => {
      expect(() => nanoid(3000)).toThrow(InvalidInputError)
    })

    it('throws for invalid alphabet', () => {
      expect(() => nanoid({ alphabet: '' })).toThrow()
      expect(() => nanoid({ alphabet: 'a' })).toThrow()
      expect(() => nanoid({ alphabet: 'aab' })).toThrow() // duplicates
    })

    it('throws for non-printable ASCII in alphabet', () => {
      expect(() => nanoid({ alphabet: 'ab\x00c' })).toThrow() // null char
      expect(() => nanoid({ alphabet: 'ab\x1Fc' })).toThrow() // control char
    })

    it('throws for insufficient random bytes', () => {
      expect(() => nanoid({ random: new Uint8Array(5) })).toThrow(/Insufficient/)
    })
  })

  describe('non-power-of-2 alphabet (rejection sampling)', () => {
    it('works with 26-char alphabet (letters only)', () => {
      const ALPHA_ONLY = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      const id = nanoid({ alphabet: ALPHA_ONLY, length: 16 })
      expect(id).toHaveLength(16)
      expect(id).toMatch(/^[A-Z]+$/)
    })

    it('works with 10-char alphabet (digits only)', () => {
      const DIGITS_ONLY = '0123456789'
      const id = nanoid({ alphabet: DIGITS_ONLY, length: 20 })
      expect(id).toHaveLength(20)
      expect(id).toMatch(/^[0-9]+$/)
    })

    it('generates unique IDs with non-power-of-2 alphabet', () => {
      const ALPHA_ONLY = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
      expectDistinctRandomSamples({
        count: 10_000,
        randomBits: 94,
        generate: () => nanoid({ alphabet: ALPHA_ONLY, length: 20 }),
      })
    })

    it('has approximately uniform distribution for non-power-of-2 alphabet', () => {
      // Verify no modulo bias: each character should appear roughly equally
      const ALPHA = 'ABCDEFGHIJ' // 10 chars (not power of 2)
      const counts: Record<string, number> = {}
      for (const char of ALPHA) {
        counts[char] = 0
      }

      // Generate many single-char IDs
      for (let i = 0; i < 10_000; i += 1) {
        const id = nanoid({ alphabet: ALPHA, length: 1 })
        counts[id] += 1
      }

      // Each char should appear ~1000 times (10000 / 10)
      // Allow 30% variance for statistical noise
      for (const char of ALPHA) {
        expect(counts[char]).toBeGreaterThan(700)
        expect(counts[char]).toBeLessThan(1300)
      }
    })
  })

  describe('power-of-2 alphabet fast path', () => {
    it('works with 16-char alphabet (hex)', () => {
      const HEX_ALPHABET = '0123456789abcdef'
      const id = nanoid({ alphabet: HEX_ALPHABET, length: 12 })
      expect(id).toHaveLength(12)
      expect(id).toMatch(/^[0-9a-f]+$/)
    })

    it('works with 32-char alphabet (base32)', () => {
      const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
      const id = nanoid({ alphabet: BASE32_ALPHABET, length: 16 })
      expect(id).toHaveLength(16)
      expect(id).toMatch(/^[A-Z2-7]+$/)
    })

    it('uses fast path for default 64-char alphabet', () => {
      // Default alphabet has 64 chars (power of 2), should use fast path
      const id = nanoid()
      expect(id).toHaveLength(21)
      expect(id).toMatch(/^[A-Za-z0-9_-]+$/)
    })

    it('generates deterministic output with exact size bytes for power-of-2 alphabet', () => {
      // For power-of-2 alphabets, we only need exactly `size` bytes
      const random = new Uint8Array(21).fill(42)
      const id = nanoid({ random })
      expect(id).toHaveLength(21)
      // Each byte 42 & 63 = 42, which maps to URL_ALPHABET[42] = 'q'
      expect(id).toBe('qqqqqqqqqqqqqqqqqqqqq')
    })

    it('throws for insufficient random bytes in fast path', () => {
      // For default 64-char alphabet (power-of-2), need exactly 21 bytes for size 21
      expect(() => nanoid({ random: new Uint8Array(20) })).toThrow(/Insufficient/)
    })

    it('generates unique IDs with power-of-2 alphabet', () => {
      const HEX_ALPHABET = '0123456789abcdef'
      expectDistinctRandomSamples({
        count: 10_000,
        randomBits: 96,
        generate: () => nanoid({ alphabet: HEX_ALPHABET, length: 24 }),
      })
    })
  })
})
