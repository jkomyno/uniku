#!/usr/bin/env bun
/**
 * Print a Markdown table of uniku's throughput on Bun and Node.js.
 *
 * Both result files must come from the same machine. The table names the Bun that
 * runs this script and the Node.js on `PATH`, which are the ones the bench scripts use.
 *
 * Usage:
 *   bun scripts/bench-runtimes.ts <node-results.json> <bun-results.json>
 *
 * @module
 */

import { compareRuntimes, isRatioWithinDispersion, loadBenchResults, type RuntimeComparisonRow } from './bench-results'

/** Ratios this close to 1 count as equal even when the runs barely vary. */
const PARITY_PERCENT = 5

function formatVerdict({ ratio, spread }: RuntimeComparisonRow): string {
  if (isRatioWithinDispersion(ratio, Math.max(spread, PARITY_PERCENT))) return '~parity'
  return ratio > 1 ? `Bun ${ratio.toFixed(1)}x faster` : `Node.js ${(1 / ratio).toFixed(1)}x faster`
}

const [nodePath, bunPath] = process.argv.slice(2)
if (!nodePath || !bunPath) {
  console.error('Usage: bun scripts/bench-runtimes.ts <node-results.json> <bun-results.json>')
  process.exit(2)
}

const rows = compareRuntimes({ node: loadBenchResults(nodePath), bun: loadBenchResults(bunPath) })
const nodeVersion = Bun.spawnSync(['node', '--version']).stdout.toString().trim().replace(/^v/, '')

console.log(`### Bun ${Bun.version} vs Node.js ${nodeVersion}\n`)
console.log('| Benchmark | Node.js | Bun | Result | Spread |')
console.log('|-----------|---------|-----|--------|--------|')
for (const row of rows) {
  console.log(
    `| ${row.name} | ${row.nodeOps} ops/s | ${row.bunOps} ops/s | ${formatVerdict(row)} | ±${row.spread.toFixed(0)}% |`,
  )
}
