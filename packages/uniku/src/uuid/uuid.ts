import { ParseError } from '../errors'
import { formatUuid, parseUuid } from './common/uuid'

const NIL = '00000000-0000-0000-0000-000000000000'
const MAX = 'ffffffff-ffff-ffff-ffff-ffffffffffff'
const UUID_REGEX =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|0{8}-0{4}-0{4}-0{4}-0{12}|f{8}-f{4}-f{4}-f{4}-f{12})$/i

export type Uuid = {
  /**
   * Return whether a value is a UUID string of any version that RFC 9562 defines.
   *
   * It accepts versions 1 through 8 with the RFC 9562 variant, plus the NIL and MAX UUIDs.
   */
  isValid(id: unknown): id is string
  /** Read the version of a UUID string: 1 through 8, 0 for the NIL UUID, or 15 for the MAX UUID. */
  version(id: string): number
  /** Parse the canonical string of any UUID version into 16 bytes. */
  toBytes(id: string): Uint8Array
  /** Format 16 canonical UUID bytes without changing the version or variant. */
  fromBytes(bytes: Uint8Array): string
  /** The nil UUID (all zeros) */
  NIL: string
  /** The max UUID (all ones) */
  MAX: string
}

function isValid(id: unknown): id is string {
  return typeof id === 'string' && UUID_REGEX.test(id)
}

function version(id: string): number {
  const bytes = parseUuid(id)
  if (!isValid(id)) {
    throw new ParseError('INVALID_FORMAT', 'UUID does not have a version and variant that RFC 9562 defines', {
      strategy: 'uuid',
    })
  }
  return bytes[6] >> 4
}

/**
 * Validate, inspect, and convert UUID strings of any version.
 *
 * Use this at a boundary that accepts UUIDs from other systems. To generate UUIDs, or to require
 * one version, import that version's entry point instead.
 *
 * @example
 * ```ts
 * import { uuid } from 'uniku/uuid'
 *
 * uuid.isValid('6ba7b810-9dad-11d1-80b4-00c04fd430c8') // true
 * uuid.version('6ba7b810-9dad-11d1-80b4-00c04fd430c8') // 1
 * ```
 */
export const uuid: Uuid = {
  isValid,
  version,
  toBytes: parseUuid,
  fromBytes: formatUuid,
  NIL,
  MAX,
}

export { BufferError, InvalidInputError, ParseError, UniqueIdError } from '../errors'
