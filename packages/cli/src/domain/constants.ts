/** Default count for ID generation. */
export const COUNT_DEFAULT = 1

/** Valid UUID versions. */
export const UUID_VERSIONS = [4, 5, 7, 8] as const

/** Default UUID version. */
export const UUID_VERSION_DEFAULT = 4

/** Default nanoid length. */
export const NANOID_LENGTH_DEFAULT = 21

/** Nanoid length range. */
export const NANOID_LENGTH_MIN = 1
export const NANOID_LENGTH_MAX = 256

/** Default CUID2 length. */
export const CUID_LENGTH_DEFAULT = 24

/** CUID2 length range. */
export const CUID_LENGTH_MIN = 2
export const CUID_LENGTH_MAX = 32

/** Nanoid alphabet presets. */
export const NANOID_ALPHABET_PRESETS: ReadonlyMap<string, string> = new Map([
  ['hex', '0123456789abcdef'],
  ['numeric', '0123456789'],
  ['alpha', 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'],
])

/** Environment variable for default generate type. */
export const ENV_DEFAULT_TYPE = 'UNIKU_DEFAULT_TYPE'

/** Profanity languages published by `@2toad/profanity`, in the package's own key order. */
export const SQID_PROFANITY_LANGUAGES = [
  'en',
  'ar',
  'de',
  'es',
  'fr',
  'it',
  'hi',
  'ja',
  'ko',
  'pt',
  'ru',
  'zh',
] as const

export type SqidLanguage = (typeof SQID_PROFANITY_LANGUAGES)[number]

/**
 * The accepted codes, alphabetized for scanning. Help text and every `--language`
 * failure render this, so the list has one rendering.
 */
export const SQID_LANGUAGE_LIST = [...SQID_PROFANITY_LANGUAGES].sort().join(', ')

/** Shared hint for every `--language` failure. */
export const SQID_LANGUAGE_HINT = `Use one of: ${SQID_LANGUAGE_LIST}`

/**
 * Languages whose `@2toad/profanity` list is written in a non-Latin script.
 * Sqids matches only characters its alphabet can spell, so these lists
 * contribute few or no usable words, and `--language` warns about them instead
 * of failing silently.
 */
export const SQID_NON_LATIN_LANGUAGES: ReadonlySet<SqidLanguage> = new Set(['ar', 'hi', 'ja', 'ko', 'ru', 'zh'])
