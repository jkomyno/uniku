import{r as e}from"./rolldown-runtime-QTnfLwEv.js";import{t}from"./jsx-runtime-By8HlURe.js";var n=e(t()),r={title:`Performance and bundle size`,description:`Recorded generation benchmarks, measurement methodology, and the bundle cost of each import.`,icon:`Gauge`},i=`

Generation speed is a design constraint in uniku, so the numbers are published
rather than asserted. Results depend on the format: in this snapshot, Nanoid 6 and
BSON ObjectID generate faster than uniku, while the other measured formats favor
uniku. Application performance still depends on where and how IDs are created.

Treat every ratio on this page as an order of magnitude, not a guarantee. Read
[how to read these numbers](#how-to-read-these-numbers) before quoting one.

**This snapshot predates \`uniku@0.11.0\`.** That release replaced the string
encoders and the random pooling, and the benchmark now reads every ID it times.
The ratios below describe the older code until a new CI run replaces them.

## Generation speed [#generation-speed]

The ratios below come from a [four-repetition CI run](https://github.com/jkomyno/uniku/actions/runs/44526064575)
on November 19, 2026 (UTC), on Node.js \`25.9.0\` and a GitHub-hosted
\`ubuntu-latest\` runner (Ubuntu 26.04 image). Each ratio divides uniku's median
throughput by the reference package's median throughput, and values above 1 favor
uniku. The percentage next to each ratio is its spread across the run's four
repetitions, as \`bench-summary\` prints it in the \`Spread\` column.

| Generator               | Reference                    | uniku / reference | What the row actually compares                                                  |
| ----------------------- | ---------------------------- | ----------------: | ------------------------------------------------------------------------------- |
| UUID v4                 | \`uuid@14.0.3\`                |       1.3× (±15%) | The same native call behind two wrappers in this snapshot (see below)           |
| UUID v5 (short name)    | \`uuid@14.0.3\`                |        4.9× (±4%) | SHA-1 over a 15-byte name                                                       |
| UUID v5 (256-char name) | \`uuid@14.0.3\`                |        2.3× (±4%) | SHA-1 over a 256-byte name                                                      |
| UUID v7                 | \`uuid@14.0.3\`                |        7.2× (±3%) | Both encode timestamp, counter, and random tail                                 |
| ULID                    | \`ulid@3.0.2\`                 |        183× (±7%) | Different random-draw strategy on both sides (see below)                        |
| TypeID                  | \`typeid-js@1.2.0\`            |        4.2× (±4%) | uniku returns a string; the reference builds an object, then calls \`toString()\` |
| Nanoid (21 chars)       | \`nanoid@6.0.2\`               |       0.39× (±1%) | Both draw from a pooled random source                                           |
| Nanoid (10 chars)       | \`nanoid@6.0.2\`               |       0.44× (±1%) | Same, with a shorter output                                                     |
| CUID2                   | \`@paralleldrive/cuid2@3.3.0\` |        6.9× (±1%) | SHA3-512 over time, salt, counter, and fingerprint                              |
| KSUID                   | \`@owpz/ksuid@25.7.21\`        |        1.7× (±2%) | uniku returns a string; the reference builds a KSUID object                     |
| ObjectID                | \`bson@7.3.4\`                 |       0.92× (±3%) | Both cache the process-random field and increment a 24-bit counter              |
| TSID                    | \`tsid-ts@0.0.9\`              |        2.0× (±3%) | uniku returns a \`bigint\`; the reference builds a TSID object                    |
| XID                     | \`nexid@2.1.0\`                |        1.8× (±2%) | Both encode seconds, identity, and a 24-bit counter                             |

## How to read these numbers [#how-to-read-these-numbers]

**They are not reproducible to the digit.** Across the four repetitions of the
linked run, the UUID v4 ratio spread by ±15%, almost all of it on the \`uuid\` side,
and the ULID ratio by ±7%. Every other row stayed within about ±4%. That spread
describes one runner in one run. It does not show how far the ratios move between
runners or machines, which is why the table rounds each ratio instead of quoting
the raw medians.

A note on provenance: every figure in the table comes from the linked CI run,
which is published and auditable, and its aggregate is the first entry in the
rolling baseline. No figure comes from an unpublished local run. Re-running the
commands below on your own hardware is the only way to get a number that applies
to your hardware, so treat the table as a shape, not a scoreboard.

**The UUID v4 row compares two wrappers, not two algorithms.** In this snapshot
both sides end in \`crypto.randomUUID\`, so the row measures wrapper overhead. It is
also the row with the widest spread across the run's repetitions (±15%). Since
\`0.11.0\`, uniku builds UUID v4 from its own random pool instead. That is
faster on Node.js and slower on Bun, whose native \`crypto.randomUUID\` is quick.

**Three rows are not like-for-like on work done.** The TypeID, KSUID, and TSID rows
compare uniku returning its primary value directly against a reference that
allocates an object first. That gap is real for callers, but it measures API shape
as much as encoding speed.

**The ULID row measures two different random-draw strategies.** \`ulid@3.0.2\` runs
\`detectPRNG()\` — feature detection plus \`detectRoot()\` — on every \`ulid()\` call,
draws its 16 random characters through 16 separate
\`getRandomValues(new Uint8Array(1))\` calls, and builds the string by prepending.
uniku draws 10 bytes once per millisecond and increments the existing 80-bit tail
for every further call in that millisecond, so most iterations of a tight
benchmark loop perform no random draw at all. Both behaviours are deliberate, and
both are part of the ratio; describing only the reference's overhead would leave
the largest number on this page under-qualified.

**Everything in this table is one engine.** These are Node.js numbers on V8, and
several hot paths are unrolled for it. CI now measures the same rows on Bun too,
and each run prints a Bun versus Node.js table. Deno and browser engines are
covered by the correctness matrix, not by these measurements.

## Methodology [#methodology]

The [compatibility benchmark](https://github.com/jkomyno/uniku/blob/main/packages/uniku/__tests__/bench/compat.bench.ts)
runs each implementation in a fresh process, so neither side inherits the other's
warmed JIT state or shared buffers. CI runs it on the Node.js LTS and Bun versions
pinned in [\`mise.toml\`](https://github.com/jkomyno/uniku/blob/main/mise.toml), on
one runner, in two ways.

The competitor run compares uniku with the reference packages. It runs on every
push to \`main\` that touches the measured code, once a week, and on demand. It
balances both launch orders across four repetitions, reports the per-row median
in the job summary, and adds that median to each runtime's rolling baseline on the
\`gh-benchmarks\` branch.

The pull request run compares the change with its merge base. It builds both
checkouts on the same runner and runs only uniku's rows, alternating which
checkout goes first across four repetitions per side and runtime. Both sides use the
pull request's timing harness. The comment on the pull
request compares the per-row medians of both sides. Measuring both sides on one
runner removes the host-to-host variance that a comparison against a stored
baseline would carry. The same comment lists the gzipped size of every entry
point in both checkouts. Bundle sizes are deterministic, so any change there
comes from the pull request. It also reports cold starts for the head build.

Both sides import built packages through plain Node imports, so uniku is measured
as it ships. Each sample times a batch of calls sized to last about 50 µs and
records the mean time per call. The fastest rows take tens of nanoseconds per
call, close to the timer's resolution, so timing one call at a time would mostly
measure the timer and the harness.

The harness reads one character of every ID. V8 defers string concatenation until
something reads the string, so a benchmark that ignores its IDs reports a
concatenating generator as faster than callers find it.

The Sqids compatibility rows use the same 560-word blocklist from \`sqids@0.3.0\`
in both implementations. They reuse the configured encoders across iterations.
Encoding and canonical validation include blocklist matching.

\`bench-results.ts\` carries the statistics:

* Dispersion uses the median absolute deviation scaled by 1.4826 rather than a
  standard deviation, so one noisy runner does not dominate.
* \`withinActionRme\` describes spread across repetitions in one CI action, and
  \`crossActionRme\` describes spread across historical actions.
* A regression must exceed \`max(configured threshold, 2 × combined dispersion)\`
  before it is reported, and reference-side rows never gate a change.
* \`bench-summary\` prints the combined dispersion for the ratio as a \`Spread\`
  column, and labels a row \`parity (within spread)\` when its deviation from 1× is
  smaller than that spread.

Shared-runner benchmarks stay directional. They report possible regressions
instead of blocking a release, and the deterministic build, type, test,
packed-package, runtime, and bundle checks are the actual gates.

Recorded results live in [the CI run](https://github.com/jkomyno/uniku/actions/runs/44526064575),
and the [rolling baselines](https://github.com/jkomyno/uniku/tree/gh-benchmarks)
track later runs.

## Bundle size [#bundle-size]

Every entry point is independently importable and tree-shakeable: importing
\`uniku/ulid\` does not pull in the UUID, TypeID, or KSUID code. Sizes below were
remeasured from the current source with \`tsdown@0.22.3\`, minification, and gzip
level 9:

| Import             | Minified + gzipped |
| ------------------ | -----------------: |
| \`uniku/uuid\`       |           \\~1.1 KB |
| \`uniku/uuid/v4\`    |           \\~1.4 KB |
| \`uniku/uuid/v5\`    |           \\~1.9 KB |
| \`uniku/uuid/v7\`    |           \\~2.0 KB |
| \`uniku/uuid/v8\`    |           \\~1.3 KB |
| \`uniku/ulid\`       |           \\~2.0 KB |
| \`uniku/typeid\`     |           \\~3.2 KB |
| \`uniku/cuid/v2\`    |           \\~1006 B |
| \`uniku/nanoid\`     |           \\~1.6 KB |
| \`uniku/sqid\`       |           \\~1.8 KB |
| \`uniku/ksuid\`      |           \\~1.7 KB |
| \`uniku/objectid\`   |           \\~1.7 KB |
| \`uniku/tsid\`       |           \\~1.7 KB |
| \`uniku/xid\`        |           \\~2.1 KB |
| \`uniku/errors\`     |            \\~443 B |
| \`uniku/generators\` |            \\~104 B |

These numbers are reproducible byte-for-byte with \`pnpm bundle:summary\`.

The CUID v2 entry point imports SHA3-512 from \`@noble/hashes\`, uniku's one runtime
dependency; the size above excludes that external dependency's own weight. The
UUID v5 entry point inlines its SHA-1, so its size includes the whole hash and it
has no runtime dependency.

## Reproduce these numbers [#reproduce-these-numbers]

Run the benchmark and bundle-size tooling from the repository root:

\`\`\`sh
pnpm build
pnpm --filter uniku bench:compat
pnpm bench:summary
pnpm bundle:summary
pnpm --filter uniku bench:cold-start
\`\`\`

\`bench:compat\` runs uniku and the reference packages in separate processes. It
uses Node.js unless you set \`UNIKU_BENCH_RUNTIME=bun\`, and
\`bench:summary\` reads those results and prints a comparison table. CI repeats the
compatibility run four times with balanced launch orders, which is what populates
the \`Spread\` column. \`bundle:summary\` builds each entry point and reports its
minified, gzipped size. \`bench:cold-start\` measures fresh-process startup
separately from warmed generation throughput.

To compare a branch with its merge base the way pull request CI does, build both
checkouts and run the A/B script from the branch:

\`\`\`sh
git worktree add --detach ../uniku-base "$(git merge-base HEAD origin/main)"
(cd ../uniku-base && pnpm install --frozen-lockfile --filter uniku && pnpm --filter uniku build)
pnpm --filter uniku build
cd packages/uniku
bun scripts/bench-ab.ts ../../../uniku-base/packages/uniku /tmp/uniku-bench-ab
bun scripts/bench-compare.ts /tmp/uniku-bench-ab/base-node.json /tmp/uniku-bench-ab/head-node.json
bun scripts/bench-compare.ts /tmp/uniku-bench-ab/base-bun.json /tmp/uniku-bench-ab/head-bun.json
bun scripts/bench-runtimes.ts /tmp/uniku-bench-ab/head-node.json /tmp/uniku-bench-ab/head-bun.json
bun scripts/bundle-summary.ts --root ../../../uniku-base/packages/uniku --json /tmp/uniku-bench-ab/bundle-base.json
bun scripts/bundle-summary.ts --baseline /tmp/uniku-bench-ab/bundle-base.json
\`\`\`

\`bench-ab.ts\` runs four repetitions per side, which takes several minutes. Set
\`UNIKU_BENCH_AB_REPETITIONS\` to run fewer. Remove the worktree with
\`git worktree remove ../uniku-base\` when you are done.
`,a={contents:[{heading:void 0,content:`Generation speed is a design constraint in uniku, so the numbers are published
rather than asserted. Results depend on the format: in this snapshot, Nanoid 6 and
BSON ObjectID generate faster than uniku, while the other measured formats favor
uniku. Application performance still depends on where and how IDs are created.`},{heading:void 0,content:`Treat every ratio on this page as an order of magnitude, not a guarantee. Read
how to read these numbers before quoting one.`},{heading:void 0,content:`**This snapshot predates \`uniku@0.11.0\`.** That release replaced the string
encoders and the random pooling, and the benchmark now reads every ID it times.
The ratios below describe the older code until a new CI run replaces them.`},{heading:`generation-speed`,content:"The ratios below come from a four-repetition CI run\non November 19, 2026 (UTC), on Node.js `25.9.0` and a GitHub-hosted\n`ubuntu-latest` runner (Ubuntu 26.04 image). Each ratio divides uniku's median\nthroughput by the reference package's median throughput, and values above 1 favor\nuniku. The percentage next to each ratio is its spread across the run's four\nrepetitions, as `bench-summary` prints it in the `Spread` column."},{heading:`generation-speed`,content:`Generator`},{heading:`generation-speed`,content:`Reference`},{heading:`generation-speed`,content:`uniku / reference`},{heading:`generation-speed`,content:`What the row actually compares`},{heading:`generation-speed`,content:`UUID v4`},{heading:`generation-speed`,content:"`uuid@14.0.3`"},{heading:`generation-speed`,content:`1.3× (±15%)`},{heading:`generation-speed`,content:`The same native call behind two wrappers in this snapshot (see below)`},{heading:`generation-speed`,content:`UUID v5 (short name)`},{heading:`generation-speed`,content:"`uuid@14.0.3`"},{heading:`generation-speed`,content:`4.9× (±4%)`},{heading:`generation-speed`,content:`SHA-1 over a 15-byte name`},{heading:`generation-speed`,content:`UUID v5 (256-char name)`},{heading:`generation-speed`,content:"`uuid@14.0.3`"},{heading:`generation-speed`,content:`2.3× (±4%)`},{heading:`generation-speed`,content:`SHA-1 over a 256-byte name`},{heading:`generation-speed`,content:`UUID v7`},{heading:`generation-speed`,content:"`uuid@14.0.3`"},{heading:`generation-speed`,content:`7.2× (±3%)`},{heading:`generation-speed`,content:`Both encode timestamp, counter, and random tail`},{heading:`generation-speed`,content:`ULID`},{heading:`generation-speed`,content:"`ulid@3.0.2`"},{heading:`generation-speed`,content:`183× (±7%)`},{heading:`generation-speed`,content:`Different random-draw strategy on both sides (see below)`},{heading:`generation-speed`,content:`TypeID`},{heading:`generation-speed`,content:"`typeid-js@1.2.0`"},{heading:`generation-speed`,content:`4.2× (±4%)`},{heading:`generation-speed`,content:"uniku returns a string; the reference builds an object, then calls `toString()`"},{heading:`generation-speed`,content:`Nanoid (21 chars)`},{heading:`generation-speed`,content:"`nanoid@6.0.2`"},{heading:`generation-speed`,content:`0.39× (±1%)`},{heading:`generation-speed`,content:`Both draw from a pooled random source`},{heading:`generation-speed`,content:`Nanoid (10 chars)`},{heading:`generation-speed`,content:"`nanoid@6.0.2`"},{heading:`generation-speed`,content:`0.44× (±1%)`},{heading:`generation-speed`,content:`Same, with a shorter output`},{heading:`generation-speed`,content:`CUID2`},{heading:`generation-speed`,content:"`@paralleldrive/cuid2@3.3.0`"},{heading:`generation-speed`,content:`6.9× (±1%)`},{heading:`generation-speed`,content:`SHA3-512 over time, salt, counter, and fingerprint`},{heading:`generation-speed`,content:`KSUID`},{heading:`generation-speed`,content:"`@owpz/ksuid@25.7.21`"},{heading:`generation-speed`,content:`1.7× (±2%)`},{heading:`generation-speed`,content:`uniku returns a string; the reference builds a KSUID object`},{heading:`generation-speed`,content:`ObjectID`},{heading:`generation-speed`,content:"`bson@7.3.4`"},{heading:`generation-speed`,content:`0.92× (±3%)`},{heading:`generation-speed`,content:`Both cache the process-random field and increment a 24-bit counter`},{heading:`generation-speed`,content:`TSID`},{heading:`generation-speed`,content:"`tsid-ts@0.0.9`"},{heading:`generation-speed`,content:`2.0× (±3%)`},{heading:`generation-speed`,content:"uniku returns a `bigint`; the reference builds a TSID object"},{heading:`generation-speed`,content:`XID`},{heading:`generation-speed`,content:"`nexid@2.1.0`"},{heading:`generation-speed`,content:`1.8× (±2%)`},{heading:`generation-speed`,content:`Both encode seconds, identity, and a 24-bit counter`},{heading:`how-to-read-these-numbers`,content:`**They are not reproducible to the digit.** Across the four repetitions of the
linked run, the UUID v4 ratio spread by ±15%, almost all of it on the \`uuid\` side,
and the ULID ratio by ±7%. Every other row stayed within about ±4%. That spread
describes one runner in one run. It does not show how far the ratios move between
runners or machines, which is why the table rounds each ratio instead of quoting
the raw medians.`},{heading:`how-to-read-these-numbers`,content:`A note on provenance: every figure in the table comes from the linked CI run,
which is published and auditable, and its aggregate is the first entry in the
rolling baseline. No figure comes from an unpublished local run. Re-running the
commands below on your own hardware is the only way to get a number that applies
to your hardware, so treat the table as a shape, not a scoreboard.`},{heading:`how-to-read-these-numbers`,content:"**The UUID v4 row compares two wrappers, not two algorithms.** In this snapshot\nboth sides end in `crypto.randomUUID`, so the row measures wrapper overhead. It is\nalso the row with the widest spread across the run's repetitions (±15%). Since\n`0.11.0`, uniku builds UUID v4 from its own random pool instead. That is\nfaster on Node.js and slower on Bun, whose native `crypto.randomUUID` is quick."},{heading:`how-to-read-these-numbers`,content:`**Three rows are not like-for-like on work done.** The TypeID, KSUID, and TSID rows
compare uniku returning its primary value directly against a reference that
allocates an object first. That gap is real for callers, but it measures API shape
as much as encoding speed.`},{heading:`how-to-read-these-numbers`,content:"**The ULID row measures two different random-draw strategies.** `ulid@3.0.2` runs\n`detectPRNG()` — feature detection plus `detectRoot()` — on every `ulid()` call,\ndraws its 16 random characters through 16 separate\n`getRandomValues(new Uint8Array(1))` calls, and builds the string by prepending.\nuniku draws 10 bytes once per millisecond and increments the existing 80-bit tail\nfor every further call in that millisecond, so most iterations of a tight\nbenchmark loop perform no random draw at all. Both behaviours are deliberate, and\nboth are part of the ratio; describing only the reference's overhead would leave\nthe largest number on this page under-qualified."},{heading:`how-to-read-these-numbers`,content:`**Everything in this table is one engine.** These are Node.js numbers on V8, and
several hot paths are unrolled for it. CI now measures the same rows on Bun too,
and each run prints a Bun versus Node.js table. Deno and browser engines are
covered by the correctness matrix, not by these measurements.`},{heading:`methodology`,content:`The compatibility benchmark
runs each implementation in a fresh process, so neither side inherits the other's
warmed JIT state or shared buffers. CI runs it on the Node.js LTS and Bun versions
pinned in \`mise.toml\`, on
one runner, in two ways.`},{heading:`methodology`,content:`The competitor run compares uniku with the reference packages. It runs on every
push to \`main\` that touches the measured code, once a week, and on demand. It
balances both launch orders across four repetitions, reports the per-row median
in the job summary, and adds that median to each runtime's rolling baseline on the
\`gh-benchmarks\` branch.`},{heading:`methodology`,content:`The pull request run compares the change with its merge base. It builds both
checkouts on the same runner and runs only uniku's rows, alternating which
checkout goes first across four repetitions per side and runtime. Both sides use the
pull request's timing harness. The comment on the pull
request compares the per-row medians of both sides. Measuring both sides on one
runner removes the host-to-host variance that a comparison against a stored
baseline would carry. The same comment lists the gzipped size of every entry
point in both checkouts. Bundle sizes are deterministic, so any change there
comes from the pull request. It also reports cold starts for the head build.`},{heading:`methodology`,content:`Both sides import built packages through plain Node imports, so uniku is measured
as it ships. Each sample times a batch of calls sized to last about 50 µs and
records the mean time per call. The fastest rows take tens of nanoseconds per
call, close to the timer's resolution, so timing one call at a time would mostly
measure the timer and the harness.`},{heading:`methodology`,content:`The harness reads one character of every ID. V8 defers string concatenation until
something reads the string, so a benchmark that ignores its IDs reports a
concatenating generator as faster than callers find it.`},{heading:`methodology`,content:`The Sqids compatibility rows use the same 560-word blocklist from \`sqids@0.3.0\`
in both implementations. They reuse the configured encoders across iterations.
Encoding and canonical validation include blocklist matching.`},{heading:`methodology`,content:"`bench-results.ts` carries the statistics:"},{heading:`methodology`,content:`Dispersion uses the median absolute deviation scaled by 1.4826 rather than a
standard deviation, so one noisy runner does not dominate.`},{heading:`methodology`,content:"`withinActionRme` describes spread across repetitions in one CI action, and\n`crossActionRme` describes spread across historical actions."},{heading:`methodology`,content:"A regression must exceed `max(configured threshold, 2 × combined dispersion)`\nbefore it is reported, and reference-side rows never gate a change."},{heading:`methodology`,content:"`bench-summary` prints the combined dispersion for the ratio as a `Spread`\ncolumn, and labels a row `parity (within spread)` when its deviation from 1× is\nsmaller than that spread."},{heading:`methodology`,content:`Shared-runner benchmarks stay directional. They report possible regressions
instead of blocking a release, and the deterministic build, type, test,
packed-package, runtime, and bundle checks are the actual gates.`},{heading:`methodology`,content:`Recorded results live in the CI run,
and the rolling baselines
track later runs.`},{heading:`bundle-size`,content:"Every entry point is independently importable and tree-shakeable: importing\n`uniku/ulid` does not pull in the UUID, TypeID, or KSUID code. Sizes below were\nremeasured from the current source with `tsdown@0.22.3`, minification, and gzip\nlevel 9:"},{heading:`bundle-size`,content:`Import`},{heading:`bundle-size`,content:`Minified + gzipped`},{heading:`bundle-size`,content:"`uniku/uuid`"},{heading:`bundle-size`,content:`\\~1.1 KB`},{heading:`bundle-size`,content:"`uniku/uuid/v4`"},{heading:`bundle-size`,content:`\\~1.4 KB`},{heading:`bundle-size`,content:"`uniku/uuid/v5`"},{heading:`bundle-size`,content:`\\~1.9 KB`},{heading:`bundle-size`,content:"`uniku/uuid/v7`"},{heading:`bundle-size`,content:`\\~2.0 KB`},{heading:`bundle-size`,content:"`uniku/uuid/v8`"},{heading:`bundle-size`,content:`\\~1.3 KB`},{heading:`bundle-size`,content:"`uniku/ulid`"},{heading:`bundle-size`,content:`\\~2.0 KB`},{heading:`bundle-size`,content:"`uniku/typeid`"},{heading:`bundle-size`,content:`\\~3.2 KB`},{heading:`bundle-size`,content:"`uniku/cuid/v2`"},{heading:`bundle-size`,content:`\\~1006 B`},{heading:`bundle-size`,content:"`uniku/nanoid`"},{heading:`bundle-size`,content:`\\~1.6 KB`},{heading:`bundle-size`,content:"`uniku/sqid`"},{heading:`bundle-size`,content:`\\~1.8 KB`},{heading:`bundle-size`,content:"`uniku/ksuid`"},{heading:`bundle-size`,content:`\\~1.7 KB`},{heading:`bundle-size`,content:"`uniku/objectid`"},{heading:`bundle-size`,content:`\\~1.7 KB`},{heading:`bundle-size`,content:"`uniku/tsid`"},{heading:`bundle-size`,content:`\\~1.7 KB`},{heading:`bundle-size`,content:"`uniku/xid`"},{heading:`bundle-size`,content:`\\~2.1 KB`},{heading:`bundle-size`,content:"`uniku/errors`"},{heading:`bundle-size`,content:`\\~443 B`},{heading:`bundle-size`,content:"`uniku/generators`"},{heading:`bundle-size`,content:`\\~104 B`},{heading:`bundle-size`,content:"These numbers are reproducible byte-for-byte with `pnpm bundle:summary`."},{heading:`bundle-size`,content:`The CUID v2 entry point imports SHA3-512 from \`@noble/hashes\`, uniku's one runtime
dependency; the size above excludes that external dependency's own weight. The
UUID v5 entry point inlines its SHA-1, so its size includes the whole hash and it
has no runtime dependency.`},{heading:`reproduce-these-numbers`,content:`Run the benchmark and bundle-size tooling from the repository root:`},{heading:`reproduce-these-numbers`,content:"`bench:compat` runs uniku and the reference packages in separate processes. It\nuses Node.js unless you set `UNIKU_BENCH_RUNTIME=bun`, and\n`bench:summary` reads those results and prints a comparison table. CI repeats the\ncompatibility run four times with balanced launch orders, which is what populates\nthe `Spread` column. `bundle:summary` builds each entry point and reports its\nminified, gzipped size. `bench:cold-start` measures fresh-process startup\nseparately from warmed generation throughput."},{heading:`reproduce-these-numbers`,content:`To compare a branch with its merge base the way pull request CI does, build both
checkouts and run the A/B script from the branch:`},{heading:`reproduce-these-numbers`,content:"`bench-ab.ts` runs four repetitions per side, which takes several minutes. Set\n`UNIKU_BENCH_AB_REPETITIONS` to run fewer. Remove the worktree with\n`git worktree remove ../uniku-base` when you are done."}],headings:[{id:`generation-speed`,content:`Generation speed`},{id:`how-to-read-these-numbers`,content:`How to read these numbers`},{id:`methodology`,content:`Methodology`},{id:`bundle-size`,content:`Bundle size`},{id:`reproduce-these-numbers`,content:`Reproduce these numbers`}]},o=[{depth:2,url:`#generation-speed`,title:(0,n.jsx)(n.Fragment,{children:`Generation speed`})},{depth:2,url:`#how-to-read-these-numbers`,title:(0,n.jsx)(n.Fragment,{children:`How to read these numbers`})},{depth:2,url:`#methodology`,title:(0,n.jsx)(n.Fragment,{children:`Methodology`})},{depth:2,url:`#bundle-size`,title:(0,n.jsx)(n.Fragment,{children:`Bundle size`})},{depth:2,url:`#reproduce-these-numbers`,title:(0,n.jsx)(n.Fragment,{children:`Reproduce these numbers`})}];function s(e){let t={a:`a`,code:`code`,h2:`h2`,li:`li`,p:`p`,pre:`pre`,span:`span`,strong:`strong`,table:`table`,tbody:`tbody`,td:`td`,th:`th`,thead:`thead`,tr:`tr`,ul:`ul`,...e.components};return(0,n.jsxs)(n.Fragment,{children:[(0,n.jsx)(t.p,{children:`Generation speed is a design constraint in uniku, so the numbers are published
rather than asserted. Results depend on the format: in this snapshot, Nanoid 6 and
BSON ObjectID generate faster than uniku, while the other measured formats favor
uniku. Application performance still depends on where and how IDs are created.`}),`
`,(0,n.jsxs)(t.p,{children:[`Treat every ratio on this page as an order of magnitude, not a guarantee. Read
`,(0,n.jsx)(t.a,{href:`#how-to-read-these-numbers`,children:`how to read these numbers`}),` before quoting one.`]}),`
`,(0,n.jsxs)(t.p,{children:[(0,n.jsxs)(t.strong,{children:[`This snapshot predates `,(0,n.jsx)(t.code,{children:`uniku@0.11.0`}),`.`]}),` That release replaced the string
encoders and the random pooling, and the benchmark now reads every ID it times.
The ratios below describe the older code until a new CI run replaces them.`]}),`
`,(0,n.jsx)(t.h2,{id:`generation-speed`,children:`Generation speed`}),`
`,(0,n.jsxs)(t.p,{children:[`The ratios below come from a `,(0,n.jsx)(t.a,{href:`https://github.com/jkomyno/uniku/actions/runs/44526064575`,children:`four-repetition CI run`}),`
on November 19, 2026 (UTC), on Node.js `,(0,n.jsx)(t.code,{children:`25.9.0`}),` and a GitHub-hosted
`,(0,n.jsx)(t.code,{children:`ubuntu-latest`}),` runner (Ubuntu 26.04 image). Each ratio divides uniku's median
throughput by the reference package's median throughput, and values above 1 favor
uniku. The percentage next to each ratio is its spread across the run's four
repetitions, as `,(0,n.jsx)(t.code,{children:`bench-summary`}),` prints it in the `,(0,n.jsx)(t.code,{children:`Spread`}),` column.`]}),`
`,(0,n.jsxs)(t.table,{children:[(0,n.jsx)(t.thead,{children:(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.th,{children:`Generator`}),(0,n.jsx)(t.th,{children:`Reference`}),(0,n.jsx)(t.th,{style:{textAlign:`right`},children:`uniku / reference`}),(0,n.jsx)(t.th,{children:`What the row actually compares`})]})}),(0,n.jsxs)(t.tbody,{children:[(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`UUID v4`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uuid@14.0.3`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`1.3× (±15%)`}),(0,n.jsx)(t.td,{children:`The same native call behind two wrappers in this snapshot (see below)`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`UUID v5 (short name)`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uuid@14.0.3`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`4.9× (±4%)`}),(0,n.jsx)(t.td,{children:`SHA-1 over a 15-byte name`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`UUID v5 (256-char name)`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uuid@14.0.3`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`2.3× (±4%)`}),(0,n.jsx)(t.td,{children:`SHA-1 over a 256-byte name`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`UUID v7`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uuid@14.0.3`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`7.2× (±3%)`}),(0,n.jsx)(t.td,{children:`Both encode timestamp, counter, and random tail`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`ULID`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`ulid@3.0.2`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`183× (±7%)`}),(0,n.jsx)(t.td,{children:`Different random-draw strategy on both sides (see below)`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`TypeID`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`typeid-js@1.2.0`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`4.2× (±4%)`}),(0,n.jsxs)(t.td,{children:[`uniku returns a string; the reference builds an object, then calls `,(0,n.jsx)(t.code,{children:`toString()`})]})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`Nanoid (21 chars)`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`nanoid@6.0.2`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`0.39× (±1%)`}),(0,n.jsx)(t.td,{children:`Both draw from a pooled random source`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`Nanoid (10 chars)`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`nanoid@6.0.2`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`0.44× (±1%)`}),(0,n.jsx)(t.td,{children:`Same, with a shorter output`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`CUID2`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`@paralleldrive/cuid2@3.3.0`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`6.9× (±1%)`}),(0,n.jsx)(t.td,{children:`SHA3-512 over time, salt, counter, and fingerprint`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`KSUID`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`@owpz/ksuid@25.7.21`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`1.7× (±2%)`}),(0,n.jsx)(t.td,{children:`uniku returns a string; the reference builds a KSUID object`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`ObjectID`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`bson@7.3.4`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`0.92× (±3%)`}),(0,n.jsx)(t.td,{children:`Both cache the process-random field and increment a 24-bit counter`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`TSID`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`tsid-ts@0.0.9`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`2.0× (±3%)`}),(0,n.jsxs)(t.td,{children:[`uniku returns a `,(0,n.jsx)(t.code,{children:`bigint`}),`; the reference builds a TSID object`]})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:`XID`}),(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`nexid@2.1.0`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`1.8× (±2%)`}),(0,n.jsx)(t.td,{children:`Both encode seconds, identity, and a 24-bit counter`})]})]})]}),`
`,(0,n.jsx)(t.h2,{id:`how-to-read-these-numbers`,children:`How to read these numbers`}),`
`,(0,n.jsxs)(t.p,{children:[(0,n.jsx)(t.strong,{children:`They are not reproducible to the digit.`}),` Across the four repetitions of the
linked run, the UUID v4 ratio spread by ±15%, almost all of it on the `,(0,n.jsx)(t.code,{children:`uuid`}),` side,
and the ULID ratio by ±7%. Every other row stayed within about ±4%. That spread
describes one runner in one run. It does not show how far the ratios move between
runners or machines, which is why the table rounds each ratio instead of quoting
the raw medians.`]}),`
`,(0,n.jsx)(t.p,{children:`A note on provenance: every figure in the table comes from the linked CI run,
which is published and auditable, and its aggregate is the first entry in the
rolling baseline. No figure comes from an unpublished local run. Re-running the
commands below on your own hardware is the only way to get a number that applies
to your hardware, so treat the table as a shape, not a scoreboard.`}),`
`,(0,n.jsxs)(t.p,{children:[(0,n.jsx)(t.strong,{children:`The UUID v4 row compares two wrappers, not two algorithms.`}),` In this snapshot
both sides end in `,(0,n.jsx)(t.code,{children:`crypto.randomUUID`}),`, so the row measures wrapper overhead. It is
also the row with the widest spread across the run's repetitions (±15%). Since
`,(0,n.jsx)(t.code,{children:`0.11.0`}),`, uniku builds UUID v4 from its own random pool instead. That is
faster on Node.js and slower on Bun, whose native `,(0,n.jsx)(t.code,{children:`crypto.randomUUID`}),` is quick.`]}),`
`,(0,n.jsxs)(t.p,{children:[(0,n.jsx)(t.strong,{children:`Three rows are not like-for-like on work done.`}),` The TypeID, KSUID, and TSID rows
compare uniku returning its primary value directly against a reference that
allocates an object first. That gap is real for callers, but it measures API shape
as much as encoding speed.`]}),`
`,(0,n.jsxs)(t.p,{children:[(0,n.jsx)(t.strong,{children:`The ULID row measures two different random-draw strategies.`}),` `,(0,n.jsx)(t.code,{children:`ulid@3.0.2`}),` runs
`,(0,n.jsx)(t.code,{children:`detectPRNG()`}),` — feature detection plus `,(0,n.jsx)(t.code,{children:`detectRoot()`}),` — on every `,(0,n.jsx)(t.code,{children:`ulid()`}),` call,
draws its 16 random characters through 16 separate
`,(0,n.jsx)(t.code,{children:`getRandomValues(new Uint8Array(1))`}),` calls, and builds the string by prepending.
uniku draws 10 bytes once per millisecond and increments the existing 80-bit tail
for every further call in that millisecond, so most iterations of a tight
benchmark loop perform no random draw at all. Both behaviours are deliberate, and
both are part of the ratio; describing only the reference's overhead would leave
the largest number on this page under-qualified.`]}),`
`,(0,n.jsxs)(t.p,{children:[(0,n.jsx)(t.strong,{children:`Everything in this table is one engine.`}),` These are Node.js numbers on V8, and
several hot paths are unrolled for it. CI now measures the same rows on Bun too,
and each run prints a Bun versus Node.js table. Deno and browser engines are
covered by the correctness matrix, not by these measurements.`]}),`
`,(0,n.jsx)(t.h2,{id:`methodology`,children:`Methodology`}),`
`,(0,n.jsxs)(t.p,{children:[`The `,(0,n.jsx)(t.a,{href:`https://github.com/jkomyno/uniku/blob/main/packages/uniku/__tests__/bench/compat.bench.ts`,children:`compatibility benchmark`}),`
runs each implementation in a fresh process, so neither side inherits the other's
warmed JIT state or shared buffers. CI runs it on the Node.js LTS and Bun versions
pinned in `,(0,n.jsx)(t.a,{href:`https://github.com/jkomyno/uniku/blob/main/mise.toml`,children:(0,n.jsx)(t.code,{children:`mise.toml`})}),`, on
one runner, in two ways.`]}),`
`,(0,n.jsxs)(t.p,{children:[`The competitor run compares uniku with the reference packages. It runs on every
push to `,(0,n.jsx)(t.code,{children:`main`}),` that touches the measured code, once a week, and on demand. It
balances both launch orders across four repetitions, reports the per-row median
in the job summary, and adds that median to each runtime's rolling baseline on the
`,(0,n.jsx)(t.code,{children:`gh-benchmarks`}),` branch.`]}),`
`,(0,n.jsx)(t.p,{children:`The pull request run compares the change with its merge base. It builds both
checkouts on the same runner and runs only uniku's rows, alternating which
checkout goes first across four repetitions per side and runtime. Both sides use the
pull request's timing harness. The comment on the pull
request compares the per-row medians of both sides. Measuring both sides on one
runner removes the host-to-host variance that a comparison against a stored
baseline would carry. The same comment lists the gzipped size of every entry
point in both checkouts. Bundle sizes are deterministic, so any change there
comes from the pull request. It also reports cold starts for the head build.`}),`
`,(0,n.jsx)(t.p,{children:`Both sides import built packages through plain Node imports, so uniku is measured
as it ships. Each sample times a batch of calls sized to last about 50 µs and
records the mean time per call. The fastest rows take tens of nanoseconds per
call, close to the timer's resolution, so timing one call at a time would mostly
measure the timer and the harness.`}),`
`,(0,n.jsx)(t.p,{children:`The harness reads one character of every ID. V8 defers string concatenation until
something reads the string, so a benchmark that ignores its IDs reports a
concatenating generator as faster than callers find it.`}),`
`,(0,n.jsxs)(t.p,{children:[`The Sqids compatibility rows use the same 560-word blocklist from `,(0,n.jsx)(t.code,{children:`sqids@0.3.0`}),`
in both implementations. They reuse the configured encoders across iterations.
Encoding and canonical validation include blocklist matching.`]}),`
`,(0,n.jsxs)(t.p,{children:[(0,n.jsx)(t.code,{children:`bench-results.ts`}),` carries the statistics:`]}),`
`,(0,n.jsxs)(t.ul,{children:[`
`,(0,n.jsx)(t.li,{children:`Dispersion uses the median absolute deviation scaled by 1.4826 rather than a
standard deviation, so one noisy runner does not dominate.`}),`
`,(0,n.jsxs)(t.li,{children:[(0,n.jsx)(t.code,{children:`withinActionRme`}),` describes spread across repetitions in one CI action, and
`,(0,n.jsx)(t.code,{children:`crossActionRme`}),` describes spread across historical actions.`]}),`
`,(0,n.jsxs)(t.li,{children:[`A regression must exceed `,(0,n.jsx)(t.code,{children:`max(configured threshold, 2 × combined dispersion)`}),`
before it is reported, and reference-side rows never gate a change.`]}),`
`,(0,n.jsxs)(t.li,{children:[(0,n.jsx)(t.code,{children:`bench-summary`}),` prints the combined dispersion for the ratio as a `,(0,n.jsx)(t.code,{children:`Spread`}),`
column, and labels a row `,(0,n.jsx)(t.code,{children:`parity (within spread)`}),` when its deviation from 1× is
smaller than that spread.`]}),`
`]}),`
`,(0,n.jsx)(t.p,{children:`Shared-runner benchmarks stay directional. They report possible regressions
instead of blocking a release, and the deterministic build, type, test,
packed-package, runtime, and bundle checks are the actual gates.`}),`
`,(0,n.jsxs)(t.p,{children:[`Recorded results live in `,(0,n.jsx)(t.a,{href:`https://github.com/jkomyno/uniku/actions/runs/44526064575`,children:`the CI run`}),`,
and the `,(0,n.jsx)(t.a,{href:`https://github.com/jkomyno/uniku/tree/gh-benchmarks`,children:`rolling baselines`}),`
track later runs.`]}),`
`,(0,n.jsx)(t.h2,{id:`bundle-size`,children:`Bundle size`}),`
`,(0,n.jsxs)(t.p,{children:[`Every entry point is independently importable and tree-shakeable: importing
`,(0,n.jsx)(t.code,{children:`uniku/ulid`}),` does not pull in the UUID, TypeID, or KSUID code. Sizes below were
remeasured from the current source with `,(0,n.jsx)(t.code,{children:`tsdown@0.22.3`}),`, minification, and gzip
level 9:`]}),`
`,(0,n.jsxs)(t.table,{children:[(0,n.jsx)(t.thead,{children:(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.th,{children:`Import`}),(0,n.jsx)(t.th,{style:{textAlign:`right`},children:`Minified + gzipped`})]})}),(0,n.jsxs)(t.tbody,{children:[(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/uuid`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1.1 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/uuid/v4`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1.4 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/uuid/v5`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1.9 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/uuid/v7`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~2.0 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/uuid/v8`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1.3 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/ulid`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~2.0 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/typeid`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~3.2 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/cuid/v2`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1006 B`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/nanoid`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1.6 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/sqid`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1.8 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/ksuid`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1.7 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/objectid`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1.7 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/tsid`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~1.7 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/xid`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~2.1 KB`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/errors`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~443 B`})]}),(0,n.jsxs)(t.tr,{children:[(0,n.jsx)(t.td,{children:(0,n.jsx)(t.code,{children:`uniku/generators`})}),(0,n.jsx)(t.td,{style:{textAlign:`right`},children:`~104 B`})]})]})]}),`
`,(0,n.jsxs)(t.p,{children:[`These numbers are reproducible byte-for-byte with `,(0,n.jsx)(t.code,{children:`pnpm bundle:summary`}),`.`]}),`
`,(0,n.jsxs)(t.p,{children:[`The CUID v2 entry point imports SHA3-512 from `,(0,n.jsx)(t.code,{children:`@noble/hashes`}),`, uniku's one runtime
dependency; the size above excludes that external dependency's own weight. The
UUID v5 entry point inlines its SHA-1, so its size includes the whole hash and it
has no runtime dependency.`]}),`
`,(0,n.jsx)(t.h2,{id:`reproduce-these-numbers`,children:`Reproduce these numbers`}),`
`,(0,n.jsx)(t.p,{children:`Run the benchmark and bundle-size tooling from the repository root:`}),`
`,(0,n.jsx)(n.Fragment,{children:(0,n.jsx)(t.pre,{className:`shiki shiki-themes github-light github-dark`,style:{"--shiki-light":`#24292e`,"--shiki-dark":`#e1e4e8`,"--shiki-light-bg":`#fff`,"--shiki-dark-bg":`#24292e`},tabIndex:`0`,icon:`<svg viewBox="0 0 24 24"><path d="m 4,4 a 1,1 0 0 0 -0.7070312,0.2929687 1,1 0 0 0 0,1.4140625 L 8.5859375,11 3.2929688,16.292969 a 1,1 0 0 0 0,1.414062 1,1 0 0 0 1.4140624,0 l 5.9999998,-6 a 1.0001,1.0001 0 0 0 0,-1.414062 L 4.7070312,4.2929687 A 1,1 0 0 0 4,4 Z m 8,14 a 1,1 0 0 0 -1,1 1,1 0 0 0 1,1 h 8 a 1,1 0 0 0 1,-1 1,1 0 0 0 -1,-1 z" fill="currentColor" /></svg>`,children:(0,n.jsxs)(t.code,{children:[(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`pnpm`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` build`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`pnpm`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --filter`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` uniku`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` bench:compat`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`pnpm`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` bench:summary`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`pnpm`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` bundle:summary`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`pnpm`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --filter`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` uniku`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` bench:cold-start`})]})]})})}),`
`,(0,n.jsxs)(t.p,{children:[(0,n.jsx)(t.code,{children:`bench:compat`}),` runs uniku and the reference packages in separate processes. It
uses Node.js unless you set `,(0,n.jsx)(t.code,{children:`UNIKU_BENCH_RUNTIME=bun`}),`, and
`,(0,n.jsx)(t.code,{children:`bench:summary`}),` reads those results and prints a comparison table. CI repeats the
compatibility run four times with balanced launch orders, which is what populates
the `,(0,n.jsx)(t.code,{children:`Spread`}),` column. `,(0,n.jsx)(t.code,{children:`bundle:summary`}),` builds each entry point and reports its
minified, gzipped size. `,(0,n.jsx)(t.code,{children:`bench:cold-start`}),` measures fresh-process startup
separately from warmed generation throughput.`]}),`
`,(0,n.jsx)(t.p,{children:`To compare a branch with its merge base the way pull request CI does, build both
checkouts and run the A/B script from the branch:`}),`
`,(0,n.jsx)(n.Fragment,{children:(0,n.jsx)(t.pre,{className:`shiki shiki-themes github-light github-dark`,style:{"--shiki-light":`#24292e`,"--shiki-dark":`#e1e4e8`,"--shiki-light-bg":`#fff`,"--shiki-dark-bg":`#24292e`},tabIndex:`0`,icon:`<svg viewBox="0 0 24 24"><path d="m 4,4 a 1,1 0 0 0 -0.7070312,0.2929687 1,1 0 0 0 0,1.4140625 L 8.5859375,11 3.2929688,16.292969 a 1,1 0 0 0 0,1.414062 1,1 0 0 0 1.4140624,0 l 5.9999998,-6 a 1.0001,1.0001 0 0 0 0,-1.414062 L 4.7070312,4.2929687 A 1,1 0 0 0 4,4 Z m 8,14 a 1,1 0 0 0 -1,1 1,1 0 0 0 1,1 h 8 a 1,1 0 0 0 1,-1 1,1 0 0 0 -1,-1 z" fill="currentColor" /></svg>`,children:(0,n.jsxs)(t.code,{children:[(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`git`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` worktree`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` add`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --detach`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` ../uniku-base`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` "$(`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`git`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` merge-base HEAD origin/main)"`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#24292E`,"--shiki-dark":`#E1E4E8`},children:`(`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:`cd`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` ../uniku-base`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#24292E`,"--shiki-dark":`#E1E4E8`},children:` && `}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`pnpm`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` install`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --frozen-lockfile`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --filter`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` uniku`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#24292E`,"--shiki-dark":`#E1E4E8`},children:` && `}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`pnpm`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --filter`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` uniku`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` build`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#24292E`,"--shiki-dark":`#E1E4E8`},children:`)`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`pnpm`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --filter`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` uniku`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` build`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:`cd`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` packages/uniku`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`bun`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` scripts/bench-ab.ts`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` ../../../uniku-base/packages/uniku`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` /tmp/uniku-bench-ab`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`bun`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` scripts/bench-compare.ts`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` /tmp/uniku-bench-ab/base-node.json`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` /tmp/uniku-bench-ab/head-node.json`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`bun`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` scripts/bench-compare.ts`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` /tmp/uniku-bench-ab/base-bun.json`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` /tmp/uniku-bench-ab/head-bun.json`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`bun`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` scripts/bench-runtimes.ts`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` /tmp/uniku-bench-ab/head-node.json`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` /tmp/uniku-bench-ab/head-bun.json`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`bun`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` scripts/bundle-summary.ts`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --root`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` ../../../uniku-base/packages/uniku`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --json`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` /tmp/uniku-bench-ab/bundle-base.json`})]}),`
`,(0,n.jsxs)(t.span,{className:`line`,children:[(0,n.jsx)(t.span,{style:{"--shiki-light":`#6F42C1`,"--shiki-dark":`#B392F0`},children:`bun`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` scripts/bundle-summary.ts`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#005CC5`,"--shiki-dark":`#79B8FF`},children:` --baseline`}),(0,n.jsx)(t.span,{style:{"--shiki-light":`#032F62`,"--shiki-dark":`#9ECBFF`},children:` /tmp/uniku-bench-ab/bundle-base.json`})]})]})})}),`
`,(0,n.jsxs)(t.p,{children:[(0,n.jsx)(t.code,{children:`bench-ab.ts`}),` runs four repetitions per side, which takes several minutes. Set
`,(0,n.jsx)(t.code,{children:`UNIKU_BENCH_AB_REPETITIONS`}),` to run fewer. Remove the worktree with
`,(0,n.jsx)(t.code,{children:`git worktree remove ../uniku-base`}),` when you are done.`]})]})}function c(e={}){let{wrapper:t}=e.components||{};return t?(0,n.jsx)(t,{...e,children:(0,n.jsx)(s,{...e})}):s(e)}export{i as _markdown,c as default,r as frontmatter,a as structuredData,o as toc};