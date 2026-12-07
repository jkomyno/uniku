import { describe, expect, it } from '@effect/vitest'
import { assertInstanceOf } from '@effect/vitest/utils'
import * as Effect from 'effect/Effect'
import { xid } from 'uniku/xid'
import { CliError } from '@/src/domain/errors'
import { generateXid } from '@/src/generators/xid'

describe('generateXid', () => {
  it.effect('generates XIDs with a supplied timestamp', () =>
    Effect.gen(function* () {
      const ids = yield* generateXid({ count: 3, timestamp: 1_720_000_000_123 })
      expect(ids).toHaveLength(3)
      expect(ids.every((id) => xid.isValid(id))).toBe(true)
      expect(ids.every((id) => xid.timestamp(id) === 1_720_000_000_000)).toBe(true)
    }),
  )

  it.effect('writes an explicit counter into the trailing three bytes', () =>
    Effect.gen(function* () {
      const counter = 0x010203
      const ids = yield* generateXid({ count: 1, timestamp: 1_720_000_000_123, counter })
      // XID is 4 timestamp bytes, 3 machine bytes, 2 process bytes, then the counter.
      const bytes = xid.toBytes(ids[0])
      expect(Array.from(bytes.slice(9))).toEqual([0x01, 0x02, 0x03])
    }),
  )

  it.effect('rejects a counter above 24 bits with the library code', () =>
    Effect.gen(function* () {
      const error = yield* generateXid({ count: 1, counter: 0x1_000_000 }).pipe(Effect.flip)
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('COUNTER_OUT_OF_RANGE')
    }),
  )
})
