#!/usr/bin/env bun

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  BENCH_RUNTIMES,
  type Benchmark,
  type BenchResults,
  type BenchRuntime,
  benchResultsFromVitestReport,
  loadVitestJsonReport,
} from './bench-results'

/** The project Vitest clones from `benchmarks` in vitest.config.ts to run benchmark files. */
const BENCHMARK_PROJECT = 'benchmarks (bench)'

export const BENCHMARK_ORDERS = ['uniku-first', 'reference-first'] as const
export type BenchmarkOrder = (typeof BENCHMARK_ORDERS)[number]
export type BenchmarkImplementation = 'uniku' | 'reference'

/** Bun runs this script, so the Bun under test is this process. Node.js comes from `PATH`. */
const RUNTIME_EXECUTABLES = { node: 'node', bun: process.execPath } satisfies Record<BenchRuntime, string>

interface CompatBenchProcess {
  /** The package directory whose bench file and build the process measures. */
  packageRoot: string
  implementation: BenchmarkImplementation
  runtime: BenchRuntime
  /** Where Vitest writes its JSON report. */
  reportPath: string
}

/**
 * Run one side of compat.bench.ts in a fresh Vitest process and convert its
 * report. Each package root measures its own bench file against its own build.
 */
export async function runCompatBenchProcess({
  packageRoot,
  implementation,
  runtime,
  reportPath,
}: CompatBenchProcess): Promise<BenchResults> {
  const child = Bun.spawn(
    [
      RUNTIME_EXECUTABLES[runtime],
      './node_modules/vitest/vitest.mjs',
      'bench',
      './__tests__/bench/compat.bench.ts',
      '--run',
      '--project',
      BENCHMARK_PROJECT,
      '--reporter=default',
      '--reporter=json',
      `--outputFile.json=${reportPath}`,
    ],
    {
      cwd: packageRoot,
      env: { ...Bun.env, UNIKU_BENCH_IMPLEMENTATION: implementation, UNIKU_BENCH_RUNTIME: runtime },
      stdout: 'inherit',
      stderr: 'inherit',
    },
  )

  const exitCode = await child.exited
  if (exitCode !== 0) {
    throw new Error(`${implementation} benchmark process on ${runtime} in ${packageRoot} exited with code ${exitCode}`)
  }
  return benchResultsFromVitestReport(loadVitestJsonReport(reportPath))
}

export function implementationsForOrder(order: BenchmarkOrder): BenchmarkImplementation[] {
  return order === 'uniku-first' ? ['uniku', 'reference'] : ['reference', 'uniku']
}

export function mergeImplementationResults(results: BenchResults[]): BenchResults {
  if (results.length !== 2) {
    throw new Error('Exactly two isolated implementation results are required')
  }

  const [first, second] = results
  if (first.files.length !== second.files.length) {
    throw new Error('Isolated benchmark files do not match')
  }

  return {
    files: first.files.map((file, fileIndex) => {
      const otherFile = second.files[fileIndex]
      if (file.filepath !== otherFile.filepath || file.groups.length !== otherFile.groups.length) {
        throw new Error('Isolated benchmark files do not match')
      }

      return {
        ...file,
        groups: file.groups.map((group, groupIndex) => {
          const otherGroup = otherFile.groups[groupIndex]
          if (group.fullName !== otherGroup.fullName) {
            throw new Error('Isolated benchmark groups do not match')
          }

          const benchmarks = [...group.benchmarks, ...otherGroup.benchmarks]
          if (benchmarks.length !== 2 || new Set(benchmarks.map(({ name }) => name)).size !== 2) {
            throw new Error(`Expected two distinct implementations for ${group.fullName}`)
          }

          return { ...group, benchmarks: rankBenchmarks(benchmarks) }
        }),
      }
    }),
  }
}

function rankBenchmarks(benchmarks: Benchmark[]): Benchmark[] {
  const ranked = [...benchmarks].sort((left, right) => right.hz - left.hz)
  const ranks = new Map(ranked.map(({ name }, index) => [name, index + 1]))
  return benchmarks.map((benchmark) => ({ ...benchmark, rank: ranks.get(benchmark.name)! }))
}

async function run(): Promise<void> {
  const requestedOrder = process.env.UNIKU_BENCH_ORDER ?? 'uniku-first'
  const order = BENCHMARK_ORDERS.find((candidate) => candidate === requestedOrder)
  if (!order) {
    throw new Error(`UNIKU_BENCH_ORDER must be one of: ${BENCHMARK_ORDERS.join(', ')}`)
  }

  const requestedRuntime = process.env.UNIKU_BENCH_RUNTIME ?? 'node'
  const runtime = BENCH_RUNTIMES.find((candidate) => candidate === requestedRuntime)
  if (!runtime) {
    throw new Error(`UNIKU_BENCH_RUNTIME must be one of: ${BENCH_RUNTIMES.join(', ')}`)
  }

  const packageRoot = resolve(import.meta.dir, '..')
  const outputPath = resolve(packageRoot, 'bench-results.json')
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'uniku-bench-'))

  try {
    const results: BenchResults[] = []
    for (const implementation of implementationsForOrder(order)) {
      const reportPath = join(temporaryDirectory, `${implementation}.json`)
      results.push(await runCompatBenchProcess({ packageRoot, implementation, runtime, reportPath }))
    }

    writeFileSync(outputPath, `${JSON.stringify(mergeImplementationResults(results), null, 2)}\n`)
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true })
  }
}

if (import.meta.main) {
  await run()
}
