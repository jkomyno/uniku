import { ID_GENERATORS as LIBRARY_ID_GENERATORS } from 'uniku/generators'

export const ID_GENERATORS = LIBRARY_ID_GENERATORS.filter((type) => type !== 'sqid')

/**
 * ID types supported by the CLI.
 */
export type IdType = (typeof ID_GENERATORS)[number]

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
  readonly note?: string
}
