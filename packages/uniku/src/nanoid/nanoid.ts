import { alphabetCodes } from '../common/base32'
import { pool, reserveRandom } from '../common/random'
import { InvalidInputError } from '../errors'

/** Default URL-safe alphabet (64 characters): A-Z, a-z, 0-9, underscore, hyphen */
export const URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'

const DEFAULT_SIZE = 21
const MIN_SIZE = 1
const MAX_SIZE = 2048
const NANOID_REGEX = /^[A-Za-z0-9_-]+$/

/** A validated alphabet, with tables indexed by a masked random byte. */
type Alphabet = {
  readonly characters: string
  /** The smallest power of 2 that covers the alphabet, minus 1. */
  readonly mask: number
  /** The character code at each index. */
  readonly codes: Uint8Array
  /** 1 for an index inside the alphabet, 0 past its end. */
  readonly accepted: Uint8Array
}

export type NanoidOptions = {
  /**
   * Random bytes for deterministic output (testing).
   * For power-of-2 alphabets (2, 4, 8, 16, 32, 64, 128, 256): exactly `length` bytes needed.
   * For other alphabets: ~length * 2 bytes needed (rejection sampling).
   */
  random?: Uint8Array
  /**
   * Custom alphabet to use. Default: URL-safe A-Za-z0-9_-
   * Must be 2-256 printable ASCII characters (32-126) with no duplicates.
   */
  alphabet?: string
  /**
   * Length of generated ID. Default: 21. Minimum: 1. Maximum: 2048.
   */
  length?: number
  /**
   * Deprecated alias for `length`.
   *
   * @deprecated Use `length` instead. Will be removed in `1.0.0-rc.1`.
   */
  // TODO(v1-rc.1): remove this alias (tracked in docs/STABILITY.md).
  size?: number
}

export type NanoidCreateOptions = {
  /**
   * Custom alphabet to use. Default: URL-safe A-Za-z0-9_-
   * Must be 2-256 printable ASCII characters (32-126) with no duplicates.
   */
  alphabet?: string
  /**
   * Length of generated ID. Default: 21. Minimum: 1. Maximum: 2048.
   */
  length?: number
}

/** A Nanoid generator bound to one alphabet and length. */
export type CustomNanoid = {
  /** Generate a Nanoid with the configured alphabet and length. */
  (): string
  /** Check that a value has the configured length and uses only the configured alphabet. */
  isValid(id: unknown): id is string
}

export type Nanoid = {
  /** Generate a Nanoid with the default URL-safe alphabet and 21-character length. */
  (): string
  /** Generate a Nanoid with the default alphabet and a custom length. */
  (size: number): string
  /** Generate a Nanoid with a custom alphabet, length, or deterministic random bytes. */
  (options: NanoidOptions): string
  /**
   * Validate a nanoid string against the default URL-safe alphabet.
   *
   * Nanoids carry no self-describing length or alphabet, so all this can check is
   * that the value is a non-empty run of the default URL-safe characters. It cannot
   * verify the generated length, and an ID built from a custom alphabet passes
   * whenever that alphabet is a subset of the default one. Use the `isValid()` of
   * a `nanoid.create()` generator when the boundary requires a specific length or
   * alphabet.
   */
  isValid(id: unknown): id is string
  /** Validate an alphabet and length once and return a generator and validator bound to them. */
  create(options?: NanoidCreateOptions): CustomNanoid
}

/**
 * Validate and prepare an alphabet: 2-256 printable ASCII chars, no duplicates
 */
function compileAlphabet(characters: string): Alphabet {
  if (characters.length < 2) {
    throw new InvalidInputError('ALPHABET_OUT_OF_RANGE', 'Alphabet must contain at least 2 characters', {
      strategy: 'nanoid',
    })
  }
  if (characters.length > 256) {
    throw new InvalidInputError('ALPHABET_OUT_OF_RANGE', 'Alphabet must not exceed 256 characters', {
      strategy: 'nanoid',
    })
  }
  const seen = new Set<string>()
  for (const char of characters) {
    const code = char.charCodeAt(0)
    if (code < 32 || code > 126) {
      throw new InvalidInputError(
        'ALPHABET_INVALID_CHAR',
        'Alphabet must contain only printable ASCII characters (32-126)',
        {
          strategy: 'nanoid',
        },
      )
    }
    if (seen.has(char)) {
      throw new InvalidInputError('ALPHABET_DUPLICATE', `Duplicate character in alphabet: "${char}"`, {
        strategy: 'nanoid',
      })
    }
    seen.add(char)
  }

  const mask = (2 << (31 - Math.clz32(characters.length - 1))) - 1
  const codes = new Uint8Array(mask + 1)
  codes.set(alphabetCodes(characters))
  return { characters, mask, codes, accepted: codes.map((code) => (code === 0 ? 0 : 1)) }
}

const DEFAULT_ALPHABET = compileAlphabet(URL_ALPHABET)

// Callers usually pass one constant alphabet, so remembering the last one spares revalidating it.
let lastAlphabet = DEFAULT_ALPHABET

function resolveAlphabet(characters: string): Alphabet {
  if (characters === URL_ALPHABET) {
    return DEFAULT_ALPHABET
  }
  if (characters !== lastAlphabet.characters) {
    lastAlphabet = compileAlphabet(characters)
  }
  return lastAlphabet
}

/**
 * Validate length parameter.
 *
 * Zero is rejected rather than returning an empty string: `''` is never a usable
 * identifier, and every other invalid length already throws.
 */
function validateLength(size: number): void {
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) {
    throw new InvalidInputError(
      'LENGTH_OUT_OF_RANGE',
      `Length must be an integer between ${MIN_SIZE} and ${MAX_SIZE}`,
      { strategy: 'nanoid' },
    )
  }
}

// Consecutive IDs usually share a length, so the last array of character codes is reused.
let scratch: number[] = []

/**
 * Generate an ID from the shared random pool.
 *
 * Masked bytes past the end of the alphabet are drawn again rather than wrapped, which would
 * favor the first characters. Rejection is a table lookup because its branch is unpredictable
 * and costs more than the lookup.
 *
 * The result is built in one call, so it holds no reference to a larger string: a slice of a
 * pre-rendered pool would keep the whole pool alive.
 */
function generateFromPool(alphabet: Alphabet, size: number): string {
  if (alphabet === DEFAULT_ALPHABET && size <= DEFAULT_SIZE) {
    return generateShort(size)
  }
  const { mask, codes, accepted } = alphabet
  if (scratch.length !== size) {
    scratch = new Array<number>(size)
  }
  const id = scratch
  let filled = 0
  while (filled < size) {
    const count = size - filled
    const start = reserveRandom(count)
    for (let i = 0; i < count; i += 1) {
      const index = pool[start + i] & mask
      id[filled] = codes[index]
      filled += accepted[index]
    }
  }
  return String.fromCharCode.apply(undefined, id)
}

/** Generate an ID from caller-provided bytes. */
function generateFromRandom({ characters, mask }: Alphabet, size: number, random: Uint8Array): string {
  // A power-of-2 alphabet accepts every byte. Others reject some, so read 1.6x the expected need.
  const step = characters.length === mask + 1 ? size : Math.ceil((1.6 * mask * size) / characters.length)

  let id = ''
  let offset = 0
  while (id.length < size) {
    if (random.length - offset < step) {
      throw new InvalidInputError(
        'RANDOM_BYTES_TOO_SHORT',
        `Insufficient random bytes: need at least ${step} more, have ${random.length - offset}`,
        { strategy: 'nanoid' },
      )
    }
    for (let i = 0; i < step && id.length < size; i += 1) {
      const index = random[offset + i] & mask
      if (index < characters.length) {
        id += characters[index]
      }
    }
    offset += step
  }
  return id
}

const { fromCharCode } = String

/**
 * Generate a default-alphabet ID of up to 21 characters.
 *
 * Passing each character as its own argument is about twice as fast as filling an array first,
 * and unlike a slice of a larger string it keeps nothing else alive. Characters are read in
 * steps of 8. Those past `size` are discarded, so they never reach an ID.
 */
function generateShort(size: number): string {
  const { codes } = DEFAULT_ALPHABET
  const start = reserveRandom(size)
  const c0 = codes[pool[start] & 63]
  const c1 = codes[pool[start + 1] & 63]
  const c2 = codes[pool[start + 2] & 63]
  const c3 = codes[pool[start + 3] & 63]
  const c4 = codes[pool[start + 4] & 63]
  const c5 = codes[pool[start + 5] & 63]
  const c6 = codes[pool[start + 6] & 63]
  const c7 = codes[pool[start + 7] & 63]
  switch (size) {
    case 1:
      return fromCharCode(c0)
    case 2:
      return fromCharCode(c0, c1)
    case 3:
      return fromCharCode(c0, c1, c2)
    case 4:
      return fromCharCode(c0, c1, c2, c3)
    case 5:
      return fromCharCode(c0, c1, c2, c3, c4)
    case 6:
      return fromCharCode(c0, c1, c2, c3, c4, c5)
    case 7:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6)
    case 8:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7)
  }
  const c8 = codes[pool[start + 8] & 63]
  const c9 = codes[pool[start + 9] & 63]
  const c10 = codes[pool[start + 10] & 63]
  const c11 = codes[pool[start + 11] & 63]
  const c12 = codes[pool[start + 12] & 63]
  const c13 = codes[pool[start + 13] & 63]
  const c14 = codes[pool[start + 14] & 63]
  const c15 = codes[pool[start + 15] & 63]
  switch (size) {
    case 9:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8)
    case 10:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9)
    case 11:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10)
    case 12:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11)
    case 13:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12)
    case 14:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13)
    case 15:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14)
    case 16:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14, c15)
  }
  const c16 = codes[pool[start + 16] & 63]
  const c17 = codes[pool[start + 17] & 63]
  const c18 = codes[pool[start + 18] & 63]
  const c19 = codes[pool[start + 19] & 63]
  const c20 = codes[pool[start + 20] & 63]
  switch (size) {
    case 17:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14, c15, c16)
    case 18:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14, c15, c16, c17)
    case 19:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14, c15, c16, c17, c18)
    case 20:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14, c15, c16, c17, c18, c19)
    default:
      return fromCharCode(c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14, c15, c16, c17, c18, c19, c20)
  }
}

// Overloads
function nanoidFn(): string
function nanoidFn(size: number): string
function nanoidFn(options: NanoidOptions): string
function nanoidFn(sizeOrOptions?: number | NanoidOptions): string {
  if (sizeOrOptions === undefined) {
    return generateShort(DEFAULT_SIZE)
  }

  if (typeof sizeOrOptions === 'number') {
    validateLength(sizeOrOptions)
    return generateFromPool(DEFAULT_ALPHABET, sizeOrOptions)
  }

  const options = sizeOrOptions
  if (options.length !== undefined && options.size !== undefined) {
    throw new InvalidInputError('CONFLICTING_OPTIONS', 'Pass only one of `length` or `size`, not both', {
      strategy: 'nanoid',
    })
  }
  const { alphabet: characters = URL_ALPHABET, length = options.size ?? DEFAULT_SIZE, random } = options
  const alphabet = resolveAlphabet(characters)
  validateLength(length)

  return random ? generateFromRandom(alphabet, length, random) : generateFromPool(alphabet, length)
}

function create({
  alphabet: characters = URL_ALPHABET,
  length = DEFAULT_SIZE,
}: NanoidCreateOptions = {}): CustomNanoid {
  const alphabet = resolveAlphabet(characters)
  validateLength(length)

  return Object.assign(() => generateFromPool(alphabet, length), {
    isValid: (id: unknown): id is string =>
      typeof id === 'string' && id.length === length && Array.from(id).every((char) => characters.includes(char)),
  })
}

/**
 * Validate a nanoid string against the default URL-safe alphabet.
 *
 * Nanoids carry no self-describing length or alphabet, so this accepts any
 * non-empty run of the default URL-safe characters. It cannot check the generated
 * length, and an ID built from a custom alphabet passes whenever that alphabet is a
 * subset of the default one.
 */
function isValid(id: unknown): id is string {
  return typeof id === 'string' && id.length > 0 && NANOID_REGEX.test(id)
}

/**
 * Generate a URL-friendly unique string ID.
 *
 * Nanoid is a tiny, secure, URL-friendly unique string ID generator.
 * It uses a URL-safe alphabet (A-Za-z0-9_-) and generates 21-character
 * IDs by default with 126 bits of entropy.
 *
 * Unlike UUID v7 or ULID, nanoid is NOT time-ordered. Use it for:
 * - URL shorteners
 * - Session tokens
 * - Invite codes
 * - Any case where you need short, random IDs
 *
 * @example Basic usage
 * ```ts
 * import { nanoid } from 'uniku/nanoid'
 *
 * const id = nanoid()
 * // => "V1StGXR8_Z5jdHi6B-myT"
 * ```
 *
 * @example Custom length
 * ```ts
 * const shortId = nanoid(10)
 * // => "IRFa-VaY2b"
 * ```
 *
 * @example Custom alphabet (hex)
 * ```ts
 * const hexId = nanoid({ alphabet: '0123456789abcdef', length: 12 })
 * // => "4f90d13a42bc"
 * ```
 *
 * @example Reusable generator that also validates length and alphabet
 * ```ts
 * const inviteCode = nanoid.create({ alphabet: '23456789ABCDEFGHJKMNPQRSTUVWXYZ', length: 8 })
 * const code = inviteCode()
 * inviteCode.isValid(code) // true
 * ```
 *
 * @example Validation
 * ```ts
 * const maybeId: unknown = getUserInput()
 * if (nanoid.isValid(maybeId)) {
 *   // TypeScript knows maybeId is string
 *   console.log(maybeId.length)
 * }
 * ```
 *
 * @throws {InvalidInputError} Length must be an integer between 1 and 2048
 * @throws {InvalidInputError} Alphabet must contain 2-256 unique printable ASCII characters
 * @throws {InvalidInputError} Insufficient random bytes for requested length
 */
export const nanoid: Nanoid = Object.assign(nanoidFn, {
  isValid,
  create,
})

export { InvalidInputError, UniqueIdError } from '../errors'
