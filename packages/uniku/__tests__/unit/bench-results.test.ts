import {
  aggregateBenchResults,
  type BenchResults,
  benchResultsFromVitestReport,
  benchmarkDispersion,
  collectBenchGroups,
  collectBenchmarks,
  combineDispersion,
  compareBenchResults,
  compareRuntimes,
  isOwnedBenchmark,
  isRatioWithinDispersion,
  mergeBenchmarkHistory,
} from '../../scripts/bench-results'

function bench(name: string, hz: number, rme: number) {
  return { name, hz, rme, rank: 1 }
}

describe('benchmark results helpers', () => {
  it('collects groups from every benchmark file', () => {
    const results: BenchResults = {
      files: [
        {
          filepath: '/repo/packages/uniku/__tests__/bench/id.bench.ts',
          groups: [
            {
              fullName: '__tests__/bench/id.bench.ts > ID Generation',
              benchmarks: [bench('uuidv4', 1_000, 1)],
            },
          ],
        },
        {
          filepath: '/repo/packages/uniku/__tests__/bench/compat.bench.ts',
          groups: [
            {
              fullName: '__tests__/bench/compat.bench.ts > Generation > UUID v4',
              benchmarks: [bench('uniku', 2_000, 1), bench('npm', 1_500, 1)],
            },
          ],
        },
      ],
    }

    expect(collectBenchGroups(results).map((group) => group.fullName)).toEqual([
      '__tests__/bench/id.bench.ts > ID Generation',
      '__tests__/bench/compat.bench.ts > Generation > UUID v4',
    ])
    expect([...collectBenchmarks(results).keys()]).toEqual([
      '__tests__/bench/id.bench.ts > ID Generation > uuidv4',
      '__tests__/bench/compat.bench.ts > Generation > UUID v4 > uniku',
      '__tests__/bench/compat.bench.ts > Generation > UUID v4 > npm',
    ])
  })

  it('treats regressions within combined RME as neutral runner noise', () => {
    const result = compareBenchResults(withSingleBench(1_000, 8), withSingleBench(900, 4), {
      regressionThreshold: 0.1,
      improvementThreshold: 0.1,
    })

    expect(result.hasRegression).toBe(false)
    expect(result.rows[0]).toMatchObject({
      change: -0.1,
      combinedRme: 0.12,
      status: 'neutral',
    })
  })

  it('flags regressions that exceed both the threshold and combined RME', () => {
    const result = compareBenchResults(withSingleBench(1_000, 1), withSingleBench(850, 1), {
      regressionThreshold: 0.1,
      improvementThreshold: 0.1,
    })

    expect(result.hasRegression).toBe(true)
    expect(result.rows[0]).toMatchObject({
      change: -0.15,
      combinedRme: 0.02,
      status: 'regression',
      owned: true,
    })
  })

  it('classifies uniku benchmarks as owned and npm/regex as reference', () => {
    expect(isOwnedBenchmark('compat.bench.ts > Generation > UUID v7 > uniku')).toBe(true)
    expect(isOwnedBenchmark('id.bench.ts > ID Generation > uuidv4')).toBe(true)
    expect(isOwnedBenchmark('compat.bench.ts > Generation > UUID v7 > npm')).toBe(false)
    expect(isOwnedBenchmark('compat.bench.ts > Validation > NanoID > regex')).toBe(false)
  })

  it('never gates on a third-party reference benchmark, even for a huge drop', () => {
    // Mirrors the real npm UUID v7 case: a ~90% swing on a competitor we do not control.
    const result = compareBenchResults(withCompatBench('npm', 2_800_000, 3), withCompatBench('npm', 262_900, 5), {
      regressionThreshold: 0.1,
      improvementThreshold: 0.1,
    })

    expect(result.hasRegression).toBe(false)
    expect(result.regressions).toEqual([])
    expect(result.rows[0]).toMatchObject({ status: 'reference', owned: false })
  })

  it('absorbs an owned change that clears the threshold but sits within 2x combined RME', () => {
    // change -15%, combined RME 10%: a regression under the old 1x band, noise under 2x.
    const result = compareBenchResults(withCompatBench('uniku', 1_000, 5), withCompatBench('uniku', 850, 5), {
      regressionThreshold: 0.1,
      improvementThreshold: 0.1,
    })

    expect(result.hasRegression).toBe(false)
    expect(result.rows[0]).toMatchObject({ change: -0.15, combinedRme: 0.1, status: 'neutral', owned: true })
  })

  it('still flags an owned regression that clears the 2x RME band', () => {
    const result = compareBenchResults(withCompatBench('uniku', 1_000, 2), withCompatBench('uniku', 700, 2), {
      regressionThreshold: 0.1,
      improvementThreshold: 0.1,
    })

    expect(result.hasRegression).toBe(true)
    expect(result.rows[0]).toMatchObject({ change: -0.3, status: 'regression', owned: true })
  })

  it('reports rows present on only one side as new or removed without gating', () => {
    const result = compareBenchResults(withSingleBench(1_000, 1), withCompatBench('uniku', 1_000, 1), {
      regressionThreshold: 0.1,
      improvementThreshold: 0.1,
    })

    expect(result.hasRegression).toBe(false)
    expect(result.rows.map(({ key, status }) => ({ key, status }))).toEqual([
      { key: '__tests__/bench/compat.bench.ts > Generation > UUID v7 > uniku', status: 'new' },
      { key: '__tests__/bench/id.bench.ts > ID Generation > uuidv4', status: 'removed' },
    ])
  })

  it('aggregates repeated benchmark runs by their median throughput and RME', () => {
    const result = aggregateBenchResults([withSingleBench(100, 1), withSingleBench(300, 3), withSingleBench(200, 2)])

    const benchmark = collectBenchmarks(result).get('__tests__/bench/id.bench.ts > ID Generation > uuidv4')
    expect(benchmark).toMatchObject({
      hz: 200,
      rme: 2,
    })
    expect(benchmark?.withinActionRme).toBeCloseTo(145.2948)
    expect(result.history).toHaveLength(3)
  })

  it('rejects repetitions with different benchmark matrices', () => {
    const changedMatrix = withSingleBench(300, 3)
    changedMatrix.files[0].groups[0].benchmarks.push(bench('uuidv7', 200, 2))

    expect(() => aggregateBenchResults([withSingleBench(100, 1), changedMatrix])).toThrow('Benchmark matrix mismatch')
  })

  it('keeps a bounded action-level history when adding an aggregate run', () => {
    const firstAction = aggregateBenchResults([withSingleBench(100, 1), withSingleBench(200, 2)])
    const current = aggregateBenchResults([withSingleBench(300, 3), withSingleBench(400, 4)])
    const baseline = mergeBenchmarkHistory(undefined, firstAction, 3)

    const result = mergeBenchmarkHistory(baseline, current, 3)

    expect(result.history).toHaveLength(2)
    expect(result.history?.map((snapshot) => snapshot.files[0].groups[0].benchmarks[0].hz)).toEqual([150, 350])
    const benchmark = collectBenchmarks(result).get('__tests__/bench/id.bench.ts > ID Generation > uuidv4')
    expect(benchmark).toMatchObject({
      hz: 250,
    })
    expect(benchmark?.crossActionRme).toBeCloseTo(116.23584)
  })

  it('restarts the rolling history when the benchmark matrix changes', () => {
    const baseline = mergeBenchmarkHistory(
      undefined,
      aggregateBenchResults([withSingleBench(100, 1), withSingleBench(200, 2)]),
      3,
    )
    const extended = withSingleBench(300, 3)
    extended.files[0].groups[0].benchmarks.push(bench('uuidv5', 400, 4))

    const result = mergeBenchmarkHistory(baseline, aggregateBenchResults([extended]), 3)

    expect(result.history).toHaveLength(1)
    expect([...collectBenchmarks(result).keys()]).toEqual([
      '__tests__/bench/id.bench.ts > ID Generation > uuidv4',
      '__tests__/bench/id.bench.ts > ID Generation > uuidv5',
    ])
    expect(collectBenchmarks(result).get('__tests__/bench/id.bench.ts > ID Generation > uuidv4')).toMatchObject({
      hz: 300,
      crossActionRme: 0,
    })
  })

  it('uses cross-action dispersion when deciding whether a benchmark changed', () => {
    const baseline = withSingleBench(1_000, 1)
    baseline.files[0].groups[0].benchmarks[0].crossActionRme = 30

    const result = compareBenchResults(baseline, withSingleBench(800, 1), {
      regressionThreshold: 0.1,
      improvementThreshold: 0.1,
    })

    expect(result.rows[0]).toMatchObject({ combinedRme: 0.31, status: 'neutral' })
  })
})

describe('runtime comparison', () => {
  it('compares only uniku rows and puts the rows where Bun leads most first', () => {
    const results = (ulid: number, xid: number): BenchResults => ({
      files: [
        {
          filepath: '/repo/packages/uniku/__tests__/bench/compat.bench.ts',
          groups: [
            {
              fullName: '__tests__/bench/compat.bench.ts > Generation > ULID',
              benchmarks: [bench('uniku', ulid, 1), bench('npm', 1, 1)],
            },
            { fullName: '__tests__/bench/compat.bench.ts > Generation > XID', benchmarks: [bench('uniku', xid, 1)] },
          ],
        },
      ],
    })

    expect(compareRuntimes({ node: results(2_000, 1_000), bun: results(1_000, 3_000) })).toEqual([
      { name: 'Generation > XID', nodeOps: '1K', bunOps: '3K', ratio: 3, spread: 0 },
      { name: 'Generation > ULID', nodeOps: '2K', bunOps: '1K', ratio: 0.5, spread: 0 },
    ])
  })

  it('rejects runs that measured different rows', () => {
    expect(() =>
      compareRuntimes({ node: withCompatBench('uniku', 1, 1), bun: withCompatBench('other', 1, 1) }),
    ).toThrow('Benchmark matrix mismatch')
  })
})

describe('Vitest JSON report conversion', () => {
  function report(status: string, failureMessages: string[] = []) {
    return {
      success: status === 'passed',
      testResults: [
        {
          name: '/repo/packages/uniku/__tests__/bench/compat.bench.ts',
          status,
          assertionResults: [
            {
              fullName: 'Generation UUID v4',
              status,
              failureMessages,
              benchmarks: [
                {
                  name: 'Generation > UUID v4',
                  tasks: [
                    { name: 'uniku', rank: 1, latency: { mean: 0.0002, rme: 1.5 } },
                    { name: 'npm', rank: 2, latency: { mean: 0.0004, rme: 2.5 } },
                  ],
                },
              ],
            },
          ],
        },
      ],
    }
  }

  it('maps each benchmark run to a group keyed like the previous reporter output', () => {
    const results = benchResultsFromVitestReport(report('passed'))

    expect(results.files[0].groups[0].fullName).toBe('__tests__/bench/compat.bench.ts > Generation > UUID v4')
    const benchmarks = collectBenchmarks(results)
    expect(benchmarks.get('__tests__/bench/compat.bench.ts > Generation > UUID v4 > uniku')).toMatchObject({
      rank: 1,
      rme: 1.5,
    })
    expect(benchmarks.get('__tests__/bench/compat.bench.ts > Generation > UUID v4 > uniku')?.hz).toBeCloseTo(5_000_000)
    expect(benchmarks.get('__tests__/bench/compat.bench.ts > Generation > UUID v4 > npm')?.hz).toBeCloseTo(2_500_000)
  })

  it('rejects a report with a failed benchmark', () => {
    expect(() => benchResultsFromVitestReport(report('failed', ['TypeError: boom']))).toThrow(
      'Generation UUID v4: TypeError: boom',
    )
  })
})

function withSingleBench(hz: number, rme: number): BenchResults {
  return {
    files: [
      {
        filepath: '/repo/packages/uniku/__tests__/bench/id.bench.ts',
        groups: [
          {
            fullName: '__tests__/bench/id.bench.ts > ID Generation',
            benchmarks: [bench('uuidv4', hz, rme)],
          },
        ],
      },
    ],
  }
}

function withCompatBench(leaf: string, hz: number, rme: number): BenchResults {
  return {
    files: [
      {
        filepath: '/repo/packages/uniku/__tests__/bench/compat.bench.ts',
        groups: [
          {
            fullName: '__tests__/bench/compat.bench.ts > Generation > UUID v7',
            benchmarks: [bench(leaf, hz, rme)],
          },
        ],
      },
    ],
  }
}

describe('benchmark dispersion', () => {
  it('prefers multi-run dispersion over a single run RME', () => {
    expect(benchmarkDispersion({ name: 'uniku', hz: 1_000, rme: 0.2, rank: 1 })).toBe(0)
    expect(benchmarkDispersion({ name: 'uniku', hz: 1_000, rme: 0.2, rank: 1, withinActionRme: 6 })).toBe(6)
    expect(
      benchmarkDispersion({ name: 'uniku', hz: 1_000, rme: 0.2, rank: 1, withinActionRme: 6, crossActionRme: 11 }),
    ).toBe(11)
  })

  it('combines independent dispersions in quadrature', () => {
    expect(combineDispersion(0, 0)).toBe(0)
    expect(combineDispersion(3, 4)).toBeCloseTo(5)
    expect(combineDispersion(15, 15)).toBeCloseTo(Math.SQRT2 * 15)
  })

  it('builds the parity band multiplicatively around parity', () => {
    const looseSpread = combineDispersion(25, 25)
    expect(looseSpread).toBeCloseTo(35.4, 1)

    // Inside the band.
    expect(isRatioWithinDispersion(1.3, looseSpread)).toBe(true)
    expect(isRatioWithinDispersion(1 / 1.3, looseSpread)).toBe(true)

    // Outside the band.
    expect(isRatioWithinDispersion(3, combineDispersion(5, 5))).toBe(false)
    expect(isRatioWithinDispersion(1.5, looseSpread)).toBe(false)
  })

  it('gives a ratio and its reciprocal the same verdict', () => {
    // A symmetric absolute band would call 0.75x parity while calling its
    // reciprocal 1.33x a win.
    for (const spread of [10, 28.3, 50]) {
      for (const ratio of [1.05, 1.25, 1.5, 2, 4]) {
        expect(isRatioWithinDispersion(ratio, spread)).toBe(isRatioWithinDispersion(1 / ratio, spread))
      }
    }
  })

  it('does not collapse every ratio into parity when dispersion is large', () => {
    // A symmetric absolute band would call 0.001x parity at 100% spread.
    expect(isRatioWithinDispersion(0.001, 100)).toBe(false)
    expect(isRatioWithinDispersion(0.4, 100)).toBe(false)
    expect(isRatioWithinDispersion(1.5, 100)).toBe(true)
  })

  it('reports no parity-within-spread claim without dispersion data', () => {
    expect(isRatioWithinDispersion(1, 0)).toBe(false)
    expect(isRatioWithinDispersion(1.01, Number.NaN)).toBe(false)
  })
})
