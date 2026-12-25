import fc from 'fast-check'
import { decodeBase62, encodeBase62 } from '@/src/ksuid/base62'
import { decodeObjectIdHex, encodeObjectIdHex } from '@/src/objectid/hex'
import { typeid } from '@/src/typeid/typeid'
import { ulid } from '@/src/ulid/ulid'
import { uuid } from '@/src/uuid/uuid'

/** Checks the hand-written codecs against direct BigInt conversions. */

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

function toBase(bytes: Uint8Array, alphabet: string, length: number): string {
  const base = BigInt(alphabet.length)
  let value = bytes.reduce((sum, byte) => sum * 256n + BigInt(byte), 0n)
  let encoded = ''
  for (let i = 0; i < length; i += 1) {
    encoded = alphabet[Number(value % base)] + encoded
    value /= base
  }
  return encoded
}

/** Random bytes with long runs of zeros and ones, which exercise carries and leading zero limbs. */
const bytesOf = (length: number): fc.Arbitrary<Uint8Array> =>
  fc
    .array(fc.oneof(fc.constantFrom(0x00, 0xff), fc.integer({ min: 0, max: 255 })), {
      minLength: length,
      maxLength: length,
    })
    .map((values) => Uint8Array.from(values))

describe('codecs', () => {
  it('Base62 matches a BigInt conversion and round-trips', () => {
    fc.assert(
      fc.property(bytesOf(20), (bytes) => {
        const encoded = encodeBase62(bytes)
        expect(encoded).toBe(toBase(bytes, BASE62, 27))
        expect(decodeBase62(encoded)).toEqual(bytes)
      }),
    )
  })

  it('Crockford and TypeID Base32 match a BigInt conversion and round-trip', () => {
    fc.assert(
      fc.property(bytesOf(16), (bytes) => {
        const expected = toBase(bytes, CROCKFORD, 26)
        expect(ulid.fromBytes(bytes)).toBe(expected)
        expect(ulid.toBytes(expected)).toEqual(bytes)
        expect(typeid.fromBytes('', bytes)).toBe(expected.toLowerCase())
        expect(typeid.toBytes(expected.toLowerCase())).toEqual(bytes)
      }),
    )
  })

  it('UUID and ObjectID hex round-trip in either case', () => {
    fc.assert(
      fc.property(bytesOf(16), (bytes) => {
        const hex = toBase(bytes, '0123456789abcdef', 32)
        const id = uuid.fromBytes(bytes)
        expect(id.replaceAll('-', '')).toBe(hex)
        expect(uuid.toBytes(id)).toEqual(bytes)
        expect(uuid.toBytes(id.toUpperCase())).toEqual(bytes)

        const objectId = encodeObjectIdHex(bytes.subarray(0, 12))
        expect(objectId).toBe(hex.slice(0, 24))
        expect(decodeObjectIdHex(objectId.toUpperCase())).toEqual(bytes.slice(0, 12))
      }),
    )
  })

  it('reports the first invalid UUID digit wherever it is', () => {
    const id = '018e5e5c-7c8a-7000-8000-000000000000'

    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 35 }).filter((position) => id[position] !== '-'),
        fc.constantFrom('g', 'G', '/', ':', '@', '`', ' ', '\u0130', '\uff10'),
        (position, char) => {
          expect(() => uuid.toBytes(id.slice(0, position) + char + id.slice(position + 1))).toThrow(
            expect.objectContaining({ code: 'INVALID_CHAR', message: expect.stringMatching(` ${position}$`) }),
          )
        },
      ),
    )
  })
})
