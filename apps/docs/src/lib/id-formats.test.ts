import { describe, expect, it } from 'vitest'
import { DEFAULT_GENERATION_OPTIONS, FORMAT_KEYS, type FormatFacts, describeFormat } from './id-formats'
import { generateSamples, sampleBytes, sampleTimestamp } from './id-samples'

/**
 * The registry states bit budgets. These tests hold those numbers against what
 * uniku actually emits, so a format cannot drift from its description.
 */

describe('format registry', () => {
  it.each(FORMAT_KEYS)('predicts the text length of %s', (key) => {
    const facts = describeFormat(key, DEFAULT_GENERATION_OPTIONS)
    const [sample] = generateSamples(key, DEFAULT_GENERATION_OPTIONS, 1)

    expect(sample).toBeDefined()
    if (!facts.charLengthIsFixed) {
      expect(sample!.length).toBeLessThanOrEqual(facts.charLength)
      return
    }
    expect(sample).toHaveLength(facts.charLength)
  })

  it.each(FORMAT_KEYS)('predicts the byte length of %s', (key) => {
    const facts = describeFormat(key, DEFAULT_GENERATION_OPTIONS)
    const [sample] = generateSamples(key, DEFAULT_GENERATION_OPTIONS, 1)
    const hex = sampleBytes(key, sample!)

    expect(hex?.split(' ').filter(Boolean) ?? []).toHaveLength(facts.storageBytes)
  })

  it.each(FORMAT_KEYS)('offers a clock exactly when %s embeds one', (key) => {
    const facts = describeFormat(key, DEFAULT_GENERATION_OPTIONS)
    const [sample] = generateSamples(key, DEFAULT_GENERATION_OPTIONS, 1)
    const before = Date.now()
    const timestamp = sampleTimestamp(key, sample!)

    if (!facts.timeOrdered) {
      expect(timestamp).toBeNull()
      return
    }
    const widthMs = facts.bucketWidthMs ?? 1000
    expect(timestamp).not.toBeNull()
    expect(Math.abs(before - timestamp!)).toBeLessThan(2 * widthMs + 1000)
  })

  it('never claims more variable bits than the identifier carries', () => {
    for (const key of FORMAT_KEYS) {
      const facts = describeFormat(key, DEFAULT_GENERATION_OPTIONS)

      if (facts.budget.renderedBits > 0) {
        expect(facts.collisionBits).toBeLessThanOrEqual(facts.budget.renderedBits)
      }
    }
  })

  it('grows the nanoid collision space with each character of a 16-letter alphabet', () => {
    const options = { ...DEFAULT_GENERATION_OPTIONS, nanoidAlphabet: '0123456789abcdef' }
    const short = describeFormat('nanoid', { ...options, nanoidSize: 8 })
    const long = describeFormat('nanoid', { ...options, nanoidSize: 9 })

    expect(long.collisionBits - short.collisionBits).toBeCloseTo(4, 10)
    expect(long.charLength).toBe(short.charLength + 1)
  })

  it.each(FORMAT_KEYS.filter((key) => describeFormat(key, DEFAULT_GENERATION_OPTIONS).monotonic))(
    'writes %s in creation order',
    (key) => {
      const facts = describeFormat(key, DEFAULT_GENERATION_OPTIONS)
      const ids = generateSamples(key, DEFAULT_GENERATION_OPTIONS, 8)
      const ordered = orderFor(facts, ids)

      expect(ordered).toStrictEqual(ids)
    },
  )
})

/** TSID stores as an integer, so its text sorts differently than its value. */
function orderFor(facts: FormatFacts, ids: readonly string[]): string[] {
  if (facts.column !== 'integer') {
    return [...ids].sort()
  }
  return [...ids].map(BigInt).sort().map(String)
}
