/**
 * E2E test worker for uniku ID generators on Cloudflare Workers.
 * Each endpoint executes ID generation/conversion inside the Workers runtime
 * and returns results as JSON for test assertions.
 */
import { Hono } from 'hono'
import { cuidv2 } from 'uniku/cuid/v2'
import { ksuid } from 'uniku/ksuid'
import { nanoid, URL_ALPHABET } from 'uniku/nanoid'
import { objectid } from 'uniku/objectid'
import { sqid } from 'uniku/sqid'
import { tsid } from 'uniku/tsid'
import { typeid } from 'uniku/typeid'
import { ulid } from 'uniku/ulid'
import { uuid } from 'uniku/uuid'
import { uuidv4 } from 'uniku/uuid/v4'
import { uuidv5 } from 'uniku/uuid/v5'
import { uuidv7 } from 'uniku/uuid/v7'
import { uuidv8 } from 'uniku/uuid/v8'
import { xid } from 'uniku/xid'

const app = new Hono()

/**
 * Root route - lists all available test endpoints
 */
app.get('/', (c) => {
  return c.json({
    message: 'uniku E2E Test Worker',
    generators: [
      'uuid-v4',
      'uuid-v5',
      'uuid-v7',
      'typeid',
      'ulid',
      'ksuid',
      'objectid',
      'xid',
      'tsid',
      'cuid2',
      'nanoid',
      'sqid',
    ],
  })
})

// ============================================================================
// UUID v4 Endpoints
// ============================================================================

app.get('/uuid-v4/generate', (c) => {
  try {
    const id = uuidv4()
    return c.json({ success: true, id })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v4/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => uuidv4())
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v4/to-bytes', (c) => {
  try {
    const id = uuidv4()
    const bytes = uuidv4.toBytes(id)
    const restored = uuidv4.fromBytes(bytes)
    return c.json({
      success: true,
      original: id,
      bytes: Array.from(bytes),
      restored,
      roundTripMatch: id.toLowerCase() === restored,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v4/validate', (c) => {
  try {
    const validId = uuidv4()
    return c.json({
      success: true,
      validId,
      isValidGenerated: uuidv4.isValid(validId),
      isValidKnownGood: uuidv4.isValid('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
      isValidInvalid: uuidv4.isValid('not-a-uuid'),
      isValidEmpty: uuidv4.isValid(''),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

// ============================================================================
// UUID v5 Endpoints
// ============================================================================

app.get('/uuid-v5/generate', (c) => {
  try {
    const id = uuidv5('www.example.com', uuidv5.DNS)
    return c.json({ success: true, id })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v5/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const derive = uuidv5.namespace(uuidv5.URL)
    const ids = Array.from({ length: count }, (_, i) => derive(`https://example.com/${i}`))
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v5/to-bytes', (c) => {
  try {
    const id = uuidv5('www.example.com', uuidv5.DNS)
    const bytes = uuidv5.toBytes(id)
    const restored = uuidv5.fromBytes(bytes)
    return c.json({
      success: true,
      original: id,
      bytes: Array.from(bytes),
      restored,
      roundTripMatch: id.toLowerCase() === restored,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v5/validate', (c) => {
  try {
    const validId = uuidv5('www.example.com', uuidv5.DNS)
    return c.json({
      success: true,
      validId,
      isValidGenerated: uuidv5.isValid(validId),
      isValidV4: uuidv5.isValid('f47ac10b-58cc-4372-a567-0e02b2c3d479'),
      isValidInvalid: uuidv5.isValid('not-a-uuid'),
      isValidEmpty: uuidv5.isValid(''),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v5/vectors', (c) => {
  try {
    const name = '日本語🦄'
    const buf = new Uint8Array(20)
    uuidv5(name, uuidv5.URL, buf, 4)
    return c.json({
      success: true,
      rfc: uuidv5('www.example.com', uuidv5.DNS),
      nonAscii: uuidv5(name, uuidv5.URL),
      nonAsciiFromDeriver: uuidv5.namespace(uuidv5.URL)(name),
      nonAsciiFromBuffer: uuidv5.fromBytes(buf.subarray(4)),
      nonAsciiFromNameBytes: uuidv5(new TextEncoder().encode(name), uuidv5.toBytes(uuidv5.URL)),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

// ============================================================================
// UUID v7 Endpoints
// ============================================================================

app.get('/uuid-v7/generate', (c) => {
  try {
    const id = uuidv7()
    return c.json({ success: true, id })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v7/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => uuidv7())
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v7/to-bytes', (c) => {
  try {
    const id = uuidv7()
    const bytes = uuidv7.toBytes(id)
    const restored = uuidv7.fromBytes(bytes)
    return c.json({
      success: true,
      original: id,
      bytes: Array.from(bytes),
      restored,
      roundTripMatch: id.toLowerCase() === restored,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v7/timestamp', (c) => {
  try {
    const before = Date.now()
    const id = uuidv7()
    const after = Date.now()
    const timestamp = uuidv7.timestamp(id)
    return c.json({
      success: true,
      id,
      timestamp,
      before,
      after,
      withinRange: timestamp >= before && timestamp <= after,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v7/validate', (c) => {
  try {
    const validId = uuidv7()
    return c.json({
      success: true,
      validId,
      isValidGenerated: uuidv7.isValid(validId),
      isValidInvalid: uuidv7.isValid('not-a-uuid'),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v7/monotonic', (c) => {
  try {
    const ids = Array.from({ length: 100 }, () => uuidv7())
    const sorted = [...ids].sort()
    const isMonotonic = ids.every((id, i) => id === sorted[i])
    return c.json({
      success: true,
      count: ids.length,
      isMonotonic,
      first: ids[0],
      last: ids[ids.length - 1],
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/uuid-v8/vector', (c) => {
  const payload = uuidv8.toBytes('5c146b14-3c52-4afd-938a-375d0df1fbf6')
  const buf = new Uint8Array(20)
  uuidv8(payload, buf, 4)
  return c.json({ id: uuidv8(payload), fromBuffer: uuidv8.fromBytes(buf.subarray(4)) })
})

app.get('/uuid/versions', (c) => {
  return c.json({ v4: uuid.version(uuidv4()), v7: uuid.version(uuidv7()), nil: uuid.version(uuid.NIL) })
})

app.get('/sqid/vector', (c) => {
  const codec = sqid.create({ minLength: 10 })
  const id = codec([1, 2, 3])
  return c.json({ id, numbers: codec.decode(id), valid: codec.isValid(id) })
})

// ============================================================================
// TypeID Endpoints
// ============================================================================

app.get('/typeid/generate', (c) => {
  try {
    const id = typeid('user')
    return c.json({ success: true, id })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/typeid/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => typeid('user'))
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/typeid/to-bytes', (c) => {
  try {
    const id = typeid('user')
    const bytes = typeid.toBytes(id)
    const restored = typeid.fromBytes('user', bytes)
    return c.json({
      success: true,
      original: id,
      bytes: Array.from(bytes),
      restored,
      roundTripMatch: id === restored,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/typeid/timestamp', (c) => {
  try {
    const before = Date.now()
    const id = typeid('user')
    const after = Date.now()
    const timestamp = typeid.timestamp(id)
    return c.json({
      success: true,
      id,
      timestamp,
      before,
      after,
      withinRange: timestamp >= before && timestamp <= after,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/typeid/validate', (c) => {
  try {
    const validId = typeid('user')
    return c.json({
      success: true,
      validId,
      isValidGenerated: typeid.isValid(validId),
      isValidInvalid: typeid.isValid('not-a-typeid'),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/typeid/monotonic', (c) => {
  try {
    const ids = Array.from({ length: 100 }, () => typeid('user'))
    const sorted = [...ids].sort()
    const isMonotonic = ids.every((id, i) => id === sorted[i])
    return c.json({
      success: true,
      count: ids.length,
      isMonotonic,
      first: ids[0],
      last: ids[ids.length - 1],
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

// ============================================================================
// ULID Endpoints
// ============================================================================

app.get('/ulid/generate', (c) => {
  try {
    const id = ulid()
    return c.json({ success: true, id })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ulid/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => ulid())
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ulid/to-bytes', (c) => {
  try {
    const id = ulid()
    const bytes = ulid.toBytes(id)
    const restored = ulid.fromBytes(bytes)
    return c.json({
      success: true,
      original: id,
      bytes: Array.from(bytes),
      restored,
      roundTripMatch: id === restored,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ulid/timestamp', (c) => {
  try {
    const before = Date.now()
    const id = ulid()
    const after = Date.now()
    const timestamp = ulid.timestamp(id)
    return c.json({
      success: true,
      id,
      timestamp,
      before,
      after,
      withinRange: timestamp >= before && timestamp <= after,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ulid/validate', (c) => {
  try {
    const validId = ulid()
    return c.json({
      success: true,
      validId,
      isValidGenerated: ulid.isValid(validId),
      isValidInvalid: ulid.isValid('not-a-ulid'),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ulid/monotonic', (c) => {
  try {
    const ids = Array.from({ length: 100 }, () => ulid())
    const sorted = [...ids].sort()
    const isMonotonic = ids.every((id, i) => id === sorted[i])
    return c.json({
      success: true,
      count: ids.length,
      isMonotonic,
      first: ids[0],
      last: ids[ids.length - 1],
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

// ============================================================================
// KSUID Endpoints
// ============================================================================

app.get('/ksuid/generate', (c) => {
  try {
    const id = ksuid()
    return c.json({ success: true, id })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ksuid/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => ksuid())
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ksuid/to-bytes', (c) => {
  try {
    const id = ksuid()
    const bytes = ksuid.toBytes(id)
    const restored = ksuid.fromBytes(bytes)
    return c.json({
      success: true,
      original: id,
      bytes: Array.from(bytes),
      restored,
      roundTripMatch: id === restored,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ksuid/timestamp', (c) => {
  try {
    const before = Date.now()
    const id = ksuid()
    const after = Date.now()
    const timestamp = ksuid.timestamp(id)
    // KSUID has second precision, so timestamp should be within 1 second of generation time
    const beforeSec = Math.floor(before / 1000) * 1000
    const afterSec = Math.ceil(after / 1000) * 1000
    return c.json({
      success: true,
      id,
      timestamp,
      before,
      after,
      withinRange: timestamp >= beforeSec && timestamp <= afterSec,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ksuid/validate', (c) => {
  try {
    const validId = ksuid()
    return c.json({
      success: true,
      validId,
      isValidGenerated: ksuid.isValid(validId),
      isValidKnownGood: ksuid.isValid('0ujsswThIGTUYm2K8FjOOfXtY1K'),
      isValidInvalid: ksuid.isValid('not-a-ksuid'),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/ksuid/monotonic', (c) => {
  try {
    const ids = Array.from({ length: 100 }, () => ksuid())
    const sorted = [...ids].sort()
    const isMonotonic = ids.every((id, i) => id === sorted[i])
    return c.json({
      success: true,
      count: ids.length,
      isMonotonic,
      first: ids[0],
      last: ids[ids.length - 1],
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

// ============================================================================
// ObjectID Endpoints
// ============================================================================

app.get('/objectid/generate', (c) => {
  try {
    const id = objectid()
    return c.json({ success: true, id })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/objectid/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => objectid())
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/objectid/to-bytes', (c) => {
  try {
    const id = objectid()
    const bytes = objectid.toBytes(id)
    const restored = objectid.fromBytes(bytes)
    return c.json({
      success: true,
      original: id,
      bytes: Array.from(bytes),
      restored,
      roundTripMatch: id === restored,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/objectid/timestamp', (c) => {
  try {
    const before = Date.now()
    const id = objectid()
    const after = Date.now()
    const timestamp = objectid.timestamp(id)
    // ObjectID has second precision, so timestamp should be within 1 second of generation time
    const beforeSec = Math.floor(before / 1000) * 1000
    const afterSec = Math.ceil(after / 1000) * 1000
    return c.json({
      success: true,
      id,
      timestamp,
      before,
      after,
      withinRange: timestamp >= beforeSec && timestamp <= afterSec,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/objectid/validate', (c) => {
  try {
    const validId = objectid()
    return c.json({
      success: true,
      validId,
      isValidGenerated: objectid.isValid(validId),
      isValidKnownGood: objectid.isValid('507f1f77bcf86cd799439011'),
      isValidInvalid: objectid.isValid('not-an-objectid'),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/objectid/monotonic', (c) => {
  try {
    const ids = Array.from({ length: 100 }, () => objectid())
    const sorted = [...ids].sort()
    const isMonotonic = ids.every((id, i) => id === sorted[i])
    return c.json({
      success: true,
      count: ids.length,
      isMonotonic,
      first: ids[0],
      last: ids[ids.length - 1],
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

// ============================================================================
// XID Endpoints
// ============================================================================

app.get('/xid/generate', (c) => {
  try {
    return c.json({ success: true, id: xid() })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/xid/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => xid())
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/xid/to-bytes', (c) => {
  try {
    const id = xid()
    const bytes = xid.toBytes(id)
    const restored = xid.fromBytes(bytes)
    return c.json({
      success: true,
      original: id,
      bytes: Array.from(bytes),
      restored,
      roundTripMatch: id === restored,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/xid/timestamp', (c) => {
  try {
    const before = Date.now()
    const id = xid()
    const after = Date.now()
    const timestamp = xid.timestamp(id)
    const beforeSec = Math.floor(before / 1000) * 1000
    const afterSec = Math.ceil(after / 1000) * 1000
    return c.json({
      success: true,
      id,
      timestamp,
      before,
      after,
      withinRange: timestamp >= beforeSec && timestamp <= afterSec,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/xid/validate', (c) => {
  try {
    const validId = xid()
    return c.json({
      success: true,
      validId,
      isValidGenerated: xid.isValid(validId),
      isValidKnownGood: xid.isValid('9m4e2mr0ui3e8a215n4g'),
      isValidInvalid: xid.isValid('c6e52g2mrqcjl44hf179'),
      isValidUppercase: xid.isValid('9M4E2MR0UI3E8A215N4G'),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/xid/monotonic', (c) => {
  try {
    // Generate synchronously: Workers freeze Date.now() for the duration of a request.
    const ids = Array.from({ length: 100 }, () => xid())
    const bytes = ids.map((id) => xid.toBytes(id))
    const counters = bytes.map((idBytes) => (idBytes[9] << 16) | (idBytes[10] << 8) | idBytes[11])
    const timestamps = bytes.map(
      (idBytes) => (((idBytes[0] << 24) | (idBytes[1] << 16) | (idBytes[2] << 8) | idBytes[3]) >>> 0) * 1000,
    )
    return c.json({ success: true, ids, timestamps, counters })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

// ============================================================================
// TSID Endpoints
// ============================================================================
//
// TSID's primary type is `bigint` (unlike every other generator in this
// suite), and Hono's `c.json()` calls `JSON.stringify` internally, which
// throws `TypeError: Do not know how to serialize a BigInt` on a raw bigint.
// Every route below MUST convert any bigint to its canonical string form via
// `tsid.toString(id)` before it reaches `c.json()`.

app.get('/tsid/generate', (c) => {
  try {
    const id = tsid()
    return c.json({ success: true, id: tsid.toString(id) })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/tsid/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => tsid.toString(tsid()))
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/tsid/to-bytes', (c) => {
  try {
    const id = tsid()
    const bytes = tsid.toBytes(id)
    const restored = tsid.fromBytes(bytes)
    return c.json({
      success: true,
      original: tsid.toString(id),
      bytes: Array.from(bytes),
      restored: tsid.toString(restored),
      roundTripMatch: id === restored,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/tsid/timestamp', (c) => {
  try {
    const before = Date.now()
    const id = tsid()
    const after = Date.now()
    const timestamp = tsid.timestamp(id)
    // TSID has full millisecond resolution (no rounding), unlike ksuid/objectid.
    return c.json({
      success: true,
      id: tsid.toString(id),
      timestamp,
      before,
      after,
      withinRange: timestamp >= before && timestamp <= after,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/tsid/validate', (c) => {
  try {
    const validId = tsid()
    return c.json({
      success: true,
      validId: tsid.toString(validId),
      isValidGenerated: tsid.isValid(validId),
      isValidInvalid: tsid.isValid('not-a-tsid'),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/tsid/monotonic', (c) => {
  try {
    const ids = Array.from({ length: 100 }, () => tsid.toString(tsid()))
    const sorted = [...ids].sort()
    const isMonotonic = ids.every((id, i) => id === sorted[i])
    return c.json({
      success: true,
      count: ids.length,
      isMonotonic,
      first: ids[0],
      last: ids[ids.length - 1],
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

// ============================================================================
// CUID2 Endpoints
// ============================================================================

app.get('/cuid2/generate', (c) => {
  try {
    const id = cuidv2()
    return c.json({ success: true, id, length: id.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/cuid2/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => cuidv2())
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/cuid2/generate-custom-length', (c) => {
  try {
    const length = Number(c.req.query('length') || '24')
    const id = cuidv2({ length })
    return c.json({
      success: true,
      id,
      requestedLength: length,
      actualLength: id.length,
      lengthMatch: id.length === length,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/cuid2/validate', (c) => {
  try {
    const validId = cuidv2()
    return c.json({
      success: true,
      validId,
      isValidGenerated: cuidv2.isValid(validId),
      isValidInvalid: cuidv2.isValid('123invalid'),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

// ============================================================================
// Nanoid Endpoints
// ============================================================================

app.get('/nanoid/generate', (c) => {
  try {
    const id = nanoid()
    return c.json({ success: true, id, length: id.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/nanoid/generate-batch', (c) => {
  try {
    const count = Number(c.req.query('count') || '1000')
    const ids = Array.from({ length: count }, () => nanoid())
    return c.json({ success: true, ids, count: ids.length })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/nanoid/generate-custom-size', (c) => {
  try {
    const size = Number(c.req.query('size') || '21')
    const id = nanoid(size)
    return c.json({
      success: true,
      id,
      requestedSize: size,
      actualSize: id.length,
      sizeMatch: id.length === size,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/nanoid/generate-custom-alphabet', (c) => {
  try {
    const alphabet = c.req.query('alphabet') || '0123456789abcdef'
    const size = Number(c.req.query('size') || '12')
    const id = nanoid({ alphabet, length: size })
    const allCharsValid = [...id].every((char) => alphabet.includes(char))
    return c.json({
      success: true,
      id,
      alphabet,
      size,
      allCharsValid,
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/nanoid/validate', (c) => {
  try {
    const validId = nanoid()
    return c.json({
      success: true,
      validId,
      isValidGenerated: nanoid.isValid(validId),
      isValidInvalid: nanoid.isValid('invalid!@#'),
      isValidEmpty: nanoid.isValid(''),
    })
  } catch (error) {
    return c.json({ success: false, error: String(error) }, 500)
  }
})

app.get('/nanoid/url-alphabet', (c) => {
  return c.json({
    success: true,
    urlAlphabet: URL_ALPHABET,
    length: URL_ALPHABET.length,
  })
})

export default app
