import * as Console from 'effect/Console'
import * as Effect from 'effect/Effect'
import * as Option from 'effect/Option'
import { SQID_NON_LATIN_LANGUAGES, type SqidLanguage } from '@/src/domain/constants'
import { generateSqid } from '@/src/generators/sqid'
import { idsOutput, OutputService } from '@/src/services/OutputService'
import { parseSqidLanguages } from '../generate.parse'

/**
 * A non-Latin list can contribute no usable words at all, so a silent no-op is
 * the likeliest outcome. Warn on stderr and keep stdout clean for `--json`.
 */
const warnOnNonLatinLanguages = (languages: ReadonlyArray<SqidLanguage>) =>
  Effect.forEach(
    languages.filter((language) => SQID_NON_LATIN_LANGUAGES.has(language)),
    (language) =>
      Console.error(
        `Warning: --language "${language}" is a non-Latin list, and Sqids only matches words its alphabet can spell, so few or none of its entries apply.`,
      ),
  )

export type GenerateSqidParams = {
  readonly count: number
  readonly json: boolean
  readonly numbers: ReadonlyArray<number>
  readonly language: ReadonlyArray<string>
  readonly alphabet: Option.Option<string>
  readonly minLength: Option.Option<number>
}

export const runGenerateSqid = Effect.fn('cli.generate.sqid')(function* ({
  count,
  json,
  numbers,
  language,
  alphabet,
  minLength,
}: GenerateSqidParams) {
  const output = yield* OutputService
  const languages = yield* parseSqidLanguages(language)
  yield* warnOnNonLatinLanguages(languages)
  const ids = yield* generateSqid({
    count,
    numbers,
    languages,
    alphabet: Option.getOrUndefined(alphabet),
    minLength: Option.getOrUndefined(minLength),
  })
  yield* output.write(idsOutput(ids), { json })
})
