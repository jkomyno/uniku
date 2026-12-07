import { describe, expect, it } from '@effect/vitest'
import { assertInstanceOf } from '@effect/vitest/utils'
import * as Effect from 'effect/Effect'
import { objectid } from 'uniku/objectid'
import { CliError } from '@/src/domain/errors'
import { generateObjectid } from '@/src/generators/objectid'

describe('generateObjectid', () => {
  it.effect('generates a single ObjectID', () =>
    Effect.gen(function* () {
      const ids = yield* generateObjectid({ count: 1 })
      expect(ids).toHaveLength(1)
      // ObjectID is 24 chars, lowercase hex
      expect(ids[0].length).toBe(24)
      expect(ids[0]).toMatch(/^[0-9a-f]+$/)
    }),
  )

  it.effect('generates multiple ObjectIDs', () =>
    Effect.gen(function* () {
      const ids = yield* generateObjectid({ count: 3 })
      expect(ids).toHaveLength(3)
    }),
  )

  it.effect('generates ObjectID with explicit timestamp', () =>
    Effect.gen(function* () {
      const msecs = 1_720_000_000_123
      const ids = yield* generateObjectid({ count: 1, timestamp: msecs })
      expect(ids).toHaveLength(1)
      expect(objectid.timestamp(ids[0])).toBe(1_720_000_000_000)
    }),
  )

  it.effect('writes an explicit counter into the trailing three bytes', () =>
    Effect.gen(function* () {
      const counter = 0x010203
      const ids = yield* generateObjectid({ count: 1, timestamp: 1_720_000_000_123, counter })
      // ObjectID is 4 timestamp bytes, 5 random bytes, then the counter.
      const bytes = objectid.toBytes(ids[0])
      expect(Array.from(bytes.slice(9))).toEqual([0x01, 0x02, 0x03])
    }),
  )

  it.effect('rejects a counter above 24 bits with the library code', () =>
    Effect.gen(function* () {
      const error = yield* generateObjectid({ count: 1, counter: 0x1_000_000 }).pipe(Effect.flip)
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('COUNTER_OUT_OF_RANGE')
    }),
  )
})
