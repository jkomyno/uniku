import * as Effect from 'effect/Effect'
import type * as Option from 'effect/Option'
import { generateXid } from '@/src/generators/xid'
import { idsOutput, OutputService } from '@/src/services/OutputService'
import { parseOptionalCounter, parseOptionalTimestampMs } from '../generate.parse'

export type GenerateXidParams = {
  readonly count: number
  readonly json: boolean
  readonly timestamp: Option.Option<string>
  readonly counter: Option.Option<string>
}

export const runGenerateXid = Effect.fn('cli.generate.xid')(function* ({
  count,
  json,
  timestamp: timestampInput,
  counter: counterInput,
}: GenerateXidParams) {
  const output = yield* OutputService
  const timestamp = yield* parseOptionalTimestampMs(timestampInput)
  const counter = yield* parseOptionalCounter(counterInput)
  const ids = yield* generateXid({ count, timestamp, counter })
  yield* output.write(idsOutput(ids), { json })
})
