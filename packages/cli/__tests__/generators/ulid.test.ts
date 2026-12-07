import { describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'
import { ulid } from 'uniku/ulid'
import { generateUlid } from '@/src/generators/ulid'

describe('generateUlid', () => {
  it.effect('generates a single ULID', () =>
    Effect.gen(function* () {
      const ids = yield* generateUlid({ count: 1, lowercase: false })
      expect(ids).toHaveLength(1)
      expect(ids[0]).toMatch(/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/i)
    }),
  )

  it.effect('generates multiple ULIDs', () =>
    Effect.gen(function* () {
      const ids = yield* generateUlid({ count: 3, lowercase: false })
      expect(ids).toHaveLength(3)
    }),
  )

  it.effect('generates ULID with explicit timestamp', () =>
    Effect.gen(function* () {
      const msecs = 1_720_000_000_123
      const ids = yield* generateUlid({ count: 1, timestamp: msecs, lowercase: false })
      expect(ids).toHaveLength(1)
      expect(ulid.timestamp(ids[0])).toBe(msecs)
    }),
  )

  it.effect('applies lowercase transform', () =>
    Effect.gen(function* () {
      const ids = yield* generateUlid({ count: 1, lowercase: true })
      expect(ids[0]).toBe(ids[0].toLowerCase())
    }),
  )
})
