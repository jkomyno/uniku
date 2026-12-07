import { InvalidInputError } from '../errors'
import { compileBlocklist, DEFAULT_BLOCKLIST } from './blocklist'

const CACHED_STAGES = 8
const DEFAULT_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

export type SqidOptions = {
  /** At least three unique ASCII characters. */
  readonly alphabet?: string
  /** An integer from 0 to 255. Defaults to 0. */
  readonly minLength?: number
  /** Replaces the default list. Pass an empty array to disable blocking. */
  readonly blocklist?: readonly string[]
}

export type Sqid = {
  /** Encode non-negative safe integers. An empty array encodes to an empty string. */
  (numbers: readonly number[]): string
  /** Decode with this alphabet. Invalid IDs and the empty string return an empty array. */
  decode(id: string): number[]
  /** Check that a non-empty ID is canonical for this configuration. */
  isValid(id: unknown): id is string
}

type SqidGenerator = Sqid & {
  /** Create a reusable encoder and decoder with custom options. */
  create(options?: SqidOptions): Sqid
}

function shuffle(alphabet: string): string {
  const chars = alphabet.split('')
  for (let left = 0, right = chars.length - 1; right > 0; left++, right--) {
    const swap = (left * right + chars[left].charCodeAt(0) + chars[right].charCodeAt(0)) % chars.length
    const char = chars[left]
    chars[left] = chars[swap]
    chars[swap] = char
  }
  return chars.join('')
}

function digitPositions(alphabet: string): Uint8Array {
  // Zero marks an absent character. The separator is at index zero, so its marker is one.
  const positions = new Uint8Array(128)
  for (let digit = 0; digit < alphabet.length; digit++) {
    positions[alphabet.charCodeAt(digit)] = digit + 1
  }
  return positions
}

function create(options?: SqidOptions): Sqid {
  const alphabet = options?.alphabet ?? DEFAULT_ALPHABET
  const minLength = options?.minLength ?? 0
  const blocklist = options?.blocklist ?? DEFAULT_BLOCKLIST

  if (typeof alphabet !== 'string' || alphabet.length < 3) {
    throw new InvalidInputError('ALPHABET_OUT_OF_RANGE', 'Sqids requires an alphabet of at least 3 characters', {
      strategy: 'sqid',
    })
  }
  if ([...alphabet].some((char) => char.charCodeAt(0) > 127)) {
    throw new InvalidInputError('ALPHABET_INVALID_CHAR', 'Sqids alphabet must use ASCII characters', {
      strategy: 'sqid',
    })
  }
  if (new Set(alphabet).size !== alphabet.length) {
    throw new InvalidInputError('ALPHABET_DUPLICATE', 'Sqids alphabet must have unique characters', {
      strategy: 'sqid',
    })
  }
  if (!Number.isInteger(minLength) || minLength < 0 || minLength > 255) {
    throw new InvalidInputError('LENGTH_OUT_OF_RANGE', 'Sqids minimum length must be an integer from 0 to 255', {
      strategy: 'sqid',
    })
  }

  const blocked = compileBlocklist(alphabet, blocklist)
  const shuffled = shuffle(alphabet)
  const shuffledCodes = Uint8Array.from(shuffled, (char) => char.charCodeAt(0))
  const reversed = shuffled.split('').reverse().join('')
  const alphabetLength = shuffled.length
  const base = alphabetLength - 1
  const cached: string[][] = []
  const cachedPositions: Uint8Array[][] = []
  const prefixPositions = digitPositions(shuffled)

  function stagesAt(offset: number): string[] {
    const split = alphabetLength - offset
    return (cached[offset] ??= [reversed.slice(split) + reversed.slice(0, split)])
  }

  function nextAlphabet(stages: string[], stage: number, current: string): string {
    // Keep cache size independent of how many numbers a caller encodes.
    return stage < CACHED_STAGES ? (stages[stage] ??= shuffle(current)) : shuffle(current)
  }

  function encode(numbers: readonly number[]): string | undefined {
    const count = numbers.length
    // The triangular sum repeats modulo alphabetLength every 2 * alphabetLength.
    const offsetCount = count < 2 ** 26 ? count : count % (2 * alphabetLength)
    let offset = (offsetCount * (offsetCount + 1)) / 2
    for (let index = 0; index < count; index++) {
      const number = numbers[index]
      if (!Number.isSafeInteger(number) || number < 0) {
        throw new InvalidInputError('VALUE_OUT_OF_RANGE', 'Sqids input must contain non-negative safe integers', {
          strategy: 'sqid',
        })
      }
      offset += shuffledCodes[number < alphabetLength ? number : number % alphabetLength]
    }
    offset %= alphabetLength

    for (let attempt = 0; attempt < alphabetLength; attempt++) {
      const stages = stagesAt(offset)
      let digits = stages[0]
      let id = shuffled[offset]
      for (let index = 0; index < count; index++) {
        let value = numbers[index]
        let encoded = ''
        while (value >= base) {
          const quotient = Math.floor(value / base)
          encoded = digits[value - quotient * base + 1] + encoded
          value = quotient
        }
        id += digits[value + 1] + encoded
        if (index + 1 < count) {
          id += digits[0]
          digits = nextAlphabet(stages, index + 1, digits)
        }
      }

      if (id.length < minLength) {
        id += digits[0]
        let stage = count
        while (id.length < minLength) {
          digits = nextAlphabet(stages, stage++, digits)
          id += digits.slice(0, minLength - id.length)
        }
      }
      if (!blocked?.(id)) return id
      offset = (offset + 1) % alphabetLength
    }
    return undefined
  }

  function generate(numbers: readonly number[]): string {
    if (!Array.isArray(numbers)) {
      throw new InvalidInputError('INVALID_FORMAT', 'Sqids input must be an array of numbers', { strategy: 'sqid' })
    }
    if (numbers.length === 0) return ''
    const id = encode(numbers)
    if (id === undefined) {
      throw new InvalidInputError('BLOCKLIST_EXHAUSTED', 'Sqids blocklist matched every possible offset', {
        strategy: 'sqid',
      })
    }
    return id
  }

  function decode(id: string): number[] {
    if (typeof id !== 'string' || id.length < 2) return []
    const prefix = prefixPositions[id.charCodeAt(0)]
    if (!prefix) return []
    const offset = prefix - 1

    const stages = stagesAt(offset)
    const positions = (cachedPositions[offset] ??= [])
    let digits = stages[0]
    let stage = 0
    const numbers: number[] = []
    let position = 1
    while (position < id.length) {
      const start = position
      let value = 0
      const lookup = stage < CACHED_STAGES ? (positions[stage] ??= digitPositions(digits)) : digitPositions(digits)
      for (; position < id.length; position++) {
        const digit = lookup[id.charCodeAt(position)]
        if (!(digit > 1)) {
          if (digit !== 1) return []
          break
        }
        value = value * base + (digit - 2)
      }
      if (position === start) {
        while (++position < id.length) {
          if (!prefixPositions[id.charCodeAt(position)]) return []
        }
        return numbers
      }
      if (!Number.isSafeInteger(value)) return []
      numbers.push(value)
      if (++position < id.length) digits = nextAlphabet(stages, ++stage, digits)
    }
    return numbers
  }

  function isValid(id: unknown): id is string {
    if (typeof id !== 'string') return false
    const numbers = decode(id)
    return numbers.length > 0 && encode(numbers) === id
  }

  return Object.assign(generate, { decode, isValid })
}

/** Encode an ordered sequence of non-negative safe integers as a Sqid. */
export const sqid: SqidGenerator = Object.assign(create(), { create })
