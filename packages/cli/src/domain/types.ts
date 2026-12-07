import { ID_GENERATORS as LIBRARY_ID_GENERATORS } from 'uniku/generators'

/**
 * ID types supported by the CLI, which is every generator the library ships.
 *
 * Sqids are the one type that does not describe itself. A Sqid string decodes
 * only with the same alphabet and minimum length that produced it, so
 * `validate` and `inspect` need `--type sqid` plus those options, and
 * auto-detection never guesses `sqid`.
 */
export const ID_GENERATORS = LIBRARY_ID_GENERATORS

/**
 * ID types supported by the CLI.
 */
export type IdType = (typeof ID_GENERATORS)[number]

/**
 * Sqid encoder configuration accepted by `validate` and `inspect`.
 */
export type SqidConfig = {
  readonly alphabet?: string
  readonly minLength?: number
}

/**
 * Result of validating a single ID.
 */
export type ValidationResult = {
  readonly id: string
  readonly valid: boolean
  readonly type?: IdType
  readonly version?: number
  readonly error?: string
}

/**
 * Result of inspecting a single ID.
 */
export type InspectResult = {
  readonly id: string
  readonly type: IdType
  readonly version?: number
  readonly timestamp?: string
  readonly timestamp_ms?: number
  readonly prefix?: string
  readonly suffix?: string
  readonly random?: string
  /** Decoded Sqid tuple. */
  readonly numbers?: ReadonlyArray<number>
  readonly note?: string
}
