import * as Effect from 'effect/Effect'
import { UniqueIdError } from 'uniku/errors'
import { tsid } from 'uniku/tsid'
import { CliError, fromUnikuError } from '@/src/domain/errors'

const RANDOM_BITS = 22
const DEFAULT_NODE_BITS = 10

export type TsidGenerateOptions = {
  readonly count: number
  readonly timestamp?: number
  readonly epoch?: number
  readonly node?: number
  readonly nodeBits?: number
  readonly counter?: number
}

export function generateTsid(options: TsidGenerateOptions): Effect.Effect<string[], CliError> {
  const nodeBits = options.nodeBits ?? DEFAULT_NODE_BITS
  const counterBits = RANDOM_BITS - nodeBits
  const counterRange = 2 ** counterBits

  // A node-bits value above the random bit budget leaves no counter range at
  // all; the library reports that as NODE_BITS_OUT_OF_RANGE instead.
  if (
    options.timestamp !== undefined &&
    options.counter !== undefined &&
    counterBits >= 0 &&
    options.counter >= counterRange
  ) {
    return Effect.fail(
      new CliError({
        code: 'COUNTER_OUT_OF_RANGE',
        message: `Counter must be inside the ${counterBits}-bit counter range`,
        hint: `Use a counter from 0 to ${counterRange - 1}, or lower --node-bits`,
      }),
    )
  }

  return Effect.try({
    try: () => {
      const ids: string[] = []

      if (options.timestamp === undefined) {
        const configuration =
          options.node !== undefined ||
          options.nodeBits !== undefined ||
          options.epoch !== undefined ||
          options.counter !== undefined
            ? {
                node: options.node,
                nodeBits: options.nodeBits,
                epoch: options.epoch,
                counter: options.counter,
              }
            : undefined
        for (let i = 0; i < options.count; i++) {
          ids.push(tsid.toString(tsid(configuration)))
        }
        return ids
      }

      // A fixed timestamp bypasses the library's shared sequence. Keep one node
      // for this batch and advance time when the explicit counter fills. A
      // caller-supplied counter is never reinterpreted: the loop always starts
      // from it and each ID steps by one.
      const start = options.counter ?? 0
      let node = options.node

      for (let i = 0; i < options.count; i++) {
        const step = start + i
        const value = tsid({
          msecs: options.timestamp + Math.floor(step / counterRange),
          epoch: options.epoch,
          counter: step % counterRange,
          node,
          nodeBits,
        })
        node ??= Number((value >> BigInt(counterBits)) & BigInt((1 << nodeBits) - 1))
        ids.push(tsid.toString(value))
      }
      return ids
    },
    catch: (err) => {
      if (err instanceof UniqueIdError) return fromUnikuError(err)
      return new CliError({ code: 'GENERATE_FAILED', message: String(err) })
    },
  })
}
