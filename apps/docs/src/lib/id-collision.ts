import { poissonDistribution } from 'knotkit/distribution'
import type { FormatFacts } from './id-formats'

/**
 * Collision odds for one format under one workload.
 *
 * Random answers are a birthday problem, so the risk depends on how many IDs
 * share a time bucket, not on how many exist in total. A format with a clock
 * splits the workload into buckets; only pairs inside one bucket can collide, and
 * they draw from `collisionBits`. The expected number of pairs that share a space
 * is `buckets x C(idsPerBucket, 2) / 2^collisionBits`, and the number of
 * collisions is Poisson with that mean. `knotkit` evaluates the zero-collision
 * mass; the forecast reports its complement.
 */

export interface Demand {
  /** Every ID the system will ever mint. */
  readonly totalIds: number
  /** IDs per second at the busiest moment. */
  readonly peakRate: number
}

export interface CollisionForecast {
  /** IDs sharing the busiest bucket. */
  readonly idsPerBucket: number
  /** log10 of the probability that at least one pair collides. */
  readonly log10Probability: number
}

const LOG10_2 = Math.log10(2)

/** knotkit caps a Poisson mean at 100,000, and a mean near 700 already rounds the risk to 1. */
const MAX_MEAN = 700

/**
 * How many IDs share the busiest bucket. A format with no clock draws every ID
 * from one space, so the whole population competes at once.
 */
function bucketLoad(facts: FormatFacts, demand: Demand) {
  if (facts.bucketWidthMs === null) {
    return { idsPerBucket: Math.max(demand.totalIds, 0), buckets: 1 }
  }
  const idsPerBucket = Math.max((demand.peakRate * facts.bucketWidthMs) / 1000, 1)
  return { idsPerBucket, buckets: Math.max(demand.totalIds, 0) / idsPerBucket }
}

export function forecastCollisions(facts: FormatFacts, demand: Demand): CollisionForecast {
  const { idsPerBucket, buckets } = bucketLoad(facts, demand)
  const pairsPerBucket = (idsPerBucket * (idsPerBucket - 1)) / 2
  const log10Mean = Math.log10(buckets) + Math.log10(pairsPerBucket) - facts.collisionBits * LOG10_2

  if (!Number.isFinite(log10Mean)) {
    return { idsPerBucket, log10Probability: -Infinity }
  }

  const mean = Math.min(10 ** log10Mean, MAX_MEAN)
  const probability = poissonDistribution({ mean }).survivalProbability(0)

  return { idsPerBucket, log10Probability: probability > 0 ? Math.log10(probability) : log10Mean }
}

/**
 * log10 of the largest population that stays under `log10Target` of any
 * collision, at this demand. Inverting `forecastCollisions`, so the number this
 * returns is the point where that forecast crosses the budget.
 *
 * A format without a clock draws every ID from one space, so `n^2 / 2N = target`
 * and the capacity depends only on its bit budget. A format with a clock fixes
 * the bucket population from the rate instead, so `n x (k - 1) / (2 x 2^b) = target`,
 * and the same bits carry a population that grows as the rate falls. A rate that
 * fits one ID per bucket makes collision impossible and the capacity unbounded.
 */
export function log10CapacityAt(facts: FormatFacts, demand: Demand, log10Target: number): number {
  const log10Space = facts.collisionBits * LOG10_2

  if (facts.bucketWidthMs === null) {
    return (log10Space + log10Target + LOG10_2) / 2
  }

  const perBucket = Math.max((demand.peakRate * facts.bucketWidthMs) / 1000, 1)
  if (perBucket <= 1) {
    return Infinity
  }
  return log10Space + log10Target + LOG10_2 - Math.log10(perBucket - 1)
}
