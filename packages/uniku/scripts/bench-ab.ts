#!/usr/bin/env bun
/**
 * Same-runner A/B benchmark of uniku against another checkout.
 *
 * Runs only the uniku side of compat.bench.ts, once per checkout per repetition,
 * alternating which checkout goes first, on Node.js and on Bun. Each checkout runs
 * its own bench file against its own build, so both packages must be built first.
 * Writes the per-row medians to `base-node.json`, `head-node.json`,
 * `base-bun.json`, and `head-bun.json`. bench-compare.ts reads a base and head pair
 * as baseline and current, and bench-runtimes.ts reads both head files.
 *
 * Usage:
 *   bun scripts/bench-ab.ts <base-package-dir> <output-dir>
 *
 * `UNIKU_BENCH_AB_REPETITIONS` sets the repetition count (default 4).
 *
 * @module
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { runCompatBenchProcess } from './bench-compat'
import { aggregateBenchResults, BENCH_RUNTIMES, type BenchResults, type BenchRuntime } from './bench-results'

export const AB_SIDES = ['base', 'head'] as const
export type AbSide = (typeof AB_SIDES)[number]

const DEFAULT_REPETITIONS = 4

/**
 * Launch order for each repetition. Repetitions alternate which side runs
 * first, so an even count gives both sides the first slot equally often.
 */
export function planAbRuns(repetitions: number): AbSide[][] {
  if (!Number.isInteger(repetitions) || repetitions < 1) {
    throw new Error('Repetitions must be a positive integer')
  }
  return Array.from({ length: repetitions }, (_, index) => (index % 2 === 0 ? ['base', 'head'] : ['head', 'base']))
}

async function run(): Promise<void> {
  const [baseArg, outputArg] = process.argv.slice(2)
  if (!baseArg || !outputArg) {
    console.error('Usage: bun scripts/bench-ab.ts <base-package-dir> <output-dir>')
    process.exit(2)
  }

  const packageRoots = {
    base: resolve(baseArg),
    head: resolve(import.meta.dir, '..'),
  } satisfies Record<AbSide, string>
  const outputDirectory = resolve(outputArg)
  const reportDirectory = join(outputDirectory, 'reports')
  mkdirSync(reportDirectory, { recursive: true })

  const runs = planAbRuns(Number(Bun.env.UNIKU_BENCH_AB_REPETITIONS ?? DEFAULT_REPETITIONS))
  const completed: { side: AbSide; runtime: BenchRuntime; result: BenchResults }[] = []
  for (const [repetition, order] of runs.entries()) {
    for (const runtime of BENCH_RUNTIMES) {
      for (const side of order) {
        console.log(`\n## Repetition ${repetition + 1}/${runs.length}: ${side} on ${runtime} (${packageRoots[side]})\n`)
        const result = await runCompatBenchProcess({
          packageRoot: packageRoots[side],
          implementation: 'uniku',
          runtime,
          reportPath: join(reportDirectory, `${side}-${runtime}-${repetition + 1}.json`),
        })
        completed.push({ side, runtime, result })
      }
    }
  }

  for (const runtime of BENCH_RUNTIMES) {
    for (const side of AB_SIDES) {
      const results = completed.filter((run) => run.side === side && run.runtime === runtime)
      const outputPath = join(outputDirectory, `${side}-${runtime}.json`)
      const aggregate = aggregateBenchResults(results.map(({ result }) => result))
      writeFileSync(outputPath, `${JSON.stringify(aggregate, null, 2)}\n`)
      console.log(`Wrote ${outputPath}`)
    }
  }
}

if (import.meta.main) {
  await run()
}
