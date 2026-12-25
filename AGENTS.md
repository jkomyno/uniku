# AGENTS.md

A TypeScript library providing multiple unique ID generation strategies (UUID v4/v5/v7/v8, ULID, TypeID, CUID2, Nanoid, Sqids, KSUID, ObjectID, XID, TSID) that works across all JavaScript runtimes.

## Commands

```bash
pnpm install        # Install dependencies
pnpm build          # Build all packages
pnpm test           # Run all tests (except e2e)
pnpm test:e2e       # Run all e2e tests (e.g., on Cloudflare Workers)
pnpm test:unit      # Unit tests only
pnpm typecheck      # TypeScript type checking
pnpm lint:fix       # Fix lint issues
pnpm examples:check # Typecheck and run the docs integration examples
pnpm bench:summary  # Run benchmarks to compare uniku to other npm packages, displays summary table
pnpm --filter uniku bench:cold-start # Report fresh-process cold-start timing for every generator
pnpm bundle:summary # Run bundle size analysis, displays summary table
pnpm changeset      # Create changeset for versioning
```

## Architecture

- **Monorepo**: pnpm workspaces + Turborepo
- **Toolchain**: `mise.toml` is the canonical runtime version source; shared CI setup reads its Node.js, Bun, Deno, and compatibility pins, while compatibility jobs may switch runtimes after dependency installation
- **Lint and format**: oxlint (`.oxlintrc.json`) runs the anti-slop and no-slop plugins vendored under `tools/oxlint/`; oxfmt (`.oxfmtrc.json`) formats. Keep the vendored `anti-slop` sources unchanged. Fix findings in code, and add an override only for a directory-level contract, with a comment stating it
- **Published packages**: `packages/uniku` (ID generators) and `packages/cli` (the `uniku` command)
- **Registry codemods**: `codemods/v1` is a private workspace published only through its separately tagged Codemod Registry workflow. CI verifies its unit, consumer migration, and exact-output fixture tests with `pnpm --filter @jkomyno/uniku-v1 test`, plus `pnpm --filter @jkomyno/uniku-v1 workflow:validate`.
- **CLI binaries**: `packages/cli/scripts/build-binary.ts` compiles ahead of time with Bun, for the current platform only, and leaves out runtime parts the CLI never calls. `smoke-binary.ts` compares the packaged binary with the source. Pull request CI and Release run both on one runner per platform through `.github/workflows/cli-binaries.yaml`
- **Release scope**: Changesets versions and tags only the published packages; keep private workspaces such as `examples` and the Cloudflare E2E workspace out of generated versions, tags, and changelogs
- **Runnable docs examples**: `examples` contains Bun tests for the typechecked Hono, Drizzle v1, and Effect v4 examples rendered by the docs site
- **Docs picker widget**: `apps/docs/src/lib/id-formats.ts` is the only statement of what each format spends, as bit budgets that derive length, storage, creation order, and collision space. `id-collision.ts` turns a workload into odds through knotkit's Poisson survival probability, and `id-picker.ts` ranks formats against it. The docs app is the only private workspace that imports `uniku` at runtime; keep its claims inside that registry and hold them with `apps/docs/src/**/*.test.ts` (`pnpm --filter @uniku/docs test:unit`)
- **E2E workspace**: Cloudflare Workers tests live under `packages/uniku/__tests__/e2e/runtimes/cloudflare`
- **Entry points**: Separate library imports per generator (`uniku/uuid/v7`, `uniku/ulid`, etc.) — no barrel exports
- **Runtime**: Uses Web Crypto API (`globalThis.crypto`) for universal compatibility

## Guidance Hierarchy

`AGENTS.md` is the canonical repo-wide AI guidance file. `CLAUDE.md` is a symlink to this file so Claude Code reads the same instructions without duplicating them.

Before editing, read this file plus any closer `AGENTS.md` that owns the paths you will touch. Keep guidance concise and operational: update it when a change affects durable structure, contracts, workflows, verification, or generated artifacts.

Current child guidance:

| Path                                                   | Scope                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------ |
| [`.agents/skills/AGENTS.md`](.agents/skills/AGENTS.md) | Local agent skills, references, scripts, and source pointers |
| [`packages/uniku/AGENTS.md`](packages/uniku/AGENTS.md) | Published ID generation package implementation               |

## Key Concepts

- **Monotonic IDs** (uuidv7, ulid, typeid, tsid): Module-level state keeps IDs increasing when the clock stalls or moves back. objectid and xid keep a wrapping counter instead, and ksuid keeps no state. `__tests__/unit/monotonic-state.test.ts` replays each state machine against a reference model
- **Random byte pooling**: Every generator draws from one 4 KB pool in `src/common/random.ts`. Read `pool` at the offset `reserveRandom()` returns, and use it before anything else can refill the pool
- **String building**: Build an ID with one `String.fromCharCode` call. V8 defers `+=` concatenation and pays for it when the ID is first read, and a slice of a larger string keeps that string in memory
- **Tree-shakeable**: Each generator is a separate entry point
- **Effect CLI**: `packages/cli` uses Effect 4.1 (`effect@4.1.x`, every Effect package pinned to the same exact version — no `^` ranges). Each command lives in `src/commands/<name>/` as a `<name>.cmd.ts` definition plus a `<name>.handler.ts`; a group's subcommands live in `<group>/<sub>/<group>.<sub>.*.ts`. Read `.agents/skills/effect-v4` before any Effect work in the CLI; verify APIs against `repos/effect` (checked out at the matching `effect@` tag) and the installed pin. Never use Effect v3 packages (`@effect/cli`, `@effect/platform`) — they have no v4 equivalents.

## Local Agent Skills

Repo-local skills live under `.agents/skills`:

- `typescript`: strict TypeScript, declaration emit, package boundaries, and CLI Effect interop.
- `testing`: Vitest, CLI tests, integration tests, Cloudflare e2e tests, and Effect v4 CLI tests.
- `effect-v4`: source-grounded Effect 4.1 guidance for the CLI (conventions, `effect/cli` surface and command layout, upgrade workflow).

`repos/effect` is a read-only submodule clone of <https://github.com/Effect-TS/effect> for Effect v4 source lookup. If it is missing, run `git submodule update --init repos/effect`. Never import from or edit `repos/**`; use installed package dependencies in source code.

## Testing

- Unit tests validate generator output and edge cases
- Integration tests cross-validate with npm reference packages
- E2E tests run in Cloudflare Workers environment
- Vitest 5 is the default (`catalog:`). Only the Cloudflare e2e workspace uses the `vitest4` catalog in `pnpm-workspace.yaml`, because `@cloudflare/vitest-pool-workers` requires Vitest 4
- Both benchmark jobs measure every row on the `node` and `bun` versions pinned under `[tools]` in `mise.toml`, the same ones that tests use, on one runner, and `bench-runtimes.ts` prints the Bun versus Node.js table. `UNIKU_BENCH_RUNTIME=bun` selects Bun for a local `bench:compat`.
- The competitor benchmark job (push to `main`, weekly schedule, manual dispatch) runs each implementation in a fresh process, alternates balanced launch orders across four repetitions, aggregates per-row medians into the job summary, and updates the rolling `baseline-node.json` and `baseline-bun.json` on `gh-benchmarks` only from `main`.
- The pull request benchmark job is a same-runner A/B: `scripts/bench-ab.ts` runs only uniku's compat rows in the PR head and a merge-base worktree, alternating order over four repetitions per side and runtime, and `bench-compare.ts` compares the medians. The job copies the head's `harness.ts` into the merge base, so both sides measure the same way. The PR comment also diffs `bundle-summary.ts` sizes against the merge base and reports head cold starts. Regressions warn and never fail the PR.
- Benchmarks use the Vitest 5 `bench` fixture in the `benchmarks (bench)` project. They import the built package (`uniku/*`) through plain Node imports, so run `pnpm build` first, and they time calls in calibrated batches through `__tests__/bench/harness.ts`

## Package Guidelines

See `packages/uniku/AGENTS.md` for implementation conventions.
