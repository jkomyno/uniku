# Contributing to uniku

Thanks for your interest in contributing to uniku.

## Prerequisites

- [mise](https://mise.jdx.dev/) for the runtime versions pinned in `mise.toml`
- pnpm via Corepack, pinned by `package.json`

## Getting Started

```bash
# Clone the repository
git clone https://github.com/jkomyno/uniku.git
cd uniku

# Install dependencies
mise install
corepack enable
pnpm install

# Build all packages
pnpm build
```

## Development Workflow

### Building

```bash
# Build all packages
pnpm build

# Build with watch mode
pnpm build:watch
```

### Testing

Tests are organized by type in `__tests__/` directories:

```bash
# Run all tests
pnpm test

# Run unit tests only
pnpm test:unit

# Run integration tests (compatibility with npm packages)
pnpm test:integration

# Run E2E tests
pnpm test:e2e

# Run Cloudflare Workers E2E tests specifically
pnpm test:e2e:cloudflare
```

CI resolves its runtime versions from `mise.toml`. The package test suite runs on
the pinned Node.js LTS and previous LTS versions and the exact supported Node.js 22.12.0 minimum without
invoking pnpm under the older runtime. The pinned Bun and Deno versions
exercise the library runtime smokes. Add package-local `test:unit` or
`test:integration` scripts to `scripts/ci-node-matrix-tests.sh` when new
packages need Node.js matrix coverage.

### Benchmarks

```bash
# Benchmarks measure the built package, so build first
pnpm build

# Run all benchmarks
pnpm bench

# Run compatibility benchmarks vs npm alternatives on Node.js
pnpm bench:compat

# Run them on Bun
UNIKU_BENCH_RUNTIME=bun pnpm --filter uniku bench:compat

# Generate benchmark summary (requires Bun)
pnpm bench:summary
```

Pull request CI does not run the npm comparison. It compares uniku's own rows
with the merge base on one runner and diffs bundle sizes against it. The
[performance guide](https://jkomyno.github.io/uniku/docs/guides/performance/#reproduce-these-numbers)
lists the commands to run the same comparison locally.

### Linting

We use [oxlint](https://oxc.rs/docs/guide/usage/linter) for linting and [oxfmt](https://oxc.rs/docs/guide/usage/formatter) for formatting. The lint config also runs the vendored anti-slop rules under `tools/oxlint/`:

```bash
# Check for issues
pnpm lint:ci

# Fix issues automatically
pnpm lint
```

## Making Changes

1. Create a branch for your changes
2. Make your changes
3. Add tests for new functionality
4. Run `pnpm lint` and `pnpm test` to verify everything works
5. Add a changeset describing your changes:

```bash
pnpm changeset
```

This will prompt you to:
- Select which packages are affected
- Choose the semver bump type (patch/minor/major)
- Write a summary of your changes

## Pull Requests

- Keep PRs focused on a single change
- Include tests for new functionality
- Update documentation if needed
- Ensure CI passes

Preview releases are automatically created for each PR via [pkg.pr.new](https://pkg.pr.new), so reviewers can test your changes directly.

## Project Structure

```
packages/
  uniku/                 # Core ID generation library
    src/
      common/
        base32.ts        # 128-bit Base32 encoding for ULID and TypeID
        bounds.ts        # Fillers for min() and max()
        bytes.ts         # Byte manipulation (increment, timestamp writing)
        hex.ts           # Hex encoding and decoding tables
        random.ts        # Random pool shared by every generator
      uuid/
        v4.ts            # UUID v4 implementation
        v7.ts            # UUID v7 (RFC 9562, time-ordered)
        uuid.ts          # Validation and conversion for any UUID version
        common/
          uuid.ts        # UUID formatting and parsing
      ulid/
        ulid.ts          # ULID implementation
        crockford.ts     # Crockford Base32 encoding
      cuid/
        v2.ts            # CUID v2 implementation (SHA3-512 based)
      nanoid/
        nanoid.ts        # Nanoid implementation
      ksuid/
        ksuid.ts         # KSUID implementation
        base62.ts        # Base62 encoding for KSUID
    __tests__/
      unit/              # Unit tests
      integration/       # Integration tests (npm package compatibility)
      bench/             # Benchmarks
      e2e/
        runtimes/
          cloudflare/    # Cloudflare Workers E2E tests
  cli/                   # CLI tool (@uniku/cli)
    src/
      commands/          # Command definitions (generate, validate, inspect)
      domain/            # Constants, error types, shared types
      generators/        # ID generation wrappers
      inspectors/        # ID metadata extraction
      validators/        # ID validation logic
      services/          # Output and stdin services
      bin.ts             # Entry point (Bun runtime)
    __tests__/           # CLI tests
```

## Code Style

- Use TypeScript
- Keep modules small and focused
- Avoid barrel exports (index.ts re-exports) - use direct imports
- Prefer `globalThis.crypto` over `node:crypto` for runtime compatibility
