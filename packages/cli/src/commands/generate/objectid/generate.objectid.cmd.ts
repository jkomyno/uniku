import { Command, Flag } from 'effect/cli'
import { countFlag, jsonFlag, timestampFlag } from '../generate.flags'
import { runGenerateObjectid } from './generate.objectid.handler'

const counter = Flag.String('counter').pipe(Flag.withDescription('Counter (0 to 16777215)'), Flag.optional)

export const generateCmd$Objectid = Command.make(
  'objectid',
  { count: countFlag, json: jsonFlag, timestamp: timestampFlag, counter },
  runGenerateObjectid,
).pipe(
  Command.withDescription('Generate MongoDB ObjectIDs'),
  Command.withExamples([
    { command: 'uniku objectid -n 5 --json', description: 'Generate 5 ObjectIDs as a JSON array' },
    {
      command: 'uniku objectid --timestamp 1720000000000',
      description: 'Generate an ObjectID for a fixed Unix timestamp (ms)',
    },
    {
      command: 'uniku objectid --timestamp 1720000000000 --counter 0',
      description: 'Generate an ObjectID with a fixed counter',
    },
  ]),
)
