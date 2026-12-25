import { bytesToUlid, decodeToBytes, decodeUlidTime } from '@/src/ulid/crockford'

const ZERO_RANDOM = '0'.repeat(16)

describe('crockford encoding', () => {
  describe('decodeUlidTime', () => {
    it('decodes zero, known, and maximum timestamps', () => {
      expect(decodeUlidTime(`0000000000${ZERO_RANDOM}`)).toBe(0)
      // 1469918176385 is a known test value from the ULID spec
      expect(decodeUlidTime(`01ARYZ6S41${ZERO_RANDOM}`)).toBe(1469918176385)
      expect(decodeUlidTime(`7ZZZZZZZZZ${ZERO_RANDOM}`)).toBe(281474976710655)
    })

    it('is case insensitive', () => {
      expect(decodeUlidTime(`01aryz6s41${ZERO_RANDOM}`)).toBe(1469918176385)
      expect(decodeUlidTime(`01ArYz6S41${ZERO_RANDOM}`)).toBe(1469918176385)
    })

    it('throws on invalid characters', () => {
      for (const char of ['I', 'L', 'O', 'U', '€']) {
        expect(() => decodeUlidTime(`01ARYZ6S4${char}${ZERO_RANDOM}`), char).toThrow()
      }
    })

    it('throws on wrong length', () => {
      expect(() => decodeUlidTime('01ARYZ6S41')).toThrow()
    })

    it('throws when the timestamp exceeds 48 bits', () => {
      expect(() => decodeUlidTime(`8ZZZZZZZZZ${ZERO_RANDOM}`)).toThrow()
    })
  })

  describe('decodeToBytes', () => {
    it('decodes a valid ULID to 16 bytes', () => {
      const bytes = decodeToBytes('01ARZ3NDEKTSV4RRFFQ69G5FAV')
      expect(bytes.length).toBe(16)
    })

    it('throws on wrong length', () => {
      expect(() => decodeToBytes('01ARZ3NDEKTSV4RRFFQ69G5FA')).toThrow()
      expect(() => decodeToBytes('01ARZ3NDEKTSV4RRFFQ69G5FAVX')).toThrow()
    })

    it('throws on invalid characters', () => {
      expect(() => decodeToBytes('01ARZ3NDEKTSV4RRFFQ69G5FAI')).toThrow()
    })

    it('throws on non-ASCII characters', () => {
      expect(() => decodeToBytes('€'.repeat(26))).toThrow()
    })

    it('throws when the timestamp exceeds 48 bits', () => {
      expect(() => decodeToBytes('8ZZZZZZZZZZZZZZZZZZZZZZZZZ')).toThrow()
    })

    it('is case insensitive', () => {
      const upper = decodeToBytes('01ARZ3NDEKTSV4RRFFQ69G5FAV')
      const lower = decodeToBytes('01arz3ndektsv4rrffq69g5fav')
      expect(upper).toEqual(lower)
    })
  })

  describe('bytesToUlid', () => {
    it('encodes 16 bytes to 26-character string', () => {
      const bytes = new Uint8Array(16)
      const ulid = bytesToUlid(bytes)
      expect(ulid.length).toBe(26)
    })

    it('produces uppercase output', () => {
      const bytes = new Uint8Array(16).fill(0xff)
      const ulid = bytesToUlid(bytes)
      expect(ulid).toBe(ulid.toUpperCase())
    })

    it('encodes the timestamp and random portions at their boundaries', () => {
      const bytes = new Uint8Array(16)
      expect(bytesToUlid(bytes)).toBe('0'.repeat(26))
      expect(bytesToUlid(bytes.fill(0xff))).toBe(`7${'Z'.repeat(25)}`)
      expect(bytesToUlid(bytes.fill(0, 6))).toBe(`7${'Z'.repeat(9)}${ZERO_RANDOM}`)
    })

    it('throws on short byte array', () => {
      expect(() => bytesToUlid(new Uint8Array(15))).toThrow()
    })
  })

  describe('round-trip encoding', () => {
    it('bytesToUlid/decodeToBytes round-trips', () => {
      for (let i = 0; i < 100; i += 1) {
        const bytes = new Uint8Array(16)
        globalThis.crypto.getRandomValues(bytes)
        // Ensure first byte doesn't cause overflow (must result in first char 0-7)
        bytes[0] = bytes[0] & 0x7f

        const ulid = bytesToUlid(bytes)
        const decoded = decodeToBytes(ulid)
        expect(decoded).toEqual(bytes)
      }
    })
  })
})
