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
import type { IdType, SqidConfig, ValidationResult } from '@/src/domain/types'

/**
 * Validate a single ID against a specific type.
 *
 * `sqidConfig` only applies to the `sqid` type. A bad alphabet or minimum
 * length makes `sqid.create` throw a `UniqueIdError`, which the command
 * handlers map into a `CliError`.
 */
export function validateAs(id: string, type: IdType, sqidConfig?: SqidConfig): ValidationResult {
  switch (type) {
    case 'uuid':
      return validateUuid(id)
    case 'ulid':
      return validateUlid(id)
    case 'typeid':
      return validateTypeid(id)
    case 'ksuid':
      return validateKsuid(id)
    case 'objectid':
      return validateObjectid(id)
    case 'cuid':
      return validateCuid(id)
    case 'nanoid':
      return validateNanoid(id)
    case 'tsid':
      return validateTsid(id)
    case 'xid':
      return validateXid(id)
    case 'sqid':
      return validateSqid(id, sqidConfig)
  }
}

/**
 * Auto-detect ID type and validate.
 * Detection order: UUID > TypeID > ULID > KSUID > ObjectID > TSID > XID > CUID > Nanoid.
 *
 * ObjectID must be checked before CUID: CUID2's default validation regex
 * (`/^[a-z][0-9a-z]+$/`, default length 24) accepts any 24-character string
 * over 0-9a-z that starts with a letter. ObjectID's alphabet (0-9a-f) is a
 * strict subset of that at the same default length, so any ObjectID whose
 * first hex digit is a-f (~37.5% of generated IDs) would also satisfy
 * cuidv2.isValid() if checked first.
 *
 * TSID must also be checked before CUID2 (and before Nanoid's catch-all),
 * for the same reason: CUID2's `isValid` only checks length in [2, 32] with
 * no other length or alphabet constraint, so a 13-char TSID string whose
 * leading digit happens to be a lowercase hex letter (a-f) would otherwise
 * also match `/^[a-z][0-9a-z]+$/`. Restricting TSID's leading character to
 * 0-9A-F does *not* by itself rule out this collision (CUID2's regex has no
 * length ceiling) - only checking TSID first actually prevents it. Nanoid's
 * fallback check (last, catch-all, no length constraint) must also come
 * after TSID's check for the same reason.
 *
 * XID must be checked before CUID2 and Nanoid: its lowercase base32hex
 * alphabet and 20-character length satisfy both broader validators, but its
 * canonical final character (0 or g) identifies the stricter XID format.
 */
export function validateAutoDetect(id: string): ValidationResult {
  // 1. UUID (36 chars, 8-4-4-4-12 format with hyphens)
  if (uuidv7.isValid(id)) {
    return { id, valid: true, type: 'uuid', version: 7 }
  }
  if (uuidv4.isValid(id)) {
    return { id, valid: true, type: 'uuid', version: 4 }
  }
  if (uuidv5.isValid(id)) {
    return { id, valid: true, type: 'uuid', version: 5 }
  }
  if (uuidv8.isValid(id)) {
    return { id, valid: true, type: 'uuid', version: 8 }
  }

  // 2. TypeID (optional prefix + base32 UUID suffix). A prefixless TypeID that
  // does not wrap a UUID v7 falls through, so it does not claim ULID-shaped input.
  if (typeid.isValid(id)) {
    const version = typeidUuidVersion(id)
    if (version === 7 || typeid.prefix(id) !== '') {
      return { id, valid: true, type: 'typeid', version }
    }
  }

  // 3. ULID (26 chars, Crockford Base32)
  if (ulid.isValid(id)) {
    return { id, valid: true, type: 'ulid' }
  }

  // 4. KSUID (27 chars, Base62)
  if (ksuid.isValid(id)) {
    return { id, valid: true, type: 'ksuid' }
  }

  // 5. ObjectID (24 chars, hex) - must precede CUID2, see doc comment above
  if (objectid.isValid(id)) {
    return { id, valid: true, type: 'objectid' }
  }

  // 6. TSID (13 chars, Crockford Base32) - must precede CUID2/Nanoid, see doc comment above
  if (validateTsid(id).valid) {
    return { id, valid: true, type: 'tsid' }
  }

  // 7. XID (20 chars, lowercase Base32hex) - must precede CUID2/Nanoid
  if (xid.isValid(id)) {
    return { id, valid: true, type: 'xid' }
  }

  // 8. CUID (starts with letter, Base36)
  if (cuidv2.isValid(id)) {
    return { id, valid: true, type: 'cuid' }
  }

  // 9. Nanoid (fallback: URL-safe A-Za-z0-9_- and length 1-256)
  if (nanoid.isValid(id)) {
    return { id, valid: true, type: 'nanoid' }
  }

  // Sqids are deliberately absent above. A Sqid is an ordinary run of a
  // caller-chosen alphabet, so any guess would collide with Nanoid and would
  // be wrong whenever the alphabet or minimum length differ. `--type sqid`
  // is the only way in.

  return { id, valid: false, error: 'malformed identifier' }
}

function validateUuid(id: string): ValidationResult {
  if (uuidv7.isValid(id)) {
    return { id, valid: true, type: 'uuid', version: 7 }
  }
  if (uuidv4.isValid(id)) {
    return { id, valid: true, type: 'uuid', version: 4 }
  }
  if (uuidv5.isValid(id)) {
    return { id, valid: true, type: 'uuid', version: 5 }
  }
  if (uuidv8.isValid(id)) {
    return { id, valid: true, type: 'uuid', version: 8 }
  }
  return { id, valid: false, type: 'uuid', error: 'invalid UUID format' }
}

function validateUlid(id: string): ValidationResult {
  if (ulid.isValid(id)) {
    return { id, valid: true, type: 'ulid' }
  }
  return { id, valid: false, type: 'ulid', error: 'invalid ULID format' }
}

/** Return the RFC 9562 version of the UUID a valid TypeID wraps, or `undefined` for a non-RFC value such as nil. */
export function typeidUuidVersion(id: string): number | undefined {
  const bytes = typeid.toBytes(id)
  return (bytes[8] & 0xc0) === 0x80 ? bytes[6] >> 4 : undefined
}

function validateTypeid(id: string): ValidationResult {
  if (typeid.isValid(id)) {
    return { id, valid: true, type: 'typeid', version: typeidUuidVersion(id) }
  }
  return { id, valid: false, type: 'typeid', error: 'invalid TypeID format' }
}

function validateKsuid(id: string): ValidationResult {
  if (ksuid.isValid(id)) {
    return { id, valid: true, type: 'ksuid' }
  }
  return { id, valid: false, type: 'ksuid', error: 'invalid KSUID format' }
}

function validateObjectid(id: string): ValidationResult {
  if (objectid.isValid(id)) {
    return { id, valid: true, type: 'objectid' }
  }
  return { id, valid: false, type: 'objectid', error: 'invalid ObjectID format' }
}

function validateXid(id: string): ValidationResult {
  if (xid.isValid(id)) {
    return { id, valid: true, type: 'xid' }
  }
  return { id, valid: false, type: 'xid', error: 'invalid XID format' }
}

function validateCuid(id: string): ValidationResult {
  if (cuidv2.isValid(id)) {
    return { id, valid: true, type: 'cuid' }
  }
  return { id, valid: false, type: 'cuid', error: 'invalid CUID format' }
}

function validateNanoid(id: string): ValidationResult {
  if (nanoid.isValid(id)) {
    return { id, valid: true, type: 'nanoid' }
  }
  return { id, valid: false, type: 'nanoid', error: 'invalid Nanoid format' }
}

function validateTsid(id: string): ValidationResult {
  // Unlike every other generator's `type.isValid(idString)`, `tsid.isValid`
  // operates on the bigint primary type (a bounds check), not a string
  // format check, so it cannot validate a string input directly. Instead,
  // attempt to parse the canonical string form and treat a thrown
  // `ParseError` (wrong length, invalid character, or leading character
  // outside the valid 0-9A-F range) as invalidity.
  try {
    tsid.fromString(id)
    return { id, valid: true, type: 'tsid' }
  } catch {
    return { id, valid: false, type: 'tsid', error: 'invalid TSID format' }
  }
}

function validateSqid(id: string, config?: SqidConfig): ValidationResult {
  const encoder = sqid.create({ alphabet: config?.alphabet, minLength: config?.minLength })
  if (encoder.isValid(id)) {
    return { id, valid: true, type: 'sqid' }
  }
  return { id, valid: false, type: 'sqid', error: 'invalid Sqid for this alphabet and minimum length' }
}
