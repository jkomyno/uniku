import { type CollisionForecast, type Demand, forecastCollisions, log10CapacityAt } from './id-collision'
import { type ColumnKind, type FormatFacts, type GenerationOptions, describeAllFormats } from './id-formats'

/**
 * Ranks every format against one workload. The verdict is computed, never
 * written: a row fits when its column, its sort order, and its collision odds at
 * the requested size all clear the request.
 */

export interface PickRequest {
  readonly demand: Demand
  readonly column: ColumnKind | 'any'
  readonly needsCreationOrder: boolean
  /** log10 of the largest collision probability the caller accepts. */
  readonly log10RiskBudget: number
  readonly options: GenerationOptions
}

export type Verdict = 'fits' | 'over-budget' | 'wrong-shape'

/** The requirements a row can miss. */
export type Missed = 'column' | 'a clock' | 'budget'

export interface PickRow {
  readonly facts: FormatFacts
  readonly forecast: CollisionForecast
  /** log10 of the population this format carries under the risk budget. Infinite when collision is impossible. */
  readonly log10Capacity: number
  readonly verdict: Verdict
  /** The first requirement this row misses, or null when nothing is missing. */
  readonly missed: Missed | null
}

function judge(facts: FormatFacts, request: PickRequest, forecast: CollisionForecast): Missed | null {
  if (request.column !== 'any' && facts.column !== request.column) {
    return 'column'
  }
  if (request.needsCreationOrder && !facts.timeOrdered) {
    return 'a clock'
  }
  if (forecast.log10Probability > request.log10RiskBudget) {
    return 'budget'
  }
  return null
}

function verdictFor(missed: Missed | null): Verdict {
  if (missed === null) {
    return 'fits'
  }
  return missed === 'budget' ? 'over-budget' : 'wrong-shape'
}

export function rankFormats(request: PickRequest): PickRow[] {
  const rows = describeAllFormats(request.options).map((facts) => {
    const forecast = forecastCollisions(facts, request.demand)
    const missed = judge(facts, request, forecast)
    return {
      facts,
      forecast,
      log10Capacity: log10CapacityAt(facts, request.demand, request.log10RiskBudget),
      verdict: verdictFor(missed),
      missed,
    }
  })

  return rows.sort((left, right) => {
    if (left.verdict !== right.verdict) {
      return left.verdict === 'fits' ? -1 : right.verdict === 'fits' ? 1 : 0
    }
    const byRisk = left.forecast.log10Probability - right.forecast.log10Probability
    return byRisk === 0 ? left.facts.storageBytes - right.facts.storageBytes : byRisk
  })
}
