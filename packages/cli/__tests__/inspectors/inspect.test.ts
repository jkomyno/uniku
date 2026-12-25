import { describe, expect, it } from '@effect/vitest'
import { assertTrue } from '@effect/vitest/utils'
import { cuidv2 } from 'uniku/cuid/v2'
import { ksuid } from 'uniku/ksuid'
import { nanoid } from 'uniku/nanoid'
import { objectid } from 'uniku/objectid'
import { sqid } from 'uniku/sqid'
import { tsid } from 'uniku/tsid'
import { typeid } from 'uniku/typeid'
import { ulid } from 'uniku/ulid'
import { uuidv4 } from 'uniku/uuid/v4'
import { uuidv5 } from 'uniku/uuid/v5'
import { uuidv7 } from 'uniku/uuid/v7'
import { uuidv8 } from 'uniku/uuid/v8'
import { xid } from 'uniku/xid'
import { ID_GENERATORS } from '@/src/domain/types'
import { inspectId } from '@/src/inspectors/inspect'

describe('inspectId', () => {
  it('inspects UUID v7 with timestamp and random', () => {
    const id = uuidv7()
    const result = inspectId(id, 'uuid')
    assertTrue(result !== null)
    expect(result.type).toBe('uuid')
    expect(result.version).toBe(7)
    expect(result.timestamp).toBeDefined()
    expect(result.timestamp_ms).toBeTypeOf('number')
    expect(result.random).toBeDefined()
  })

  it('inspects UUID v4 with no-metadata note', () => {
    const id = uuidv4()
    const result = inspectId(id, 'uuid')
    assertTrue(result !== null)
    expect(result.type).toBe('uuid')
    expect(result.version).toBe(4)
    expect(result.note).toContain('no decodable metadata')
  })

  it('inspects UUID v5 with no-metadata note', () => {
    const result = inspectId('2ed6657d-e927-568b-95e1-2665a8aea6a2')
    assertTrue(result !== null)
    expect(result.type).toBe('uuid')
    expect(result.version).toBe(5)
    expect(result.note).toContain('no decodable metadata')
  })

  it('inspects UUID v8 with no-metadata note', () => {
    const id = uuidv8(new Uint8Array(16))
    const result = inspectId(id)
    assertTrue(result !== null)
    expect(result.type).toBe('uuid')
    expect(result.version).toBe(8)
    expect(result.note).toContain('no decodable metadata')
  })

  it('inspects ULID with timestamp', () => {
    const id = ulid()
    const result = inspectId(id, 'ulid')
    assertTrue(result !== null)
    expect(result.type).toBe('ulid')
    expect(result.timestamp).toBeDefined()
    expect(result.timestamp_ms).toBeTypeOf('number')
    expect(result.random).toBeDefined()
  })

  it('inspects TypeID with prefix, suffix, timestamp, and random payload', () => {
    const id = typeid('user')
    const result = inspectId(id, 'typeid')
    assertTrue(result !== null)
    expect(result.type).toBe('typeid')
    expect(result.version).toBe(7)
    expect(result.prefix).toBe('user')
    expect(result.suffix).toHaveLength(26)
    expect(result.timestamp).toBeDefined()
    expect(result.timestamp_ms).toBeTypeOf('number')
    expect(result.random).toBeDefined()
  })

  it('inspects a TypeID that wraps a UUID v5 without a timestamp', () => {
    const id = typeid.fromUuid('sess', uuidv5('tool-a:3f2c', uuidv5.URL))
    expect(inspectId(id)).toEqual({
      id,
      type: 'typeid',
      version: 5,
      prefix: 'sess',
      suffix: typeid.suffix(id),
      note: 'This TypeID does not wrap a UUID v7, so it has no timestamp.',
    })
  })

  it('inspects KSUID with timestamp and random payload', () => {
    const id = ksuid()
    const result = inspectId(id, 'ksuid')
    assertTrue(result !== null)
    expect(result.type).toBe('ksuid')
    expect(result.timestamp).toBeDefined()
    expect(result.timestamp_ms).toBeTypeOf('number')
    expect(result.random).toBeDefined()
  })

  it('inspects ObjectID with timestamp and random tail', () => {
    const id = objectid()
    const result = inspectId(id, 'objectid')
    assertTrue(result !== null)
    expect(result.type).toBe('objectid')
    expect(result.timestamp).toBeDefined()
    expect(result.timestamp_ms).toBeTypeOf('number')
    // random+counter tail: 8 bytes = 16 hex chars
    expect(result.random).toHaveLength(16)
  })

  it('inspects XID with second-precision timestamp and its tail bytes', () => {
    const id = xid({ msecs: 1_720_000_000_000, machineId: new Uint8Array(3), processId: 0, counter: 0 })
    const result = inspectId(id, 'xid')
    assertTrue(result !== null)
    expect(result).toMatchObject({ type: 'xid', timestamp_ms: 1_720_000_000_000, random: '0000000000000000' })
  })

  it('inspects TSID with timestamp within a sane range and a random tail', () => {
    const id = tsid.toString(tsid())
    const result = inspectId(id, 'tsid')
    assertTrue(result !== null)
    expect(result.type).toBe('tsid')
    expect(result.timestamp).toBeDefined()
    expect(result.timestamp_ms).toBeTypeOf('number')
    // Sane range: after the TSID custom epoch (2020-01-01) and not absurdly in the future.
    expect(result.timestamp_ms!).toBeGreaterThan(1_577_836_800_000)
    expect(result.timestamp_ms!).toBeLessThan(Date.now() + 60_000)
    // Combined node+counter tail: 22 bits, up to 6 hex chars.
    expect(result.random).toBeDefined()
    expect(result.random!).toMatch(/^[0-9a-f]{1,6}$/)
  })

  it('inspects CUID with no-metadata note', () => {
    const id = cuidv2()
    const result = inspectId(id, 'cuid')
    assertTrue(result !== null)
    expect(result.type).toBe('cuid')
    expect(result.note).toContain('no decodable metadata')
  })

  it('inspects Nanoid with no-metadata note', () => {
    const id = nanoid()
    const result = inspectId(id, 'nanoid')
    assertTrue(result !== null)
    expect(result.type).toBe('nanoid')
    expect(result.note).toContain('no decodable metadata')
  })

  it('auto-detects UUID v7 when type is not provided', () => {
    const id = uuidv7()
    const result = inspectId(id)
    assertTrue(result !== null)
    expect(result.type).toBe('uuid')
    expect(result.version).toBe(7)
  })

  it('auto-detects TypeID when type is not provided', () => {
    const id = typeid('user')
    const result = inspectId(id)
    assertTrue(result !== null)
    expect(result.type).toBe('typeid')
    expect(result.version).toBe(7)
  })

  it('auto-detects ObjectID when type is not provided', () => {
    const id = objectid()
    const result = inspectId(id)
    assertTrue(result !== null)
    expect(result.type).toBe('objectid')
  })

  it('auto-detects TSID when type is not provided', () => {
    const id = tsid.toString(tsid())
    const result = inspectId(id)
    assertTrue(result !== null)
    expect(result.type).toBe('tsid')
  })

  it('decodes a Sqid back to its numbers', () => {
    const id = sqid([1, 2, 3])
    const result = inspectId(id, 'sqid')
    assertTrue(result !== null)
    expect(result.type).toBe('sqid')
    expect(result.numbers).toEqual([1, 2, 3])
    expect(result.note).toContain('numbers')
  })

  it('decodes a Sqid built from a custom alphabet only when given it', () => {
    const alphabet = 'abcdef'
    const id = sqid.create({ alphabet })([4, 5])
    expect(inspectId(id, 'sqid', { alphabet })?.numbers).toEqual([4, 5])
    expect(inspectId(id, 'sqid')).toBeNull()
  })

  it.each(ID_GENERATORS)('rejects malformed input when %s is explicitly selected', (type) => {
    expect(inspectId('!!!', type)).toBeNull()
  })

  it('returns null for unrecognizable ID', () => {
    const result = inspectId('!!!not-an-id!!!')
    expect(result).toBeNull()
  })
})
