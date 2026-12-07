import * as Effect from 'effect/Effect'
import type * as Option from 'effect/Option'
import { generateTsid } from '@/src/generators/tsid'
import { idsOutput, OutputService } from '@/src/services/OutputService'
import {
  parseOptionalCounter,
  parseOptionalEpoch,
  parseOptionalNode,
  parseOptionalNodeBits,
  parseOptionalTimestampMs,
} from '../generate.parse'

export type GenerateTsidParams = {
  readonly count: number
  readonly json: boolean
  readonly timestamp: Option.Option<string>
  readonly epoch: Option.Option<string>
  readonly node: Option.Option<string>
  readonly nodeBits: Option.Option<string>
  readonly counter: Option.Option<string>
}

export const runGenerateTsid = Effect.fn('cli.generate.tsid')(function* ({
  count,
  json,
  timestamp: timestampInput,
  epoch: epochInput,
  node: nodeInput,
  nodeBits: nodeBitsInput,
  counter: counterInput,
}: GenerateTsidParams) {
  const output = yield* OutputService
  const timestamp = yield* parseOptionalTimestampMs(timestampInput)
  const epoch = yield* parseOptionalEpoch(epochInput)
  const node = yield* parseOptionalNode(nodeInput)
  const nodeBits = yield* parseOptionalNodeBits(nodeBitsInput)
  const counter = yield* parseOptionalCounter(counterInput)
  const ids = yield* generateTsid({ count, timestamp, epoch, node, nodeBits, counter })
  yield* output.write(idsOutput(ids), { json })
})
