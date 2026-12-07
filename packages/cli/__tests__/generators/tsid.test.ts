import { describe, expect, it } from '@effect/vitest'
import { assertInstanceOf } from '@effect/vitest/utils'
import * as Effect from 'effect/Effect'
import { tsid } from 'uniku/tsid'
import { afterEach, vi } from 'vitest'
import { CliError } from '@/src/domain/errors'
import { generateTsid } from '@/src/generators/tsid'

const TIMESTAMP_MSECS = 1_720_000_000_000

const counterOf = (id: string, nodeBits: number): number =>
  Number(tsid.fromString(id) & BigInt((1 << (22 - nodeBits)) - 1))

describe('generateTsid', () => {
  afterEach(() => vi.restoreAllMocks())

  it.effect('keeps configured batches unique across calls within one millisecond', () =>
    Effect.gen(function* () {
      vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
      const options = { count: 8, node: 5, nodeBits: 20 }
      const first = yield* generateTsid(options)
      const second = yield* generateTsid(options)
      const ids = [...first, ...second]

      expect(new Set(ids).size).toBe(ids.length)
      expect(ids).toEqual([...ids].sort())
    }),
  )

  it.effect('keeps one node identity throughout a fixed-timestamp batch', () =>
    Effect.gen(function* () {
      const ids = yield* generateTsid({ count: 10, timestamp: 1_720_000_000_123, nodeBits: 20 })
      const nodes = ids.map((id) => (tsid.fromString(id) >> 2n) & 0xfffffn)

      expect(new Set(nodes).size).toBe(1)
      expect(ids).toEqual([...ids].sort())
      expect(new Set(ids).size).toBe(ids.length)
    }),
  )

  it.effect('generates a single TSID', () =>
    Effect.gen(function* () {
      const ids = yield* generateTsid({ count: 1 })
      expect(ids).toHaveLength(1)
      // TSID is 13 chars, Crockford Base32, leading char restricted to 0-9A-F.
      expect(typeof ids[0]).toBe('string')
      expect(ids[0].length).toBe(13)
      expect(ids[0]).toMatch(/^[0-9A-Fa-f][0-9A-HJKMNP-TV-Z]{12}$/i)
    }),
  )

  it.effect('generates multiple TSIDs, never leaking raw bigints', () =>
    Effect.gen(function* () {
      const ids = yield* generateTsid({ count: 3 })
      expect(ids).toHaveLength(3)
      for (const id of ids) {
        expect(typeof id).toBe('string')
      }
    }),
  )

  it.effect('generates TSID with explicit timestamp', () =>
    Effect.gen(function* () {
      const msecs = 1_720_000_000_123
      const ids = yield* generateTsid({ count: 1, timestamp: msecs })
      expect(ids).toHaveLength(1)
      const value = tsid.fromString(ids[0])
      expect(tsid.timestamp(value)).toBe(msecs)
    }),
  )

  it.effect('generates TSID with explicit node and node-bits', () =>
    Effect.gen(function* () {
      const node = 5
      const nodeBits = 4
      const ids = yield* generateTsid({ count: 1, node, nodeBits })
      expect(ids).toHaveLength(1)
      const value = tsid.fromString(ids[0])
      const counterBits = 22 - nodeBits
      const nodeMask = (1 << nodeBits) - 1
      const decodedNode = Number((value >> BigInt(counterBits)) & BigInt(nodeMask))
      expect(decodedNode).toBe(node)
    }),
  )

  it.effect('generates TSID with explicit node using the default node-bits', () =>
    Effect.gen(function* () {
      const node = 42
      const ids = yield* generateTsid({ count: 1, node })
      expect(ids).toHaveLength(1)
      const value = tsid.fromString(ids[0])
      const counterBits = 22 - 10 // default nodeBits is 10
      const nodeMask = (1 << 10) - 1
      const decodedNode = Number((value >> BigInt(counterBits)) & BigInt(nodeMask))
      expect(decodedNode).toBe(node)
    }),
  )

  it.effect('starts an explicit counter at the requested value and steps by one', () =>
    Effect.gen(function* () {
      const nodeBits = 10
      const ids = yield* generateTsid({ count: 3, timestamp: TIMESTAMP_MSECS, node: 5, nodeBits, counter: 100 })
      expect(ids.map((id) => counterOf(id, nodeBits))).toEqual([100, 101, 102])
      expect(ids.map((id) => tsid.timestamp(tsid.fromString(id)))).toEqual([
        TIMESTAMP_MSECS,
        TIMESTAMP_MSECS,
        TIMESTAMP_MSECS,
      ])
    }),
  )

  it.effect('advances the embedded millisecond when the counter range fills', () =>
    Effect.gen(function* () {
      // node-bits 20 leaves two counter bits, so counter 3 wraps into the next millisecond.
      const nodeBits = 20
      const ids = yield* generateTsid({ count: 3, timestamp: TIMESTAMP_MSECS, node: 5, nodeBits, counter: 3 })
      expect(ids.map((id) => counterOf(id, nodeBits))).toEqual([3, 0, 1])
      expect(ids.map((id) => tsid.timestamp(tsid.fromString(id)))).toEqual([
        TIMESTAMP_MSECS,
        TIMESTAMP_MSECS + 1,
        TIMESTAMP_MSECS + 1,
      ])
    }),
  )

  it.effect('rejects a counter that does not fit the counter range', () =>
    Effect.gen(function* () {
      const error = yield* generateTsid({
        count: 1,
        timestamp: TIMESTAMP_MSECS,
        nodeBits: 20,
        counter: 4,
      }).pipe(Effect.flip)
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('COUNTER_OUT_OF_RANGE')
      expect(error.hint).toContain('0 to 3')
    }),
  )

  it.effect('applies a custom epoch to the embedded timestamp', () =>
    Effect.gen(function* () {
      const epoch = 1_600_000_000_000
      const ids = yield* generateTsid({ count: 1, timestamp: TIMESTAMP_MSECS, epoch })
      const value = tsid.fromString(ids[0])
      expect(tsid.timestamp(value, epoch)).toBe(TIMESTAMP_MSECS)
      // Without the custom epoch the same bytes read as a different instant.
      expect(tsid.timestamp(value)).toBe(TIMESTAMP_MSECS - epoch + 1_577_836_800_000)
    }),
  )

  it.effect('rejects an epoch later than the timestamp', () =>
    Effect.gen(function* () {
      const error = yield* generateTsid({ count: 1, timestamp: TIMESTAMP_MSECS, epoch: TIMESTAMP_MSECS + 1 }).pipe(
        Effect.flip,
      )
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('TIMESTAMP_OUT_OF_RANGE')
    }),
  )

  it.effect('batch generation with a tiny counter range (--node-bits 20) never produces duplicates', () =>
    Effect.gen(function* () {
      // counterBits = 22 - 20 = 2, only 4 possible counter values - a naive
      // independent-random-draw-per-id implementation would collide almost
      // certainly across 10 ids; the fix must step the counter deterministically.
      const ids = yield* generateTsid({ count: 10, node: 5, nodeBits: 20 })
      expect(ids).toHaveLength(10)
      expect(new Set(ids).size).toBe(10)
      const sorted = [...ids].sort()
      expect(ids).toEqual(sorted)
    }),
  )
})
