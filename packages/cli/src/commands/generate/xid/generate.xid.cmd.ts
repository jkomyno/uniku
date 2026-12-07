import { Command, Flag } from 'effect/cli'
import { countFlag, jsonFlag, timestampFlag } from '../generate.flags'
import { runGenerateXid } from './generate.xid.handler'

const counter = Flag.String('counter').pipe(Flag.withDescription('Counter (0 to 16777215)'), Flag.optional)

export const generateCmd$Xid = Command.make(
  'xid',
  { count: countFlag, json: jsonFlag, timestamp: timestampFlag, counter },
  runGenerateXid,
).pipe(
  Command.withDescription('Generate XIDs'),
  Command.withExamples([
    { command: 'uniku xid -n 5 --json', description: 'Generate 5 XIDs as a JSON array' },
    {
      command: 'uniku xid --timestamp 1720000000000',
      description: 'Generate an XID for a fixed Unix timestamp (ms)',
    },
    {
      command: 'uniku xid --timestamp 1720000000000 --counter 0',
      description: 'Generate an XID with a fixed counter',
    },
  ]),
)
