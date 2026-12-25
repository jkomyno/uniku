import { cuidv2 } from 'uniku/cuid/v2'
import { ksuid } from 'uniku/ksuid'
import { nanoid } from 'uniku/nanoid'
import { objectid } from 'uniku/objectid'
import { tsid } from 'uniku/tsid'
import { typeid } from 'uniku/typeid'
import { ulid } from 'uniku/ulid'
import { uuidv4 } from 'uniku/uuid/v4'
import { uuidv7 } from 'uniku/uuid/v7'
import { xid } from 'uniku/xid'
import type { FormatKey, GenerationOptions } from './id-formats'

/**
 * The only place the docs call uniku. Everything the picker claims about a
 * format lives in `id-formats.ts`; this module drives the generators and reads
 * values back out of what they produced.
 */

function generateOne(key: FormatKey, options: GenerationOptions): string {
  switch (key) {
    case 'uuidv4':
      return uuidv4()
    case 'uuidv7':
      return uuidv7()
    case 'ulid':
      return ulid()
    case 'typeid':
      return typeid(options.typeidPrefix)
    case 'cuid2':
      return cuidv2({ length: options.cuid2Length })
    case 'nanoid':
      return nanoid({ length: options.nanoidSize, alphabet: options.nanoidAlphabet })
    case 'ksuid':
      return ksuid()
    case 'objectid':
      return objectid()
    case 'tsid':
      return String(tsid())
    case 'xid':
      return xid()
  }
}

export function generateSamples(key: FormatKey, options: GenerationOptions, count: number): string[] {
  return Array.from({ length: count }, () => generateOne(key, options))
}

/** Read the clock an identifier carries, or null when it has none. */
export function sampleTimestamp(key: FormatKey, id: string): number | null {
  try {
    switch (key) {
      case 'uuidv7':
        return uuidv7.timestamp(id)
      case 'ulid':
        return ulid.timestamp(id)
      case 'typeid':
        return typeid.timestamp(id)
      case 'ksuid':
        return ksuid.timestamp(id)
      case 'objectid':
        return objectid.timestamp(id)
      case 'tsid':
        return tsid.timestamp(BigInt(id))
      case 'xid':
        return xid.timestamp(id)
      default:
        return null
    }
  } catch {
    return null
  }
}

/** Read the canonical bytes of an identifier, or null when uniku cannot decode it. */
export function sampleBytes(key: FormatKey, id: string): string | null {
  try {
    switch (key) {
      case 'uuidv4':
        return toHex(uuidv4.toBytes(id))
      case 'uuidv7':
        return toHex(uuidv7.toBytes(id))
      case 'ulid':
        return toHex(ulid.toBytes(id))
      case 'typeid':
        return toHex(typeid.toBytes(id))
      case 'ksuid':
        return toHex(ksuid.toBytes(id))
      case 'objectid':
        return toHex(objectid.toBytes(id))
      case 'tsid':
        return toHex(tsid.toBytes(BigInt(id)))
      case 'xid':
        return toHex(xid.toBytes(id))
      default:
        return null
    }
  } catch {
    return null
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(' ')
}
