import { Command } from 'effect/cli'
import { countFlag, jsonFlag, lowercaseFlag, timestampFlag } from '../generate.flags'
import { runGenerateUlid } from './generate.ulid.handler'

export const generateCmd$Ulid = Command.make(
  'ulid',
  { count: countFlag, json: jsonFlag, timestamp: timestampFlag, lowercase: lowercaseFlag },
  runGenerateUlid,
).pipe(
  Command.withDescription('Generate ULIDs'),
  Command.withExamples([
    { command: 'uniku ulid -n 10 --json', description: 'Generate 10 ULIDs as a JSON array' },
    { command: 'uniku ulid --timestamp 1720000000000', description: 'Generate a ULID for a fixed Unix timestamp (ms)' },
  ]),
)
