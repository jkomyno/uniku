import * as Effect from 'effect/Effect'
import * as Option from 'effect/Option'
import { generateUuid } from '@/src/generators/uuid'
import { idsOutput, OutputService } from '@/src/services/OutputService'
import { parseOptionalCounter, parseOptionalTimestampMs } from '../generate.parse'

export type GenerateUuidParams = {
  readonly count: number
  readonly json: boolean
  readonly version: 4 | 5 | 7 | 8
  readonly lowercase: boolean
  readonly name: Option.Option<string>
  readonly namespace: Option.Option<string>
  readonly payload: Option.Option<string>
  readonly payloadEncoding: 'hex' | 'base64'
  readonly timestamp: Option.Option<string>
  readonly counter: Option.Option<string>
}

export const runGenerateUuid = Effect.fn('cli.generate.uuid')(function* ({
  count,
  json,
  version,
  lowercase,
  name,
  namespace,
  payload,
  payloadEncoding,
  timestamp: timestampInput,
  counter: counterInput,
}: GenerateUuidParams) {
  const output = yield* OutputService
  const timestamp = yield* parseOptionalTimestampMs(timestampInput)
  const counter = yield* parseOptionalCounter(counterInput)
  const ids = yield* generateUuid({
    count,
    version,
    lowercase,
    name: Option.getOrUndefined(name),
    namespace: Option.getOrUndefined(namespace),
    payload: Option.getOrUndefined(payload),
    payloadEncoding,
    timestamp,
    counter,
  })
  yield* output.write(idsOutput(ids), { json })
})
