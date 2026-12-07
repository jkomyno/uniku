import { URL_ALPHABET } from 'uniku/nanoid'

/**
 * What each identifier can guarantee, written as its bit budget.
 *
 * Nothing here is copy. Each entry states how many bits the generator spends and
 * on what; character length, storage size, timestamp precision, creation order,
 * monotonicity, and collision space are derived in `summarize`. Adding a format
 * means adding one `describeBudget` case.
 *
 * This is the only place the docs state a format's numbers. The picker renders
 * them and `id-formats.test.ts` holds them against real generator output.
 */

export type FormatKey =
  | 'uuidv4'
  | 'uuidv7'
  | 'ulid'
  | 'typeid'
  | 'cuid2'
  | 'nanoid'
  | 'ksuid'
  | 'objectid'
  | 'tsid'
  | 'xid'

/** Every generator uniku publishes, in the order the picker compares them. */
export const FORMAT_KEYS = [
  'uuidv4',
  'uuidv7',
  'ulid',
  'typeid',
  'cuid2',
  'nanoid',
  'ksuid',
  'objectid',
  'tsid',
  'xid',
] as const satisfies readonly FormatKey[]

/** One slice of an identifier's bits, grouped by how it varies between IDs. */
export type BitField =
  /** A clock reading. Two IDs from different buckets cannot collide. */
  | { readonly kind: 'timestamp'; readonly bits: number; readonly widthMs: number }
  /** Fresh random bits, redrawn per ID or fixed once per runtime. */
  | { readonly kind: 'random'; readonly bits: number; readonly freshness: 'per-id' | 'per-runtime' }
  /** A value that increments inside its bucket and borrows the next bucket when it fills. */
  | { readonly kind: 'counter'; readonly bits: number }

/** The database column this format lands in without conversion. */
export type ColumnKind = 'uuid' | 'integer' | 'text'

/** How the bit budget becomes text. */
export interface Encoding {
  readonly radix: number
  /** Characters needed for the budget. Null derives them from `renderedBits`. */
  readonly digits: number | null
  /** Fixed characters wrapped around the digits, such as UUID dashes. */
  readonly extraChars: number
  /** Whether every value renders at the same width. A decimal integer does not. */
  readonly fixedWidth: boolean
}

export interface BitBudget {
  readonly fields: readonly BitField[]
  /** Width of the identifier, including bits that never vary such as a UUID version. */
  readonly renderedBits: number
  readonly encoding: Encoding
  readonly column: ColumnKind
}

export interface GenerationOptions {
  readonly typeidPrefix: string
  readonly cuid2Length: number
  readonly nanoidSize: number
  readonly nanoidAlphabet: string
}

export const DEFAULT_GENERATION_OPTIONS: GenerationOptions = {
  typeidPrefix: 'user',
  cuid2Length: 24,
  nanoidSize: 21,
  nanoidAlphabet: URL_ALPHABET,
}

export interface FormatFacts {
  readonly key: FormatKey
  readonly label: string
  readonly budget: BitBudget
  /** Bits that vary between IDs made in the same time bucket. */
  readonly collisionBits: number
  /** Bucket width of the embedded clock, or null when there is no clock. */
  readonly bucketWidthMs: number | null
  /** Whether the stored value sorts in creation order. True exactly when a clock leads. */
  readonly timeOrdered: boolean
  /** Whether IDs made inside one bucket stay in creation order. Needs a counter. */
  readonly monotonic: boolean
  readonly timestampPrecision: 'milliseconds' | 'seconds' | null
  /** Widest rendering, in characters. */
  readonly charLength: number
  readonly charLengthIsFixed: boolean
  readonly storageBytes: number
  readonly column: ColumnKind
}

const HEX = { radix: 16, digits: null, fixedWidth: true } as const
const CROCKFORD = { radix: 32, digits: null, fixedWidth: true } as const
const BASE62 = { radix: 62, digits: null, fixedWidth: true } as const

/** Count the characters a radix needs to carry `bits`. */
function digitsFor(bits: number, radix: number): number {
  return Math.ceil(bits / Math.log2(radix))
}

/** The bits a format spends, given the caller's knobs. */
export function describeBudget(key: FormatKey, options: GenerationOptions): BitBudget {
  switch (key) {
    case 'uuidv4':
      return {
        fields: [{ kind: 'random', bits: 122, freshness: 'per-id' }],
        renderedBits: 128,
        encoding: { ...HEX, extraChars: 4 },
        column: 'uuid',
      }
    case 'uuidv7':
      // 48-bit clock, a 31-bit per-millisecond sequence, then 42 random bits.
      return {
        fields: [
          { kind: 'timestamp', bits: 48, widthMs: 1 },
          { kind: 'counter', bits: 31 },
          { kind: 'random', bits: 42, freshness: 'per-id' },
        ],
        renderedBits: 128,
        encoding: { ...HEX, extraChars: 4 },
        column: 'uuid',
      }
    case 'ulid':
      // The whole 80-bit random tail increments inside one millisecond.
      return {
        fields: [
          { kind: 'timestamp', bits: 48, widthMs: 1 },
          { kind: 'counter', bits: 80 },
        ],
        renderedBits: 128,
        encoding: { ...CROCKFORD, extraChars: 0 },
        column: 'text',
      }
    case 'typeid':
      // The suffix is a UUID v7, so it carries the same fields.
      return {
        fields: [
          { kind: 'timestamp', bits: 48, widthMs: 1 },
          { kind: 'counter', bits: 31 },
          { kind: 'random', bits: 42, freshness: 'per-id' },
        ],
        renderedBits: 128,
        encoding: { ...CROCKFORD, extraChars: options.typeidPrefix.length + 1 },
        column: 'text',
      }
    case 'cuid2':
      // The first character is drawn from 26 letters, the rest from 36 alphanumerics.
      return {
        fields: [
          {
            kind: 'random',
            bits: Math.log2(26) + (options.cuid2Length - 1) * Math.log2(36),
            freshness: 'per-id',
          },
        ],
        renderedBits: 0,
        encoding: { radix: 36, digits: options.cuid2Length, extraChars: 0, fixedWidth: true },
        column: 'text',
      }
    case 'nanoid':
      return {
        fields: [
          {
            kind: 'random',
            bits: options.nanoidSize * Math.log2(options.nanoidAlphabet.length),
            freshness: 'per-id',
          },
        ],
        renderedBits: 0,
        encoding: {
          radix: options.nanoidAlphabet.length,
          digits: options.nanoidSize,
          extraChars: 0,
          fixedWidth: true,
        },
        column: 'text',
      }
    case 'ksuid':
      return {
        fields: [
          { kind: 'timestamp', bits: 32, widthMs: 1000 },
          { kind: 'random', bits: 128, freshness: 'per-id' },
        ],
        renderedBits: 160,
        encoding: { ...BASE62, extraChars: 0 },
        column: 'text',
      }
    case 'objectid':
      return {
        fields: [
          { kind: 'timestamp', bits: 32, widthMs: 1000 },
          { kind: 'random', bits: 40, freshness: 'per-runtime' },
          { kind: 'counter', bits: 24 },
        ],
        renderedBits: 96,
        encoding: { ...HEX, extraChars: 0 },
        column: 'text',
      }
    case 'tsid':
      // 42-bit clock, a 10-bit node, and a 12-bit per-millisecond counter, packed into 64 bits.
      return {
        fields: [
          { kind: 'timestamp', bits: 42, widthMs: 1 },
          { kind: 'random', bits: 10, freshness: 'per-runtime' },
          { kind: 'counter', bits: 12 },
        ],
        renderedBits: 64,
        encoding: { radix: 10, digits: null, extraChars: 0, fixedWidth: false },
        column: 'integer',
      }
    case 'xid':
      return {
        fields: [
          { kind: 'timestamp', bits: 32, widthMs: 1000 },
          { kind: 'random', bits: 40, freshness: 'per-runtime' },
          { kind: 'counter', bits: 24 },
        ],
        renderedBits: 96,
        encoding: { ...CROCKFORD, extraChars: 0 },
        column: 'text',
      }
  }
}

const LABELS = {
  uuidv4: 'UUID v4',
  uuidv7: 'UUID v7',
  ulid: 'ULID',
  typeid: 'TypeID',
  cuid2: 'CUID v2',
  nanoid: 'Nanoid',
  ksuid: 'KSUID',
  objectid: 'ObjectID',
  tsid: 'TSID',
  xid: 'XID',
} satisfies Record<FormatKey, string>

/** Read a bit budget into the numbers the picker displays. */
export function summarize(key: FormatKey, label: string, budget: BitBudget): FormatFacts {
  const clock = budget.fields.find((field) => field.kind === 'timestamp')
  const collisionBits = budget.fields
    .filter((field) => field.kind !== 'timestamp')
    .reduce((sum, field) => sum + field.bits, 0)
  const digits = budget.encoding.digits ?? digitsFor(budget.renderedBits, budget.encoding.radix)
  const bucketWidthMs = clock === undefined ? null : clock.widthMs

  return {
    key,
    label,
    budget,
    collisionBits,
    bucketWidthMs,
    timeOrdered: clock !== undefined,
    monotonic: budget.fields.some((field) => field.kind === 'counter'),
    timestampPrecision: bucketWidthMs === null ? null : bucketWidthMs < 1000 ? 'milliseconds' : 'seconds',
    charLength: digits + budget.encoding.extraChars,
    charLengthIsFixed: budget.encoding.fixedWidth,
    storageBytes: Math.ceil(budget.renderedBits / 8),
    column: budget.column,
  }
}

export function describeFormat(key: FormatKey, options: GenerationOptions): FormatFacts {
  return summarize(key, LABELS[key], describeBudget(key, options))
}

export function describeAllFormats(options: GenerationOptions): FormatFacts[] {
  return FORMAT_KEYS.map((key) => describeFormat(key, options))
}
