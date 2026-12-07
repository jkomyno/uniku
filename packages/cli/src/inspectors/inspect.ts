import { ksuid } from 'uniku/ksuid'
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
import type { IdType, InspectResult, SqidConfig } from '@/src/domain/types'
import { typeidUuidVersion, validateAs, validateAutoDetect } from '@/src/validators/validate'

/**
 * Inspect an ID and extract metadata.
 * If type is not provided, auto-detect is used, which never yields `sqid`.
 */
export function inspectId(id: string, type?: IdType, sqidConfig?: SqidConfig): InspectResult | null {
  const resolvedType = type ?? detectType(id)
  if (!resolvedType || !validateAs(id, resolvedType, sqidConfig).valid) return null

  switch (resolvedType) {
    case 'uuid':
      return inspectUuid(id)
    case 'ulid':
      return inspectUlid(id)
    case 'typeid':
      return inspectTypeid(id)
    case 'ksuid':
      return inspectKsuid(id)
    case 'objectid':
      return inspectObjectid(id)
    case 'cuid':
      return inspectCuid(id)
    case 'nanoid':
      return inspectNanoid(id)
    case 'tsid':
      return inspectTsid(id)
    case 'xid':
      return inspectXid(id)
    case 'sqid':
      return inspectSqid(id, sqidConfig)
  }
}

function detectType(id: string): IdType | null {
  const result = validateAutoDetect(id)
  return result.valid ? (result.type ?? null) : null
}

function inspectUuid(id: string): InspectResult {
  if (uuidv7.isValid(id)) {
    const ms = uuidv7.timestamp(id)
    const bytes = uuidv7.toBytes(id)
    // Random component: last 6 bytes (bytes 10-15)
    const random = Buffer.from(bytes.slice(10)).toString('hex')
    return {
      id,
      type: 'uuid',
      version: 7,
      timestamp: new Date(ms).toISOString(),
      timestamp_ms: ms,
      random,
    }
  }

  if (uuidv4.isValid(id)) {
    return {
      id,
      type: 'uuid',
      version: 4,
      note: 'This ID type contains no decodable metadata.',
    }
  }

  if (uuidv5.isValid(id)) {
    return {
      id,
      type: 'uuid',
      version: 5,
      note: 'This ID type contains no decodable metadata.',
    }
  }

  if (uuidv8.isValid(id)) {
    return {
      id,
      type: 'uuid',
      version: 8,
      note: 'This ID type contains no decodable metadata.',
    }
  }

  return {
    id,
    type: 'uuid',
    note: 'Unrecognized UUID version.',
  }
}

function inspectUlid(id: string): InspectResult {
  const ms = ulid.timestamp(id)
  // Random component: last 16 chars of the 26-char ULID
  const random = id.slice(10)
  return {
    id,
    type: 'ulid',
    timestamp: new Date(ms).toISOString(),
    timestamp_ms: ms,
    random,
  }
}

function inspectTypeid(id: string): InspectResult {
  if (!typeid.isValid(id)) {
    return {
      id,
      type: 'typeid',
      note: 'Unrecognized TypeID format.',
    }
  }

  const version = typeidUuidVersion(id)
  if (version !== 7) {
    return {
      id,
      type: 'typeid',
      version,
      prefix: typeid.prefix(id),
      suffix: typeid.suffix(id),
      note: 'This TypeID does not wrap a UUID v7, so it has no timestamp.',
    }
  }

  const ms = typeid.timestamp(id)
  const bytes = typeid.toBytes(id)
  // UUID v7 random component: last 6 bytes (bytes 10-15)
  const random = Buffer.from(bytes.slice(10)).toString('hex')
  return {
    id,
    type: 'typeid',
    version,
    prefix: typeid.prefix(id),
    suffix: typeid.suffix(id),
    timestamp: new Date(ms).toISOString(),
    timestamp_ms: ms,
    random,
  }
}

function inspectKsuid(id: string): InspectResult {
  const ms = ksuid.timestamp(id)
  const bytes = ksuid.toBytes(id)
  // Random payload: last 16 bytes (bytes 4-19)
  const random = Buffer.from(bytes.slice(4)).toString('hex')
  return {
    id,
    type: 'ksuid',
    timestamp: new Date(ms).toISOString(),
    timestamp_ms: ms,
    random,
  }
}

function inspectObjectid(id: string): InspectResult {
  const ms = objectid.timestamp(id)
  const bytes = objectid.toBytes(id)
  // Random + counter tail: last 8 bytes (bytes 4-11)
  const random = Buffer.from(bytes.slice(4)).toString('hex')
  return {
    id,
    type: 'objectid',
    timestamp: new Date(ms).toISOString(),
    timestamp_ms: ms,
    random,
  }
}

function inspectXid(id: string): InspectResult {
  const ms = xid.timestamp(id)
  const bytes = xid.toBytes(id)
  return {
    id,
    type: 'xid',
    timestamp: new Date(ms).toISOString(),
    timestamp_ms: ms,
    random: Buffer.from(bytes.slice(4)).toString('hex'),
  }
}

function inspectCuid(id: string): InspectResult {
  return {
    id,
    type: 'cuid',
    note: 'This ID type contains no decodable metadata.',
  }
}

function inspectNanoid(id: string): InspectResult {
  return {
    id,
    type: 'nanoid',
    note: 'This ID type contains no decodable metadata.',
  }
}

function inspectTsid(id: string): InspectResult {
  let value: bigint
  try {
    value = tsid.fromString(id)
  } catch {
    return {
      id,
      type: 'tsid',
      note: 'Unrecognized TSID format.',
    }
  }

  const ms = tsid.timestamp(value)
  // Combined node + counter tail: low 22 bits of the packed bigint. The
  // node/counter split isn't self-describing without knowing the nodeBits
  // used at generation time (see KTD6), so the combined tail is exposed
  // as-is rather than decomposed - matching objectid's inspector for its
  // own `random` field.
  const random = (value & 0x3fffffn).toString(16)
  return {
    id,
    type: 'tsid',
    timestamp: new Date(ms).toISOString(),
    timestamp_ms: ms,
    random,
  }
}

function inspectSqid(id: string, config?: SqidConfig): InspectResult {
  const encoder = sqid.create({ alphabet: config?.alphabet, minLength: config?.minLength })
  return {
    id,
    type: 'sqid',
    numbers: encoder.decode(id),
    note: 'Sqids decode to the numbers shown and carry no other embedded metadata.',
  }
}
