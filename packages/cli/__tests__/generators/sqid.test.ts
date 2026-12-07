import { profaneWords } from '@2toad/profanity'
import { describe, expect, it } from '@effect/vitest'
import { assertDefined, assertInstanceOf, assertTrue } from '@effect/vitest/utils'
import * as Effect from 'effect/Effect'
import { sqid } from 'uniku/sqid'
import { SQID_NON_LATIN_LANGUAGES, SQID_PROFANITY_LANGUAGES, type SqidLanguage } from '@/src/domain/constants'
import { CliError } from '@/src/domain/errors'
import { generateSqid } from '@/src/generators/sqid'

// Sqids matches a word of 4 or more letters anywhere in an ID, but only matches a
// 3-letter word when it is the entire ID. The assertions below follow both rules.
const anywhereEnglishWords = (): ReadonlyArray<string> => {
  const words = profaneWords.get('en')
  assertDefined(words)
  return words.filter((word) => /^[a-z]{4,}$/.test(word))
}

// 1..200 covers short sequences; the remaining sequences are the first ones whose
// plain encoding collides with an English blocklist entry, so `--language en` must
// change them.
const BLOCKLIST_SEQUENCES: ReadonlyArray<ReadonlyArray<number>> = [[1, 53], [352], [601], [7261], [15583]]

describe('generateSqid', () => {
  it.effect('encodes a number sequence like the library', () =>
    Effect.gen(function* () {
      const ids = yield* generateSqid({ count: 1, numbers: [1, 2, 3], languages: [] })
      expect(ids).toEqual([sqid([1, 2, 3])])
    }),
  )

  it.effect('generates nothing when count is 0', () =>
    Effect.gen(function* () {
      const ids = yield* generateSqid({ count: 0, numbers: [1, 2, 3], languages: [] })
      expect(ids).toEqual([])
    }),
  )

  it.effect('rejects a count above 1 because the output is deterministic', () =>
    Effect.gen(function* () {
      const error = yield* generateSqid({ count: 2, numbers: [1, 2, 3], languages: [] }).pipe(Effect.flip)
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('INVALID_OPTIONS')
      expect(error.message).toContain('deterministic')
    }),
  )

  it.effect('honours a custom alphabet and minimum length', () =>
    Effect.gen(function* () {
      const alphabet = 'abcdef'
      const minLength = 10
      const numbers = [1, 52, 3]
      const ids = yield* generateSqid({ count: 1, numbers, languages: [], alphabet, minLength })
      expect(ids).toEqual([sqid.create({ alphabet, minLength })(numbers)])
      expect(ids[0]).toHaveLength(minLength)
      expect(ids[0]).toMatch(/^[abcdef]+$/)
    }),
  )

  it.effect('maps a negative number to the library error code', () =>
    Effect.gen(function* () {
      const error = yield* generateSqid({ count: 1, numbers: [-1], languages: [] }).pipe(Effect.flip)
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('VALUE_OUT_OF_RANGE')
    }),
  )

  it.effect('maps an unsafe integer to the library error code', () =>
    Effect.gen(function* () {
      const error = yield* generateSqid({ count: 1, numbers: [Number.MAX_SAFE_INTEGER + 1], languages: [] }).pipe(
        Effect.flip,
      )
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('VALUE_OUT_OF_RANGE')
    }),
  )

  it.effect('rejects an alphabet shorter than 3 characters with the library error code', () =>
    Effect.gen(function* () {
      const error = yield* generateSqid({ count: 1, numbers: [1], languages: [], alphabet: 'ab' }).pipe(Effect.flip)
      assertInstanceOf(error, CliError)
      expect(error.code).toBe('ALPHABET_OUT_OF_RANGE')
    }),
  )

  it.effect('avoids English profane words and changes the affected encodings', () =>
    Effect.gen(function* () {
      const words = anywhereEnglishWords()
      const sequences: ReadonlyArray<ReadonlyArray<number>> = [
        ...Array.from({ length: 200 }, (_, index) => [index + 1]),
        ...BLOCKLIST_SEQUENCES,
      ]

      const encode = (numbers: ReadonlyArray<number>, languages: ReadonlyArray<SqidLanguage>) =>
        generateSqid({ count: 1, numbers, languages }).pipe(Effect.map((ids) => ids.join('')))

      const plain = yield* Effect.forEach(sequences, (numbers) => encode(numbers, []))
      const filtered = yield* Effect.forEach(sequences, (numbers) => encode(numbers, ['en']))

      const leaked = filtered.filter((id) => {
        const lower = id.toLowerCase()
        return words.some((word) => lower.includes(word))
      })
      expect(leaked).toEqual([])
      expect(filtered.map((id) => sqid.decode(id))).toEqual(sequences.map((numbers) => [...numbers]))
      assertTrue(filtered.some((id, index) => id !== plain[index]))
    }),
  )

  it.effect('avoids a 3-letter word by encoding the numbers differently', () =>
    Effect.gen(function* () {
      const numbers = [601]
      expect(sqid(numbers).toLowerCase()).toBe('tit')
      const ids = yield* generateSqid({ count: 1, numbers, languages: ['en'] })
      expect(ids[0].toLowerCase()).not.toBe('tit')
    }),
  )
})

describe('SQID_PROFANITY_LANGUAGES', () => {
  it('matches the language keys published by @2toad/profanity', () => {
    expect(SQID_PROFANITY_LANGUAGES).toEqual([...profaneWords.keys()])
  })

  it('marks exactly the non-Latin lists as warned', () => {
    expect([...SQID_NON_LATIN_LANGUAGES].sort()).toEqual(['ar', 'hi', 'ja', 'ko', 'ru', 'zh'])
    for (const language of SQID_NON_LATIN_LANGUAGES) {
      expect(SQID_PROFANITY_LANGUAGES).toContain(language)
    }
  })
})
