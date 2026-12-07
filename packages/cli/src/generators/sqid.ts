import * as Effect from 'effect/Effect'
import { UniqueIdError } from 'uniku/errors'
import { sqid } from 'uniku/sqid'
import type { SqidLanguage } from '@/src/domain/constants'
import { CliError, fromUnikuError } from '@/src/domain/errors'

export type SqidGenerateOptions = {
  readonly count: number
  readonly numbers: ReadonlyArray<number>
  /** Profanity languages to avoid, in request order. Empty means no blocklist. */
  readonly languages: ReadonlyArray<SqidLanguage>
  readonly alphabet?: string
  readonly minLength?: number
}

const PROFANITY_UNAVAILABLE_HINT = 'Reinstall @uniku/cli, or run without --language'

const loadProfaneWords = Effect.fn('cli.generate.sqid.loadProfaneWords')(function* (
  languages: ReadonlyArray<SqidLanguage>,
) {
  const profanity = yield* Effect.tryPromise({
    try: () => import('@2toad/profanity'),
    catch: () =>
      new CliError({
        code: 'PROFANITY_UNAVAILABLE',
        message: 'Could not load @2toad/profanity',
        hint: PROFANITY_UNAVAILABLE_HINT,
      }),
  })

  // Word lists overlap heavily between languages, so the encoder gets one deduplicated list.
  const words = new Set<string>()
  for (const language of languages) {
    for (const word of profanity.profaneWords.get(language) ?? []) {
      words.add(word)
    }
  }
  return Array.from(words)
})

export function generateSqid(options: SqidGenerateOptions): Effect.Effect<string[], CliError> {
  if (options.count > 1) {
    return Effect.fail(
      new CliError({
        code: 'INVALID_OPTIONS',
        message: 'Sqid is deterministic: --count greater than 1 would repeat the same ID',
        hint: 'Run once per number sequence, or drop --count',
      }),
    )
  }

  return Effect.gen(function* () {
    const blocklist = options.languages.length > 0 ? yield* loadProfaneWords(options.languages) : []
    return yield* encodeSqids(options, blocklist)
  })
}

function encodeSqids(
  options: SqidGenerateOptions,
  blocklist: ReadonlyArray<string>,
): Effect.Effect<string[], CliError> {
  return Effect.try({
    try: () => {
      const encoder = sqid.create({
        alphabet: options.alphabet,
        minLength: options.minLength,
        blocklist,
      })
      return Array.from({ length: options.count }, () => encoder(options.numbers))
    },
    catch: (err) => {
      if (err instanceof UniqueIdError) return fromUnikuError(err)
      return new CliError({ code: 'GENERATE_FAILED', message: String(err) })
    },
  })
}
