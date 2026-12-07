import { describe, expect, it } from '@effect/vitest'
import { assertInstanceOf } from '@effect/vitest/utils'
import * as Effect from 'effect/Effect'
import { uuidv5 } from 'uniku/uuid/v5'
import { uuidv7 } from 'uniku/uuid/v7'
import { uuidv8 } from 'uniku/uuid/v8'
import { CliError } from '@/src/domain/errors'
import { generateUuid } from '@/src/generators/uuid'

// RFC 9562 Appendix A.4 test vector.
const RFC_V5_NAME = 'www.example.com'
const RFC_V5_DNS_ID = '2ed6657d-e927-568b-95e1-2665a8aea6a2'

const PAYLOAD_BYTES = Uint8Array.from({ length: 16 }, (_, index) => index)
const PAYLOAD_HEX = '000102030405060708090a0b0c0d0e0f'
const PAYLOAD_BASE64 = 'AAECAwQFBgcICQoLDA0ODw=='

const _run = <A, E>(self: Effect.Effect<A, E>) => Effect.runPromise(self)

describe('generateUuid', () => {
  it.effect('generates a single UUID v4 by default', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({ count: 1, version: 4, lowercase: false })
      expect(ids).toHaveLength(1)
      expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    }),
  )

  it.effect('generates multiple unique UUIDs', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({ count: 5, version: 4, lowercase: false })
      expect(ids).toHaveLength(5)
      expect(new Set(ids).size).toBe(5)
    }),
  )

  it.effect('generates UUID v7 with version nibble 7', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({ count: 1, version: 7, lowercase: false })
      expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    }),
  )

  it.effect('applies lowercase transform', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({ count: 1, version: 4, lowercase: true })
      expect(ids[0]).toBe(ids[0].toLowerCase())
    }),
  )

  it.effect('generates 0 IDs when count is 0', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({ count: 0, version: 4, lowercase: false })
      expect(ids).toHaveLength(0)
    }),
  )

  it.effect('derives the RFC 9562 UUID v5 vector from the dns alias', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({
        count: 1,
        version: 5,
        lowercase: false,
        name: RFC_V5_NAME,
        namespace: 'dns',
      })
      expect(ids).toEqual([RFC_V5_DNS_ID])
    }),
  )

  it.effect('resolves namespace aliases case-insensitively', () =>
    Effect.gen(function* () {
      for (const [alias, namespace] of [
        ['DNS', uuidv5.DNS],
        ['Url', uuidv5.URL],
        ['oid', uuidv5.OID],
        ['X500', uuidv5.X500],
      ] as const) {
        const ids = yield* generateUuid({ count: 1, version: 5, lowercase: false, name: 'n', namespace: alias })
        expect(ids).toEqual([uuidv5('n', namespace)])
      }
    }),
  )

  it.effect('accepts an explicit namespace UUID string', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({
        count: 1,
        version: 5,
        lowercase: false,
        name: RFC_V5_NAME,
        namespace: '6BA7B810-9DAD-11D1-80B4-00C04FD430C8',
      })
      expect(ids).toEqual([RFC_V5_DNS_ID])
    }),
  )

  it.effect('maps a malformed namespace UUID to a CliError carrying the library code', () =>
    Effect.gen(function* () {
      const error = yield* generateUuid({
        count: 1,
        version: 5,
        lowercase: false,
        name: RFC_V5_NAME,
        namespace: 'not-a-uuid',
      }).pipe(Effect.flip)
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('INVALID_LENGTH')
      expect(error.message).toContain('not-a-uuid')
    }),
  )

  it.effect('encodes a hex payload exactly as uuidv8 does', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({ count: 1, version: 8, lowercase: false, payload: PAYLOAD_HEX })
      expect(ids).toEqual([uuidv8(PAYLOAD_BYTES)])
    }),
  )

  it.effect('encodes a base64 payload exactly as uuidv8 does', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({
        count: 1,
        version: 8,
        lowercase: false,
        payload: PAYLOAD_BASE64,
        payloadEncoding: 'base64',
      })
      expect(ids).toEqual([uuidv8(PAYLOAD_BYTES)])
    }),
  )

  it.effect('writes the version nibble 8 and an RFC variant nibble for a v8 ID', () =>
    Effect.gen(function* () {
      const ids = yield* generateUuid({ count: 1, version: 8, lowercase: false, payload: PAYLOAD_HEX })
      expect(ids[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    }),
  )

  it.effect('surfaces BYTES_INVALID_LENGTH for a payload shorter than 16 bytes', () =>
    Effect.gen(function* () {
      const error = yield* generateUuid({ count: 1, version: 8, lowercase: false, payload: '00' }).pipe(Effect.flip)
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('BYTES_INVALID_LENGTH')
    }),
  )

  it.effect('rejects an unparseable payload', () =>
    Effect.gen(function* () {
      const error = yield* generateUuid({ count: 1, version: 8, lowercase: false, payload: 'not a payload' }).pipe(
        Effect.flip,
      )
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('INVALID_PAYLOAD')
    }),
  )

  it.effect('rejects an odd-length hex payload', () =>
    Effect.gen(function* () {
      const error = yield* generateUuid({ count: 1, version: 8, lowercase: false, payload: '000' }).pipe(Effect.flip)
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('INVALID_PAYLOAD')
    }),
  )

  it.effect('packs an explicit timestamp and counter into UUID v7', () =>
    Effect.gen(function* () {
      const msecs = 1_720_000_000_000
      const counter = 0x1234_5678
      const ids = yield* generateUuid({ count: 1, version: 7, lowercase: false, timestamp: msecs, counter })
      expect(uuidv7.timestamp(ids[0])).toBe(msecs)
      // UUID v7 packs a 32-bit sequence across bytes 6 to 10: 4 bits after the
      // version nibble, then 8, 6, 8, and 6 bits before the two random tail bits.
      const bytes = uuidv7.toBytes(ids[0])
      const sequence =
        ((((bytes[6] & 0x0f) << 28) | (bytes[7] << 20) | ((bytes[8] & 0x3f) << 14) | (bytes[9] << 6)) >>> 0) +
        (bytes[10] >>> 2)
      expect(sequence).toBe(counter)
    }),
  )

  const invalidOptionCases: ReadonlyArray<{
    readonly title: string
    readonly options: Parameters<typeof generateUuid>[0]
  }> = [
    { title: 'v5 without a name', options: { count: 1, version: 5, lowercase: false, namespace: 'dns' } },
    { title: 'v5 without a namespace', options: { count: 1, version: 5, lowercase: false, name: RFC_V5_NAME } },
    {
      title: 'v5 with count > 1',
      options: { count: 2, version: 5, lowercase: false, name: RFC_V5_NAME, namespace: 'dns' },
    },
    { title: 'a name with v4', options: { count: 1, version: 4, lowercase: false, name: RFC_V5_NAME } },
    { title: 'a namespace with v7', options: { count: 1, version: 7, lowercase: false, namespace: 'dns' } },
    { title: 'v8 without a payload', options: { count: 1, version: 8, lowercase: false } },
    { title: 'v8 with count > 1', options: { count: 2, version: 8, lowercase: false, payload: PAYLOAD_HEX } },
    { title: 'a payload with v4', options: { count: 1, version: 4, lowercase: false, payload: PAYLOAD_HEX } },
    { title: 'a payload with v5', options: { count: 1, version: 5, lowercase: false, payload: PAYLOAD_HEX } },
    { title: 'a counter with v4', options: { count: 1, version: 4, lowercase: false, counter: 1 } },
    {
      title: 'a timestamp with v8',
      options: { count: 1, version: 8, lowercase: false, payload: PAYLOAD_HEX, timestamp: 1 },
    },
  ]

  for (const { title, options } of invalidOptionCases) {
    it.effect(`rejects ${title}`, () =>
      Effect.gen(function* () {
        const error = yield* generateUuid(options).pipe(Effect.flip)
        assertInstanceOf(error, CliError)
        expect(error.code).toBe('INVALID_OPTIONS')
      }),
    )
  }
})
