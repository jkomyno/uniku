import { describe, expect, it } from 'vitest'
import { forecastCollisions, log10CapacityAt } from './id-collision'
import { DEFAULT_GENERATION_OPTIONS, type FormatFacts, describeFormat } from './id-formats'
import { rankFormats } from './id-picker'
import { generateSamples } from './id-samples'

/**
 * The forecast is a closed-form birthday bound, so it is checked two ways: an
 * exact product over the draws it approximates, and a Monte Carlo run of the real
 * generator in a space small enough to collide by accident.
 */

/** Exact probability that `draws` values from a `space` collide at least once. */
function exactCollisionProbability(draws: number, space: number): number {
  let distinct = 1
  for (let index = 0; index < draws; index += 1) {
    distinct *= 1 - index / space
  }
  return 1 - distinct
}

function withCollisionBits(collisionBits: number, bucketWidthMs: number | null): FormatFacts {
  return {
    ...describeFormat('nanoid', DEFAULT_GENERATION_OPTIONS),
    label: 'synthetic',
    collisionBits,
    bucketWidthMs,
  }
}

/** Three characters of a 16-letter alphabet, so the space is 12 bits wide. */
const sampleOptions = {
  ...DEFAULT_GENERATION_OPTIONS,
  nanoidSize: 3,
  nanoidAlphabet: '0123456789abcdef',
}

describe('collision forecast', () => {
  it('matches the exact birthday product in a space small enough to enumerate', () => {
    const facts = withCollisionBits(20, null)

    for (const draws of [50, 500, 1200]) {
      const forecast = forecastCollisions(facts, { totalIds: draws, peakRate: 1 })
      const exact = exactCollisionProbability(draws, 2 ** 20)

      // Poisson approximates the exact product; they part by about 1e-5 here.
      expect(10 ** forecast.log10Probability / exact).toBeCloseTo(1, 2)
    }
  })

  it('spends the budget exactly at the capacity it predicts', () => {
    const budget = -12
    const unclocked = withCollisionBits(64, null)
    const clocked = withCollisionBits(73, 1)

    for (const [facts, demand] of [
      [unclocked, { totalIds: 1, peakRate: 1 }],
      [clocked, { totalIds: 1, peakRate: 4_000 }],
    ] as const) {
      const capacity = 10 ** log10CapacityAt(facts, demand, budget)
      const forecast = forecastCollisions(facts, { ...demand, totalIds: capacity })

      expect(forecast.log10Probability).toBeCloseTo(budget, 3)
    }
  })

  it('scales capacity by one less than the bucket population', () => {
    // A clocked format holds `n x (k - 1) / (2 x 2^b) = target`, so three IDs per
    // bucket carry half what two carry.
    const clocked = withCollisionBits(73, 1)
    const threePerBucket = log10CapacityAt(clocked, { totalIds: 1, peakRate: 3_000 }, -12)
    const twoPerBucket = log10CapacityAt(clocked, { totalIds: 1, peakRate: 2_000 }, -12)

    expect(twoPerBucket - threePerBucket).toBeCloseTo(Math.log10(2), 6)
  })

  it('reports unbounded capacity when a rate fits one ID per bucket', () => {
    const clocked = withCollisionBits(73, 1)

    expect(log10CapacityAt(clocked, { totalIds: 1e9, peakRate: 1_000 }, -12)).toBe(Infinity)
  })

  it('keeps every fitting row at or above the demand mark', () => {
    // The bar and the verdict read from one model, so they cannot disagree.
    for (const peakRate of [1, 1_000, 1e6]) {
      for (const totalIds of [1e6, 1e9, 1e12]) {
        const rows = rankFormats({
          demand: { totalIds, peakRate },
          column: 'any',
          needsCreationOrder: true,
          log10RiskBudget: -12,
          options: DEFAULT_GENERATION_OPTIONS,
        })

        for (const row of rows) {
          if (row.verdict !== 'fits') {
            continue
          }
          expect(row.log10Capacity).toBeGreaterThanOrEqual(Math.log10(totalIds) - 1e-6)
          expect(row.forecast.log10Probability).toBeLessThanOrEqual(-12 + 1e-6)
        }
      }
    }
  })

  it('divides a clocked format into buckets, making the same count safer', () => {
    const clocked = withCollisionBits(22, 1)
    const crowded = forecastCollisions(clocked, { totalIds: 1e9, peakRate: 1e6 })
    const calm = forecastCollisions(clocked, { totalIds: 1e9, peakRate: 2 })

    expect(crowded.idsPerBucket).toBe(1000)
    expect(crowded.log10Probability).toBeGreaterThan(-1)
    expect(calm.idsPerBucket).toBe(1)
    expect(calm.log10Probability).toBe(-Infinity)
  })

  it('treats a format without a clock as one bucket', () => {
    const unclocked = withCollisionBits(22, null)
    const forecast = forecastCollisions(unclocked, { totalIds: 1e9, peakRate: 2 })

    expect(forecast.log10Probability).toBe(0)
  })

  it('agrees with the generator when the space is small enough to collide', () => {
    // Nanoid over a 16-letter alphabet draws exactly 4 bits per character.
    const facts = describeFormat('nanoid', sampleOptions)
    const draws = 80
    const trials = 2000
    const modelled = 10 ** forecastCollisions(facts, { totalIds: draws, peakRate: 1 }).log10Probability

    expect(facts.collisionBits).toBe(12)

    let collisions = 0
    for (let trial = 0; trial < trials; trial += 1) {
      const batch = new Set(generateSamples('nanoid', sampleOptions, draws))
      if (batch.size !== draws) {
        collisions += 1
      }
    }
    const observed = collisions / trials
    const sigma = Math.sqrt((modelled * (1 - modelled)) / trials)

    expect(Math.abs(observed - modelled)).toBeLessThan(4 * sigma)
  })
})

describe('ranking', () => {
  it('puts the formats that clear the request first and keeps the rest visible', () => {
    const rows = rankFormats({
      demand: { totalIds: 1e9, peakRate: 1e4 },
      column: 'any',
      needsCreationOrder: true,
      log10RiskBudget: -12,
      options: DEFAULT_GENERATION_OPTIONS,
    })

    expect(rows).toHaveLength(10)
    const verdicts = rows.map((row) => row.verdict)
    const lastFit = verdicts.lastIndexOf('fits')

    expect(verdicts.slice(0, lastFit + 1).every((verdict) => verdict === 'fits')).toBe(true)
    expect(rows[0]?.missed).toBeNull()
    expect(rows.some((row) => row.missed?.kind === 'creation-order')).toBe(true)
  })

  it('rejects a format that cannot land in the requested column', () => {
    const rows = rankFormats({
      demand: { totalIds: 100, peakRate: 1 },
      column: 'integer',
      needsCreationOrder: false,
      log10RiskBudget: -6,
      options: DEFAULT_GENERATION_OPTIONS,
    })

    expect(rows.filter((row) => row.missed === null).map((row) => row.facts.key)).toStrictEqual(['tsid'])
  })
})
