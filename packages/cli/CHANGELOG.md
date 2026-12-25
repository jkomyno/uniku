# @uniku/cli

## 0.10.2

### Patch Changes

- ebb06c3: Make the standalone binaries smaller to download and faster to start. Commands and output are unchanged.

## 0.10.1

### Patch Changes

- Updated dependencies [adeb6a1]
- Updated dependencies [adeb6a1]
  - uniku@0.11.0

## 0.10.0

### Minor Changes

- 4392220: Add `uniku sqid` to encode a sequence of non-negative integers as a Sqid, with `--alphabet`, `--min-length`, and a repeatable `--language` that blocks profanity from `@2toad/profanity`. The profanity package is loaded only when `--language` is given, `--count` above `1` is rejected because the encoding is deterministic, and a non-Latin language warns that its list can contribute no spellable words. `uniku validate` and `uniku inspect` now accept `--type sqid` with `--alphabet` and `--min-length`, and inspect reports the decoded numbers.
- 4392220: Remove the `uniku ulid --monotonic` flag. ULIDs are always monotonic within a millisecond, so the flag never changed the output and only rejected `--timestamp`.
- 4392220: Add `uniku uuid -v 8 --payload` to encode a 16-byte hex or base64 payload as a UUID v8, and `--timestamp` and `--counter` for UUID v7. Add `--counter` to `uniku objectid` and `uniku xid`, and `--counter` plus `--epoch` to `uniku tsid`, which starts a fixed-timestamp batch at the requested counter and rejects a counter that does not fit the counter range.

### Patch Changes

- a7eff75: Treat `--alphabet` values such as `constructor` or `toString` as literal alphabets instead of resolving them through the preset object's prototype, and reject registry responses whose `version` field is not a non-empty string during the update check.
- Updated dependencies [c2df351]
- Updated dependencies [bbdd13d]
  - uniku@0.10.0

## 0.9.1

### Patch Changes

- Updated dependencies [1e0b85f]
- Updated dependencies [128402c]
- Updated dependencies [1e0b85f]
- Updated dependencies [1e0b85f]
- Updated dependencies [1e0b85f]
  - uniku@0.9.0

## 0.9.0

### Minor Changes

- 09421e3: Require Node.js 22.12.0 or newer. Node.js 20 is no longer supported; CI covers the Node.js 22 minimum, Node.js 24 LTS, and Node.js 25.

### Patch Changes

- b223237: Validate explicitly selected ID formats before inspection and report malformed IDs as structured failures on stderr, including with --json. Use the library's stateful TSID generation for configured nodes, and retain one node identity within fixed-timestamp batches.
- Updated dependencies [09421e3]
- Updated dependencies [5b6ad76]
  - uniku@0.8.0

## 0.8.0

### Minor Changes

- 7c9c85b: Run on stable Effect 4.1.3 instead of the `4.0.0-beta.93` pin, which removes the direct `@effect/platform-node-shared` pin that worked around the `npm i -g` startup crash.

  Command-line parsing is stricter. Each of these used to be ignored and now fails with exit code 1 and the command's help:

  - a single-value flag passed twice, such as `uniku uuid -n 2 -n 3`;
  - an extra positional argument, such as `uniku uuid extra`;
  - a flag with a missing value, such as `uniku uuid -v`.

  An invalid `--log-level` value now also shows the command's help with the error.

  Negative numbers are read as flag values, so `uniku tsid --node -1` reports an invalid node instead of an unknown `-1` flag, and a negative `--count` is rejected as an invalid value. `--completions` also accepts `powershell` and `pwsh`, and parse errors are worded more plainly.

### Patch Changes

- 343f72d: Add `uniku uuid -v 5 --namespace <dns|url|oid|x500|uuid> --name <value>` for name-based UUIDs. `uniku inspect` and `uniku validate` now recognize UUID v5 IDs, which were misdetected as Nanoid, and report the UUID version a TypeID wraps instead of assuming v7. Fix the startup crash after `npm i -g @uniku/cli` (`ERR_MODULE_NOT_FOUND` for `effect/dist/process/ChildProcess.js`).
- Updated dependencies [a7ace05]
- Updated dependencies [379c872]
  - uniku@0.7.0

## 0.7.0

### Minor Changes

- 14c22e8: **Added:** unified option names across generators.

  - `uniku/uuid/v7` gains `counter` (inherited by `uniku/typeid`), matching `objectid`, `tsid`, and `xid`. The validation error code changes from `SEQUENCE_OUT_OF_RANGE` to `COUNTER_OUT_OF_RANGE`.
  - `uniku/nanoid` gains `length`, matching `uniku/cuid/v2`. The validation error code changes from `SIZE_OUT_OF_RANGE` to `LENGTH_OUT_OF_RANGE`.

  **Deprecated:** `seq` (uuid/v7) and `size` (nanoid). Both keep working unchanged until v1-rc, but combining either with its replacement throws `CONFLICTING_OPTIONS`:

  ```ts
  // Before
  uuidv7({ msecs, seq: 42 });
  nanoid({ size: 10 });
  // After
  uuidv7({ msecs, counter: 42 });
  nanoid({ length: 10 });
  ```

  `typeid` validates the inherited options at its own boundary, so timestamp, counter, and random-bytes failures all report `strategy: 'typeid'` instead of leaking `strategy: 'uuid'` through delegation.

  **Changed (`@uniku/cli`):** `uniku nanoid --size` is renamed to `--length` (alias `-l`), consistent with `uniku cuid --length`. The positional `nanoid(10)` shorthand in the library is unchanged.

- 55b9e06: **Added:** unified `msecs` timestamp option for `uniku/ksuid`, `uniku/objectid`, and `uniku/xid`. Every time-ordered generator now takes milliseconds since the Unix epoch, matching `uuid/v7`, `ulid`, `tsid`, `typeid`, and the value returned by every `.timestamp()` reader. Second-precision formats truncate sub-second precision (`Math.floor(msecs / 1000)`), so the maximum expressible timestamp gains `+999ms` of headroom.

  **Deprecated:** the `secs` option in those three generators. It keeps working unchanged until v1-rc, but passing both `msecs` and `secs` now throws `CONFLICTING_OPTIONS`. Migrate by multiplying existing values by 1000:

  ```ts
  // Before
  ksuid({ secs: 1_500_000_000 });
  // After
  ksuid({ msecs: 1_500_000_000_000 });
  ```

  **Changed (`@uniku/cli`):** `--timestamp` for `ksuid`, `objectid`, and `xid` now expects milliseconds, consistent with `ulid` and `tsid` (`uniku ksuid --timestamp 1720000000000`). This is a behavioral break for CLI invocations that passed seconds.

### Patch Changes

- Updated dependencies [a602259]
- Updated dependencies [14c22e8]
- Updated dependencies [55b9e06]
- Updated dependencies [14c22e8]
- Updated dependencies [854a45a]
  - uniku@0.5.0

## 0.6.3

### Patch Changes

- c9afba0: Refresh the npm package READMEs to foreground benchmark performance and the full ten-strategy API shared by the library and CLI.
- Updated dependencies [c9afba0]
  - uniku@0.4.3

## 0.6.2

### Patch Changes

- cc16323: Replace duplicated package README reference material with concise getting-started guidance and prominent links to the maintained documentation site.
- Updated dependencies [cc16323]
  - uniku@0.4.2

## 0.6.1

### Patch Changes

- Updated dependencies [d50c21d]
  - uniku@0.4.1

## 0.6.0

### Minor Changes

- 982d7a0: Add an rs/xid-compatible XID generator with CLI support, runtime coverage, and documentation.

### Patch Changes

- Updated dependencies [982d7a0]
  - uniku@0.4.0

## 0.5.2

### Patch Changes

- Updated dependencies [dd253f4]
  - uniku@0.3.2

## 0.5.1

### Patch Changes

- Updated dependencies [bc80313]
  - uniku@0.3.1

## 0.5.0

### Minor Changes

- 4f2ee6b: Publish a standalone Linux ARM64 CLI binary alongside the existing Linux x64/amd64 and macOS binaries. The installer now detects both `aarch64` and `arm64` Linux hosts and downloads the matching release asset.
- 16bbd47: Add TSID generation, validation, and inspection support to the CLI, including `--timestamp` (milliseconds), `--node`, and `--node-bits` flags for `generate tsid`, and a `uniku tsid` shorthand. Fixes auto-detection so 13-character TSID strings are not misclassified as CUID2 or Nanoid.

### Patch Changes

- a4d4bf5: Internal maintenance, no user-facing behavior change:

  - Derive the `IdType` type and the `--type` flag choices for `inspect` / `validate` from `uniku`'s canonical `ID_GENERATORS` list instead of three hand-maintained copies of the union. The `--type` values and their order are unchanged.
  - Switch the CUID call sites to the new `uniku/cuid/v2` import (the `--type cuid` value and `type: 'cuid'` output field are unchanged).

- Updated dependencies [c6ebcb2]
- Updated dependencies [a4d4bf5]
  - uniku@0.3.0

## 0.4.0

### Minor Changes

- 4260e04: Add MongoDB ObjectID generation, validation, and inspection support to the CLI, including a `--timestamp` flag for `generate objectid` and a `uniku objectid` shorthand. Fixes auto-detection so ObjectIDs starting with a hex letter (`a`-`f`) are no longer misclassified as CUID2.

### Patch Changes

- Updated dependencies [6937984]
- Updated dependencies [d624956]
  - uniku@0.2.0

## 0.3.0

### Minor Changes

- 9fbcb4e: Add TypeID generation, validation, and inspection support to the CLI.

### Patch Changes

- Updated dependencies [de11ff7]
- Updated dependencies [acdef71]
  - uniku@0.1.0

## 0.2.0

### Minor Changes

- 0d491a6: Package standalone CLI release archives with an internal `uniku` executable name, and document mise-based binary installs.

## 0.1.0

### Minor Changes

- 90ddc48: Port the CLI from Effect v3 to Effect v4 (pinned to the exact `effect@4.0.0-beta.93` prerelease; betas may break between releases, so the pin is deliberate). `@effect/cli` and `@effect/platform` are gone — the CLI framework now comes from `effect/unstable/cli` and platform services from `@effect/platform-bun@4.0.0-beta.93`.

  Core behavior is preserved: `--help`, `--version`/`-V`, JSON output, stdin validation, `--quiet`, and exit codes 0/1/2 all work as before, including `uniku validate -- <id>` end-of-options usage (also for IDs that start with a dash).

  New capabilities from the Effect v4 CLI engine: `-v` also prints the version at the root level, and `--completions <shell>` and `--log-level <level>` global flags are available.

  Known behavior differences from the new parser:

  - `--version` output is now `uniku v<version>` instead of the bare version number.
  - A value-taking flag passed without a value (e.g. `uniku uuid --uuid-version`) now silently falls back to the flag's default instead of erroring.
  - Negative numbers passed to numeric flags (e.g. `--count -1`) now fail with a parse error instead of being accepted silently.

### Patch Changes

- 052def6: Every command's `--help` output now ends with an EXAMPLES section showing concrete invocations, geared toward machine consumers as much as humans: pairing `--json` with `-n` to get a JSON array of IDs, piping IDs through `validate --stdin --json`, exit-code-only checks with `--quiet`, and inspecting dash-leading IDs via `--`.

## 0.0.13

### Patch Changes

- 3d49de0: Add the CLI bin shebang so npm global installs can execute `uniku` directly.
- 10caf59: Fix CLI error handling so invalid generator timestamps use friendly errors, JSON mode emits structured error output, and Effect CLI validation errors do not append `[object Object]`.
- 9e7c17f: Rename the UUID generator's long version flag to `--uuid-version` so `uniku uuid --version` remains the CLI version flag.
- 4ed2169: Harden CLI installers by creating missing install directories, keeping shell install POSIX-compatible, paginating release lookup, and applying chmod with sudo when needed.
- bfc9126: Correct published metadata by lowering the Node engine floor to Node 20.19 and documenting the CUID2 `@noble/hashes` runtime dependency in the READMEs.
- 9cd7fee: Harden the background update check by negative-caching failed fetches, reducing exit delay, scoping the temp cache per user, and rejecting unsafe prerelease strings.
- Updated dependencies [9a6a9b7]
- Updated dependencies [12ead93]
- Updated dependencies [bfc9126]
- Updated dependencies [816101a]
- Updated dependencies [4cb29cc]
- Updated dependencies [874718e]
- Updated dependencies [49d6a98]
  - uniku@0.0.13

## 0.0.12

### Patch Changes

- 7c75ebb: Add background update check.
- Updated dependencies [7c75ebb]
  - uniku@0.0.12

## 0.0.11

### Patch Changes

- e11e50a: Add CLI
- Updated dependencies [e11e50a]
  - uniku@0.0.11
