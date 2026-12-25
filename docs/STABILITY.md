# Stability contract

This document defines the compatibility promise that starts with `uniku@1.0.0`.
It also records the separate release policy for `@uniku/cli`.

## Release scope

`uniku` and `@uniku/cli` have independent version numbers and stability clocks.
The library may reach `1.0.0` while the CLI remains on `0.x`.

The `uniku@1.x` public entry points are:

- `uniku/uuid`
- `uniku/uuid/v4`
- `uniku/uuid/v5`
- `uniku/uuid/v7`
- `uniku/uuid/v8`
- `uniku/ulid`
- `uniku/typeid`
- `uniku/cuid/v2`
- `uniku/nanoid`
- `uniku/sqid`
- `uniku/ksuid`
- `uniku/objectid`
- `uniku/xid`
- `uniku/tsid`
- `uniku/errors`
- `uniku/generators`
- `uniku/package.json`

The package root remains intentionally unexported. Consumers import only the
generator or metadata module they use.

### CUID2 migration

The v1 release candidate removes the pre-1.0 `uniku/cuid2` compatibility
alias. It is not part of the v1 contract.

```ts
// Before v1
import { cuid2 } from 'uniku/cuid2'

// v1
import { cuidv2 } from 'uniku/cuid/v2'
```

After v1, deprecated APIs remain available for the rest of their current major
version and are removed only in the next major version.

### v1 release candidate contract

`uniku@0.11.0` is the latest stable release with the deprecated `secs`, `seq`, and
object-form Nanoid `size` aliases. The v1 release candidate removes them. The release
candidate exposes only the canonical v1 spellings:

- `uniku/cuid/v2` and its `cuidv2` export are the sole CUID v2 entry point and
  generator name.
- `msecs` is the sole timestamp option in `uniku/ksuid`, `uniku/objectid`, and
  `uniku/xid`. These formats truncate milliseconds to their stored
  second-precision representation.
- `counter` is the sole explicit UUID v7 counter option and is inherited by
  `uniku/typeid`.
- Nanoid's object form uses `length`; the positional `nanoid(number)` overload
  remains supported.

## Runtime support

The library is ESM-only and targets ES2023 plus the Web Crypto API.

The v1 compatibility matrix covers:

- Node.js `>=22.12.0`, tested at that exact floor, on Node.js 24 LTS, and on the
  Mise-pinned Node.js 26 LTS release;
- the Mise-pinned current stable Bun release;
- the Mise-pinned latest stable Deno 2 release;
- Cloudflare Workers;
- current stable Chromium and compatible evergreen browsers.

Other runtimes that implement the same standards may work, but are not part of
the tested compatibility promise. React Native is one of them. Its Hermes engine
has no `crypto.getRandomValues`, so an application must install a polyfill such
as `react-native-get-random-values` before it generates an ID. uniku reads
`globalThis.crypto` on first use, so the polyfill may load after uniku. Runtime support refers to the library. The
standalone CLI supports macOS x64/arm64 and Linux x64/arm64. Windows binaries
are out of scope.

## Public API behavior

Each generator keeps its standalone function-plus-methods API. Within `1.x`, a
minor or patch release will not:

- remove or rename a documented entry point, export, option, method, or
  constant;
- change a generator's primary return type or canonical string format;
- change the units of timestamps or the byte order of binary codecs;
- change the meaning of a documented error code;
- add a root barrel that makes unused generators part of an import graph.

New generators and additive methods may ship in minor releases when they keep
existing entry points isolated and tree-shakeable.

### Input boundaries

Public numeric inputs must be finite integers within the format's documented
range. This includes timestamps, counters, node IDs, lengths, and buffer
offsets. Invalid values fail with a typed `UniqueIdError`;
they are never clamped, truncated, or wrapped silently.

`fromBytes()` requires the format's exact canonical byte length. Buffer-writing
generator overloads may accept larger destination buffers, but the offset must
be a non-negative integer and the full ID must fit.

TypeID generation always produces a UUID v7. TypeID conversion and validation
accept any 128-bit value, as the TypeID specification recommends, so
`typeid.fromUuid()` can wrap a UUID v4 or v5. Only `typeid.timestamp()`
requires a UUID v7, and it throws `UUID_NOT_V7` otherwise.

Caller-owned random byte arrays and destination buffers have distinct rules:

- random input is read without mutation;
- an explicitly supplied destination buffer is mutated only inside the
  requested byte range;
- generator state is bypassed when explicit deterministic options are
  supplied. Options that set nothing, such as `{}` or `{ msecs: undefined }`,
  behave like no options.

### Errors

Public failures use `InvalidInputError`, `ParseError`, or `BufferError` from
`uniku/errors`. Their `_tag` and `code` fields are machine-readable API. Error
messages help people diagnose a failure but may be clarified in minor releases.

The class says where the fault is. A bad argument or option throws
`InvalidInputError`, a malformed ID string throws `ParseError`, and a byte array
or buffer that cannot hold an ID throws `BufferError`. A bad prefix therefore
throws `InvalidInputError` from `typeid('User')` and `ParseError` from
`typeid.toBytes('User_…')`, with the same code.

`ERROR_CODES` is the authoritative runtime catalog, and `ErrorCode` is its
derived string-literal union. Every catalogued error code is stable throughout
`1.x`. New codes may be added for new APIs or newly rejected invalid inputs.

### Monotonic state

Time-ordered generators keep module-local state where their format needs it.
The state belongs to one JavaScript isolate and may survive serverless warm
starts.

- UUID v7 and ULID preserve monotonic order when the wall clock stalls or moves
  backward.
- ObjectID keeps its process-random field and a 24-bit counter that increments on
  every call and wraps modulo 2^24, as MongoDB's ObjectID layout requires. The
  counter keeps incrementing across seconds; it is not reset per second.
- XID keeps a random per-runtime identity and a 24-bit counter with the same
  increment-and-wrap behaviour.

For both, a counter that completes a full 2^24 cycle and returns to a value emitted
in the same second, alongside the same per-process identity, yields a duplicate ID.
That is the formats' own design limit, not a state-management defect, and it
requires 2^24 IDs from one process inside one second.
- TSID keeps its node ID, clock, and counter when only `node`, `nodeBits`, or
  `epoch` is configured, including an empty options object. Its stateful calls
  share one sequence per isolate and advance virtual time on counter overflow.
  Generators from `tsid.create()` share that same sequence. An explicit `msecs`
  or `counter` bypasses it.
- UUID v7, ULID, and ObjectID bypass their default state when given explicit
  options. XID retains its shared counter unless `counter` is supplied.
- KSUID keeps no ordering state. IDs made in the same second sort randomly, as
  the format specifies.

`min(msecs)` and `max(msecs)` return the lowest and highest ID that a format can
store for a timestamp. They never read or advance generator state.

Monotonicity is process-local. It does not coordinate independent machines or
isolates.

UUID v5 is name-based and keeps no monotonic state. Its output depends only on
the name and namespace, so the same inputs give the same ID in every process
and on every runtime. String names are hashed as UTF-8 without Unicode
normalization, with each lone surrogate encoded as U+FFFD; that encoding is
part of the canonical output and will not change within `1.x`.

## Performance and bundle discipline

Performance is a product goal, not an excuse for surprising behavior.

- Default no-argument generation paths remain allocation-conscious and avoid
  validation work for values produced internally.
- Validation stays at public option, parsing, codec, and buffer boundaries.
- Each generator remains independently importable and tree-shakeable.
- Bundle-size changes are measured from built entry points and reviewed as part
  of the change that caused them.
- Compatibility fixes may trade a small amount of speed for correct behavior,
  but material regressions require measurements and an explicit rationale.

Shared-runner benchmarks are directional because host variance is unavoidable.
They report possible regressions instead of blocking a release by themselves.
Deterministic build, type, test, packed-package, runtime, and bundle checks are
release gates.

The compatibility benchmark runs uniku and each reference implementation in
fresh processes, with four repetitions split evenly between both launch
orders. Every row runs on the Node.js LTS and Bun versions pinned in
`mise.toml`, on one runner. Each sample times a calibrated batch of calls against the built entry
points. Its result is the per-row median, and the `gh-benchmarks` baselines
retain a rolling history of action-level medians for each runtime. This competitor run happens
on `main`, weekly, and on demand. Pull requests instead compare uniku's rows
against the merge base on the same runner, with four alternating repetitions per
side and runtime, and diff the bundle size of every entry point against the merge base.
Comparison uses each runner's RME and robust within-action repetition
dispersion, plus robust across-action dispersion for the rolling baseline. Cold
starts are measured separately from built entry points as both
process-to-exit and import-plus-first generation time. They are not mixed with
warmed throughput measurements.

Collision tests distinguish independent uniform domains from stateful formats.
For an IID domain, the test compares the observed duplicate-record ratio with
the occupancy expectation for its declared output space. UUID v7, TypeID, ULID,
ObjectID, TSID, and XID instead use their documented per-isolate sequence or
counter behavior as the small-timeframe oracle. These tests do not certify the
underlying CSPRNG or provide cross-process uniqueness.

## Security posture

Random generators use `globalThis.crypto`. CUID2 uses SHA3-512 from
`@noble/hashes`. The supported Node.js floor is 22.12.0, matching the minimum
Node.js 22 release supported by the test runtime. Development builds use the
Mise-pinned Node.js version.

UUID v5 uses SHA-1, as RFC 9562 requires, through a small inlined
implementation with no runtime dependency. SHA-1 is adequate for identity but
is not a security boundary: someone who controls the names can craft two that
collide. A UUID v5 is also not a secret, because anyone who knows or can guess
the name and namespace can compute it.

An identifier can provide entropy or make enumeration harder, but it does not
provide authorization. Applications must not treat possession of an ID as
permission to access a resource.

Production dependency audits must report no known high or critical
vulnerabilities at release time. Published npm packages use provenance
attestations, and standalone CLI archives publish checksums.

## v1 release gates

`uniku@1.0.0` is ready only when:

1. every public entry point passes unit, integration, and packed-package smoke
   tests;
2. Node, Bun, Deno, Cloudflare Workers, and Chromium runtime checks pass;
3. generated declarations pass `publint` and Are the Types Wrong;
4. documented input-boundary and error-code contracts are covered by tests;
5. bundle summaries match the published documentation;
6. the release candidate completes its soak period without an unresolved
   correctness or publication defect;
7. the release commit and npm provenance can be traced to a green required CI
   run.

Patch releases fix compatible defects. Minor releases add compatible APIs.
Breaking changes wait for the next major version.
