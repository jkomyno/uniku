import { SELF } from 'cloudflare:test'
import { describe, expect, it } from 'vitest'

/**
 * Generator configuration for parameterized tests
 */
const generators = [
  { name: 'uuid-v4', pattern: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i },
  { name: 'uuid-v5', pattern: /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i },
  { name: 'uuid-v7', pattern: /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i },
  { name: 'typeid', pattern: /^user_[0-7][0-9abcdefghjkmnpqrstvwxyz]{25}$/ },
  { name: 'ulid', pattern: /^[0-9A-HJKMNP-TV-Z]{26}$/ },
  { name: 'ksuid', pattern: /^[0-9A-Za-z]{27}$/ },
  { name: 'objectid', pattern: /^[0-9a-f]{24}$/i },
  { name: 'tsid', pattern: /^[0-9A-Fa-f][0-9A-HJKMNP-TV-Z]{12}$/i },
  { name: 'xid', pattern: /^[0-9a-v]{19}[0g]$/ },
  { name: 'cuid2', pattern: /^[a-z][a-z0-9]+$/ },
  { name: 'nanoid', pattern: /^[A-Za-z0-9_-]+$/ },
] as const

const generatorsWithBytes = [
  { name: 'uuid-v4', byteLength: 16 },
  { name: 'uuid-v5', byteLength: 16 },
  { name: 'uuid-v7', byteLength: 16 },
  { name: 'typeid', byteLength: 16 },
  { name: 'ulid', byteLength: 16 },
  { name: 'ksuid', byteLength: 20 },
  { name: 'objectid', byteLength: 12 },
  { name: 'tsid', byteLength: 8 },
  { name: 'xid', byteLength: 12 },
] as const
// uuid-v7/ulid/typeid/objectid/tsid/xid all have monotonic ordering guarantees, so
// they share the timestamp-extraction and monotonic-ordering checks below.
// ksuid is deliberately excluded from both: uniku's ksuid has no monotonic
// guarantee, unlike tsid's counter+node design which specifically exists to
// guarantee monotonic ordering per node.
const generatorsWithTimestamp = ['uuid-v7', 'typeid', 'ulid', 'objectid', 'tsid', 'xid'] as const
const generatorsWithLexicalMonotonicity = ['uuid-v7', 'typeid', 'ulid', 'objectid', 'tsid'] as const

describe('ID generators on Cloudflare Workers', () => {
  // =========================================================================
  // Common tests for all generators using it.each
  // =========================================================================

  describe('generation', () => {
    it.each(generators)('$name generates valid IDs', async ({ name, pattern }) => {
      const response = await SELF.fetch(`http://localhost/${name}/generate`)
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; id: string }
      expect(body.success).toBe(true)
      expect(body.id).toMatch(pattern)
    })
  })

  describe('uniqueness', () => {
    it.each(generators)('$name generates 1000 unique IDs', async ({ name }) => {
      const response = await SELF.fetch(`http://localhost/${name}/generate-batch`)
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; ids: string[]; count: number }
      expect(body.success).toBe(true)
      expect(body.count).toBe(1000)
      expect(new Set(body.ids).size).toBe(1000)
    })
  })

  describe('validation', () => {
    it.each(generators)('$name validates IDs correctly', async ({ name }) => {
      const response = await SELF.fetch(`http://localhost/${name}/validate`)
      expect(response.status).toBe(200)

      const body = (await response.json()) as {
        success: boolean
        isValidGenerated: boolean
        isValidInvalid: boolean
      }
      expect(body.success).toBe(true)
      expect(body.isValidGenerated).toBe(true)
      expect(body.isValidInvalid).toBe(false)
    })
  })

  // =========================================================================
  // Byte conversion tests for generators with canonical binary encodings.
  // =========================================================================

  describe('byte conversion', () => {
    it.each(generatorsWithBytes)('$name round-trips through toBytes/fromBytes', async ({ name, byteLength }) => {
      const response = await SELF.fetch(`http://localhost/${name}/to-bytes`)
      expect(response.status).toBe(200)

      const body = (await response.json()) as {
        success: boolean
        roundTripMatch: boolean
        bytes: number[]
      }
      expect(body.success).toBe(true)
      expect(body.roundTripMatch).toBe(true)
      expect(body.bytes).toHaveLength(byteLength)
    })
  })

  // =========================================================================
  // Timestamp & monotonic tests (generatorsWithTimestamp only)
  // =========================================================================

  describe('timestamp extraction', () => {
    it.each(generatorsWithTimestamp)('%s extracts timestamp within range', async (name) => {
      const response = await SELF.fetch(`http://localhost/${name}/timestamp`)
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; withinRange: boolean }
      expect(body.success).toBe(true)
      expect(body.withinRange).toBe(true)
    })
  })

  describe('monotonic ordering', () => {
    it.each(generatorsWithLexicalMonotonicity)('%s generates monotonically increasing IDs', async (name) => {
      const response = await SELF.fetch(`http://localhost/${name}/monotonic`)
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; isMonotonic: boolean }
      expect(body.success).toBe(true)
      expect(body.isMonotonic).toBe(true)
    })
  })

  // =========================================================================
  // Generator-specific tests
  // =========================================================================

  describe('uuid-v5 determinism', () => {
    it('reproduces the RFC 9562 vector and hashes non-ASCII names as UTF-8', async () => {
      const response = await SELF.fetch('http://localhost/uuid-v5/vectors')
      expect(response.status).toBe(200)

      const body = (await response.json()) as {
        success: boolean
        rfc: string
        nonAscii: string
        nonAsciiFromDeriver: string
        nonAsciiFromBuffer: string
        nonAsciiFromNameBytes: string
      }
      expect(body).toEqual({
        success: true,
        rfc: '2ed6657d-e927-568b-95e1-2665a8aea6a2',
        nonAscii: 'd2cdb36d-613b-5f03-a81c-eaa948daae54',
        nonAsciiFromDeriver: 'd2cdb36d-613b-5f03-a81c-eaa948daae54',
        nonAsciiFromBuffer: 'd2cdb36d-613b-5f03-a81c-eaa948daae54',
        nonAsciiFromNameBytes: 'd2cdb36d-613b-5f03-a81c-eaa948daae54',
      })
    })

    it('rejects other UUID versions', async () => {
      const response = await SELF.fetch('http://localhost/uuid-v5/validate')
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; isValidV4: boolean; isValidEmpty: boolean }
      expect(body.success).toBe(true)
      expect(body.isValidV4).toBe(false)
      expect(body.isValidEmpty).toBe(false)
    })
  })

  it('encodes the RFC 9562 UUID v8 vector as a string and into a buffer', async () => {
    const response = await SELF.fetch('http://localhost/uuid-v8/vector')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      id: '5c146b14-3c52-8afd-938a-375d0df1fbf6',
      fromBuffer: '5c146b14-3c52-8afd-938a-375d0df1fbf6',
    })
  })

  it('reads the version of UUIDs from any generator', async () => {
    const response = await SELF.fetch('http://localhost/uuid/versions')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ v4: 4, v7: 7, nil: 0 })
  })

  it('round-trips the padded Sqids specification vector', async () => {
    const response = await SELF.fetch('http://localhost/sqid/vector')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ id: '86Rf07xd4z', numbers: [1, 2, 3], valid: true })
  })

  describe('cuid2 custom length', () => {
    it('generates IDs with custom length', async () => {
      const response = await SELF.fetch('http://localhost/cuid2/generate-custom-length?length=32')
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; lengthMatch: boolean; actualLength: number }
      expect(body.success).toBe(true)
      expect(body.lengthMatch).toBe(true)
      expect(body.actualLength).toBe(32)
    })
  })

  describe('nanoid custom options', () => {
    it('generates IDs with custom size', async () => {
      const response = await SELF.fetch('http://localhost/nanoid/generate-custom-size?size=10')
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; sizeMatch: boolean; actualSize: number }
      expect(body.success).toBe(true)
      expect(body.sizeMatch).toBe(true)
      expect(body.actualSize).toBe(10)
    })

    it('generates IDs with hex alphabet', async () => {
      const response = await SELF.fetch(
        'http://localhost/nanoid/generate-custom-alphabet?alphabet=0123456789abcdef&size=12',
      )
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; id: string; allCharsValid: boolean }
      expect(body.success).toBe(true)
      expect(body.allCharsValid).toBe(true)
      expect(body.id).toMatch(/^[0-9a-f]+$/)
    })

    it('exports correct URL_ALPHABET', async () => {
      const response = await SELF.fetch('http://localhost/nanoid/url-alphabet')
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; urlAlphabet: string; length: number }
      expect(body.success).toBe(true)
      expect(body.urlAlphabet).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-')
      expect(body.length).toBe(64)
    })
  })

  // =========================================================================
  // TSID-specific regression tests
  //
  // TSID's primary type is `bigint`, unlike every other generator in this
  // suite. Hono's `c.json()` calls `JSON.stringify` internally, which throws
  // `TypeError: Do not know how to serialize a BigInt` on a raw bigint. These
  // tests guard against that failure mode reaching the worker's routes.
  // =========================================================================

  describe('tsid bigint JSON serialization safety', () => {
    it('generate route returns valid JSON with a string id (no raw bigint)', async () => {
      const response = await SELF.fetch('http://localhost/tsid/generate')
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; id: string }
      expect(body.success).toBe(true)
      expect(typeof body.id).toBe('string')
      expect(body.id).toMatch(/^[0-9A-Fa-f][0-9A-HJKMNP-TV-Z]{12}$/i)
    })

    it('generate-batch route returns valid JSON with string ids (no raw bigint)', async () => {
      const response = await SELF.fetch('http://localhost/tsid/generate-batch')
      expect(response.status).toBe(200)

      const body = (await response.json()) as { success: boolean; ids: string[]; count: number }
      expect(body.success).toBe(true)
      expect(body.count).toBe(1000)
      expect(body.ids.every((id) => typeof id === 'string')).toBe(true)
      expect(body.ids.every((id) => /^[0-9A-Fa-f][0-9A-HJKMNP-TV-Z]{12}$/i.test(id))).toBe(true)
    })
  })

  describe('tsid sequential generation', () => {
    it('produces monotonically increasing canonical strings across 100 sequential requests', async () => {
      const ids: string[] = []
      for (let i = 0; i < 100; i += 1) {
        const response = await SELF.fetch('http://localhost/tsid/generate')
        expect(response.status).toBe(200)

        const body = (await response.json()) as { success: boolean; id: string }
        expect(body.success).toBe(true)
        ids.push(body.id)
      }

      const sorted = [...ids].sort()
      expect(ids).toEqual(sorted)
      expect(new Set(ids).size).toBe(ids.length)
    })
  })

  describe('xid counter ordering', () => {
    it('shares a frozen-time timestamp and advances counters consecutively within one request', async () => {
      const response = await SELF.fetch('http://localhost/xid/monotonic')
      expect(response.status).toBe(200)

      const body = (await response.json()) as {
        success: boolean
        timestamps: number[]
        counters: number[]
      }
      expect(body.success).toBe(true)
      expect(new Set(body.timestamps).size).toBe(1)
      expect(body.counters.every((counter, i) => i === 0 || counter === (body.counters[i - 1] + 1) % 0x1000000)).toBe(
        true,
      )
    })
  })
})
