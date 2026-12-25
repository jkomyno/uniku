import type { BenchRunOptions } from 'vitest'

// The bench scripts name the runtime they launch. Vitest starts its own workers, so check here
// that the measured code really runs on it.
const expectedRuntime = process.env.UNIKU_BENCH_RUNTIME
const actualRuntime = process.versions.bun ? 'bun' : 'node'
if (expectedRuntime && expectedRuntime !== actualRuntime) {
  throw new Error(`Expected the benchmark to run on ${expectedRuntime}, but it runs on ${actualRuntime}`)
}

export const BENCH_RUN_OPTIONS: BenchRunOptions = {
  iterations: 100,
  time: 1500,
  warmupTime: 750,
  warmupIterations: 100,
}

/**
 * A task result that tinybench reads in place of its own per-call timing.
 * `checksum` depends on every return value, so the engine cannot drop calls
 * whose results the benchmark ignores.
 */
type BatchSample = {
  overriddenDuration: number
  overriddenIterationCost: number
  checksum: number
}

// A batch must last well above the timer resolution. Fewer, longer samples also
// keep tinybench's per-sample bookkeeping, about a microsecond each, from
// stretching a 1.5 s budget into many seconds of wall time.
const TARGET_BATCH_MS = 0.05
const MAX_BATCH_SIZE = 1 << 16
// A cold call includes compilation and would pin the batch size near 1.
const CALIBRATION_WARMUP_MS = 10
const CALIBRATION_WARMUP_BATCH = 64

/**
 * Time `task` in batches. Each tinybench sample runs the task as many times as
 * it takes to fill {@link TARGET_BATCH_MS} and reports the mean duration of one
 * call, so latency and throughput keep their per-call meaning.
 *
 * The batch size is calibrated on the first call, which tinybench makes during
 * warmup.
 */
export function batched(task: () => unknown): () => BatchSample {
  let batchSize = 0
  return () => {
    if (batchSize === 0) {
      batchSize = calibrateBatchSize(task)
    }
    return runBatch(task, batchSize)
  }
}

function calibrateBatchSize(task: () => unknown): number {
  let warmed = 0
  while (warmed < CALIBRATION_WARMUP_MS) {
    warmed += runBatch(task, CALIBRATION_WARMUP_BATCH).overriddenIterationCost
  }

  let batchSize = 1
  while (batchSize < MAX_BATCH_SIZE && runBatch(task, batchSize).overriddenIterationCost < TARGET_BATCH_MS) {
    batchSize *= 2
  }
  return batchSize
}

/**
 * Read a result the way a caller would. V8 defers string concatenation until
 * something reads the string, so a benchmark that ignores its IDs reports a
 * concatenating generator as faster than it is.
 */
function read(result: unknown): number {
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- rows return strings, bigints, booleans, and objects, and only strings defer work
  return typeof result === 'string' ? result.charCodeAt(result.length - 1) : result ? 1 : 0
}

function runBatch(task: () => unknown, batchSize: number): BatchSample {
  let checksum = 0
  const start = performance.now()
  for (let call = 0; call < batchSize; call++) {
    checksum ^= read(task())
  }
  const elapsed = performance.now() - start
  return { overriddenDuration: elapsed / batchSize, overriddenIterationCost: elapsed, checksum }
}
