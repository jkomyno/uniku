# ID Generation Strategy Guidelines

Rules for implementing new ID generators in uniku.

## API Structure

Export a single function with attached static methods:

```typescript
export const generator = Object.assign(mainFunction, {
  toBytes: parseFunction,    // String → Uint8Array (where applicable)
  fromBytes: formatFunction, // Uint8Array → String (where applicable)
  timestamp: extractTime,    // Extract timestamp (time-ordered only)
  min: lowestAt,             // Lowest ID for a timestamp in milliseconds (time-ordered only)
  max: highestAt,            // Highest ID for a timestamp in milliseconds (time-ordered only)
  isValid: validator,        // Type guard: (id: unknown) => id is string
  NIL: '...',                // Nil/zero value constant
  MAX: '...',                // Maximum value constant
})
```

### BigInt-Primary Variant (tsid)

Every generator above returns a `string` by default and operates `toBytes`/`fromBytes`/`timestamp`/`isValid`
on that string. `tsid` is the sole departure: its primary type is `bigint`, not `string`, because its
entire value proposition is native numeric storage (e.g. a database `BIGINT` primary key), not a
string-first identifier that happens to have a byte encoding.

```typescript
export const tsid = Object.assign(tsidFn, {
  toBytes: parseFunction,    // bigint → Uint8Array (operates on the primary bigint type)
  fromBytes: formatFunction, // Uint8Array → bigint
  toString: encodeFunction,  // bigint → string (NEW: boundary conversion, absent on string-primary generators)
  fromString: decodeFunction, // string → bigint (NEW: boundary conversion)
  timestamp: extractTime,    // bigint → number (ms since epoch)
  min: lowestAt,             // (msecs, epoch?) → bigint
  max: highestAt,            // (msecs, epoch?) → bigint
  create: bindLayout,        // ({ epoch, node, nodeBits }) → generator bound to one layout
  isValid: validator,        // Type guard: (id: unknown) => id is bigint
  NIL: 0n,                   // Nil/zero value constant
  MAX: 2n ** 64n - 1n,       // Maximum value constant
})
```

`toString`/`fromString` exist only on `tsid` — they are the boundary conversions to/from the
13-character canonical Crockford Base32 string, needed specifically because the primary type is
not already a string. Every other generator's methods already operate on a string, so it never
needed a dedicated pair of conversions to and from one.

### Name-Based Variant (uuidv5)

Every generator above creates a new value on each call. `uuidv5` derives one: its output is a
pure function of a name and a namespace (RFC 9562 section 5.5, SHA-1). That changes three things.

```typescript
export const uuidv5 = Object.assign(v5, {
  namespace: bindNamespace, // (ns) => (name, buf?, offset?) => string | buf (NEW: bound deriver)
  toBytes: parseFunction,
  fromBytes: formatFunction,
  isValid: validator,
  DNS: '...',               // RFC 9562 namespace constants (NEW)
  URL: '...',
  OID: '...',
  X500: '...',
  NIL: '...',
  MAX: '...',
})
```

- **Positional inputs, no options object.** The signature is `(name, namespace, buf?, offset?)`,
  matching the `uuid` package's `v5`. The name and namespace are required inputs, not tuning
  knobs, so there is no `UuidV5Options` type and no `random`/`msecs`/`counter` fields.
- **No module state.** There is no monotonic state to keep and no `timestamp()`. Module-level
  buffers are scratch space only; they never carry information from one call to the next.
- **`namespace()` bound deriver.** `uuidv5.namespace(ns)` validates and parses the namespace once
  and returns `(name, buf?, offset?)`. It copies caller-owned namespace bytes so later mutation
  cannot change derived IDs. It holds the namespace, never past results: the library keeps no
  cache.

String names are encoded as UTF-8 without Unicode normalization. SHA-1 is a small inlined
implementation in `src/uuid/common/sha1.ts`, so the entry point stays synchronous and has no
runtime dependency.

### Custom Payload Variant (uuidv8)

`uuidv8(payload, buf?, offset?)` takes a 16-byte `Uint8Array` in UUID byte order.
It writes version 8 into the high four bits of byte 6 and the RFC variant
into the high two bits of byte 8. The caller defines the other 122 bits
and is responsible for their uniqueness properties. See [RFC 9562 §5.8](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.8).

The string form preserves the payload. The buffer form supports overlapping
source and destination views and writes exactly 16 bytes at the given offset.

### Numeric Sequence Variant (Sqids)

`sqid(numbers)` encodes an ordered sequence of non-negative safe integers.
`sqid.decode(id)` reverses the encoding, and `sqid.isValid(id)` checks that
encoding the decoded numbers reproduces the ID. `sqid.create(options)` binds
the alphabet, minimum length, and blocklist so callers can reuse them. The
default blocklist is empty. Decoding depends on the alphabet. Padding and the
blocklist affect canonical encoding.

## Function Overloads

Generators support two modes via overloads:
- **String mode** (default): `generator()` returns a string
- **Buffer mode**: `generator(options, buf, offset)` writes to provided `Uint8Array`

`uuidv5` takes `(name, namespace)` in place of `options`. `uuidv8` takes `payload`.
Sqids use the string form with `numbers` as the input.

## Options Type

Define an options type with these optional fields:

- `random?: Uint8Array` — Custom random bytes for deterministic tests
- `msecs?: number` — Custom timestamp in milliseconds since the Unix epoch (time-ordered
  generators). Second-precision formats (ksuid, objectid, xid) truncate sub-second
  precision via `Math.floor(msecs / 1000)`; their pre-v1 `secs` aliases are deprecated
  and tracked for removal at v1-rc (see `docs/STABILITY.md`).
- `counter?: number` — Counter value (uuidv7, objectid, tsid, xid). uuidv7's pre-v1
  `seq` alias is deprecated and tracked for removal at v1-rc.

## Monotonic State (Time-Ordered Generators)

For monotonic IDs (uuidv7, ulid, and typeid, which delegates to uuidv7):

- Maintain module-level state tracking last timestamp and sequence/random
- Document that state persists in serverless warm starts
- When same millisecond: increment sequence or random portion
- When new millisecond: reset with fresh random

`ksuid` keeps no state: it orders by second, and IDs within a second sort randomly.

Add every new state machine to `__tests__/unit/monotonic-state.test.ts`, which replays random
clock histories against a reference model.

### Always-Incrementing Counter Variant (objectid)

`objectid` documents a second state-machine shape, distinct from the reset-on-new-timestamp
pattern above:

- Maintain module-level state for a per-process random value and a counter, tracked
  independently of the timestamp
- On every no-option call: read the current timestamp fresh, then increment the counter —
  regardless of whether the timestamp changed since the last call
- The counter never resets when the timestamp advances; it climbs monotonically for the
  lifetime of the module (including across serverless warm starts) and only wraps when it
  overflows its bit width
- This is intentional anti-collision behavior mandated by the MongoDB ObjectID spec, not a
  bug: unlike ulid/uuidv7's per-timestamp sequence, objectid's counter is not "reset with
  fresh random" on a new timestamp

### Hybrid Persistent-Node + Per-Millisecond-Reset Counter Variant (tsid)

`tsid` documents a third state-machine shape, which is a genuine hybrid of the two patterns
above rather than a repeat of either one:

- Maintain module-level state `{ node: number | undefined, msecs: number, counter: number }`.
- **Node ID — persistent, lazily-random (like objectid's persisted random bytes):** `node` is
  initialized once, on the first no-option call, to a random value within its bit range, and then
  reused for the lifetime of the module (including across serverless warm starts). Unlike
  objectid's random bytes, `node` is a plain JS number, so no buffer-aliasing copy-safety concern
  applies.
- **Counter — reset on new timestamp (like ulid/uuidv7's sequence):** on every no-option call, read
  `Date.now()` fresh; if it has advanced past `state.msecs`, treat it as a new millisecond
  (`state.msecs = now`, `state.counter` reseeded to a fresh random value). Otherwise increment
  `state.counter` by 1 within the same millisecond — the opposite of objectid's counter, which
  never resets regardless of timestamp changes.
- **Clock-drift-ahead overflow (novel to tsid):** if incrementing `state.counter` overflows its bit
  width within a single real millisecond, advance the internal virtual `state.msecs` ahead of
  wall-clock time by 1ms and reset `state.counter` to 0, rather than throwing. This is necessary
  because the counter's bit width (12 bits by default, 4096 values/ms) is a realistic throughput
  ceiling, unlike ULID's 80-bit random field which effectively never overflows.
- **Configuration keeps the state:** `epoch`, `node`, and `nodeBits` shape the packed value, but
  calls that set only those still advance the shared sequence. So do generators from
  `tsid.create()`. Passing `msecs` or `counter` computes the value without reading or mutating
  `state`.

## Random Byte Handling

- Use `globalThis.crypto.getRandomValues()` for portability
- Draw from the shared 4 KB pool in `src/common/random.ts`. `reserveRandom(count)` returns an
  offset into `pool`. Use those bytes before any other call can refill the pool. Use
  `randomBytes(count)` when the bytes must outlive the call
- Never read `globalThis.crypto` at import time. A polyfill may install it later

## String Building

Build the whole ID with one `String.fromCharCode` call. V8 defers `+=` concatenation and pays for
it when the ID is first read, so a benchmark that never reads the result hides the cost. A slice of
a larger pre-rendered string is fast but keeps that whole string in memory for as long as the ID.

## Validation

Implement `isValid` as a type guard with regex validation:

```typescript
function isValid(id: unknown): id is string {
  return typeof id === 'string' && REGEX.test(id)
}
```

## Errors

Throw `InvalidInputError`, `ParseError`, or `BufferError` from `uniku/errors`.
Error codes are strategy-agnostic and shared across generators. Pass the
generator's `IdGenerator` name via the options bag so callers can attribute the
failure:

```typescript
throw new InvalidInputError('TIMESTAMP_OUT_OF_RANGE', 'Timestamp must be ...', { strategy: 'ulid' })
```

Never introduce strategy-prefixed codes (e.g. `ULID_TIMESTAMP_OUT_OF_RANGE`) —
attribution belongs in `strategy`, not in the code. The `_tag` class discriminant
separates caller-input failures (`InvalidInputError`) from ID-string parse
failures (`ParseError`); the same code may appear under both tags.

`ERROR_CODES` in `src/errors.ts` is the only source of truth for supported
codes, and every public error constructor accepts its derived `ErrorCode`
union. Reuse an existing code when its meaning matches. When a genuinely new
failure needs a code, update the catalog, the public
`apps/docs/content/docs/reference/errors.mdx` table, and its contract tests in
the same change.

A code used by exactly one generator (e.g. `UUID_NOT_V7`) still omits the
strategy prefix — `strategy` carries the attribution.

## Entry Point

Each generator has its own entry point (no barrel exports):
- `uniku/uuid/v4`, `uniku/uuid/v5`, `uniku/uuid/v7`, `uniku/ulid`, etc.

Register a new entry point in `scripts/entrypoints.mjs` and in both export maps of `package.json`.

Versioned generators use a versioned subpath: `uniku/uuid/v4`, `uniku/uuid/v5`, `uniku/uuid/v7`, `uniku/uuid/v8`, and
`uniku/cuid/v2` (the canonical CUID2 entry point). `uniku/cuid2` is a deprecated
alias for `uniku/cuid/v2` — it still works but should not be used in new code.

Three entry points that generate nothing follow the same standalone-module convention:
- `uniku/uuid` — validation, version lookup, and byte conversion for UUIDs of any version.
- `uniku/errors` — the shared error classes.
- `uniku/generators` — `ID_GENERATORS` (the canonical ordered list of supported ID generators) and its derived `IdGenerator` union.

## Testing

- Mock `Date.now()` for deterministic timestamp tests
- Use `random` option for deterministic output
- Cross-validate with reference npm packages in integration tests
