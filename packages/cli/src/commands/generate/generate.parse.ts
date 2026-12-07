import * as Clock from 'effect/Clock'
import * as Effect from 'effect/Effect'
import * as Option from 'effect/Option'
import { SQID_LANGUAGE_HINT, SQID_PROFANITY_LANGUAGES, type SqidLanguage } from '@/src/domain/constants'
import { CliError } from '@/src/domain/errors'

function isSqidLanguage(value: string): value is SqidLanguage {
  return SQID_PROFANITY_LANGUAGES.some((language) => language === value)
}

const parseTimestampMs = Effect.fn('cli.generate.parseTimestamp')(function* (input: string) {
  if (input === 'now') {
    return yield* Clock.currentTimeMillis
  }
  const n = Number(input)
  if (!Number.isFinite(n) || n < 0) {
    return yield* new CliError({
      code: 'INVALID_TIMESTAMP',
      message: `Invalid timestamp: "${input}"`,
      hint: 'Provide a Unix timestamp in milliseconds or "now"',
    })
  }
  return n
})

const parseNonNegativeInt = Effect.fn('cli.generate.parseNonNegativeInt')(function* (
  input: string,
  code: string,
  label: string,
  hint: string,
) {
  const n = Number(input)
  if (!Number.isInteger(n) || n < 0) {
    return yield* new CliError({ code, message: `Invalid ${label}: "${input}"`, hint })
  }
  return n
})

const parseOptional =
  (parse: (input: string) => Effect.Effect<number, CliError>) =>
  (input: Option.Option<string>): Effect.Effect<number | undefined, CliError> =>
    Option.match(input, { onNone: () => Effect.succeed(undefined), onSome: parse })

export const parseOptionalTimestampMs = parseOptional(parseTimestampMs)

export const parseOptionalNode = parseOptional((input) =>
  parseNonNegativeInt(input, 'INVALID_NODE', 'node', 'Provide a non-negative integer for --node'),
)

export const parseOptionalNodeBits = parseOptional((input) =>
  parseNonNegativeInt(input, 'INVALID_NODE_BITS', 'node-bits', 'Provide a non-negative integer (0-20) for --node-bits'),
)

export const parseOptionalCounter = parseOptional((input) =>
  parseNonNegativeInt(input, 'INVALID_COUNTER', 'counter', 'Provide a non-negative integer for --counter'),
)

export const parseOptionalEpoch = parseOptional((input) =>
  parseNonNegativeInt(
    input,
    'INVALID_EPOCH',
    'epoch',
    'Provide a non-negative Unix timestamp in milliseconds for --epoch',
  ),
)

export const parseSqidLanguages = Effect.fn('cli.generate.parseSqidLanguages')(function* (raw: ReadonlyArray<string>) {
  const languages: SqidLanguage[] = []
  const seen = new Set<string>()

  for (const value of raw) {
    const normalized = value.trim().toLowerCase()
    if (normalized === '') {
      return yield* new CliError({
        code: 'INVALID_LANGUAGE',
        message: 'Empty --language value',
        hint: SQID_LANGUAGE_HINT,
      })
    }
    if (!isSqidLanguage(normalized)) {
      return yield* new CliError({
        code: 'INVALID_LANGUAGE',
        message: `Invalid --language: "${value.trim()}"`,
        hint: SQID_LANGUAGE_HINT,
      })
    }
    if (seen.has(normalized)) {
      return yield* new CliError({
        code: 'DUPLICATE_LANGUAGE',
        message: `Duplicate --language: "${normalized}"`,
        hint: 'Pass each profanity language once, e.g. --language en --language de',
      })
    }
    seen.add(normalized)
    languages.push(normalized)
  }

  return languages
})
