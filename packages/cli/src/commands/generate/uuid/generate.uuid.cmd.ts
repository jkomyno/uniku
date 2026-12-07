import { Command, Flag } from 'effect/cli'
import { UUID_VERSION_DEFAULT } from '@/src/domain/constants'
import { countFlag, jsonFlag, lowercaseFlag, timestampFlag } from '../generate.flags'
import { runGenerateUuid } from './generate.uuid.handler'

const version = Flag.ChoiceWithValue('uuid-version', [
  ['4', 4],
  ['5', 5],
  ['7', 7],
  ['8', 8],
] as const).pipe(
  Flag.withAlias('v'),
  Flag.withDescription('UUID version: 4, 5, 7, 8'),
  Flag.withDefault(UUID_VERSION_DEFAULT),
)

const name = Flag.String('name').pipe(
  Flag.withDescription('Name to derive a UUID v5 from (requires -v 5)'),
  Flag.optional,
)

const namespace = Flag.String('namespace').pipe(
  Flag.withDescription('UUID v5 namespace: dns, url, oid, x500, or a UUID (requires -v 5)'),
  Flag.optional,
)

const payload = Flag.String('payload').pipe(
  Flag.withDescription('16 payload bytes to encode (requires -v 8)'),
  Flag.optional,
)

const payloadEncoding = Flag.Literals('payload-encoding', ['hex', 'base64'] as const).pipe(
  Flag.withDescription('How --payload is encoded'),
  Flag.withDefault('hex'),
)

const counter = Flag.String('counter').pipe(
  Flag.withDescription('Unsigned 32-bit counter (requires -v 7)'),
  Flag.optional,
)

export const generateCmd$Uuid = Command.make(
  'uuid',
  {
    count: countFlag,
    json: jsonFlag,
    version,
    lowercase: lowercaseFlag,
    name,
    namespace,
    payload,
    payloadEncoding,
    timestamp: timestampFlag,
    counter,
  },
  runGenerateUuid,
).pipe(
  Command.withDescription('Generate UUIDs (v4, v5, v7, or v8)'),
  Command.withExamples([
    { command: 'uniku uuid -n 5 --json', description: 'Generate 5 UUIDs as a JSON array (machine-readable)' },
    { command: 'uniku uuid -v 7', description: 'Generate a time-sortable UUID v7' },
    {
      command: 'uniku uuid -v 5 --namespace dns --name example.com',
      description: 'Derive the name-based UUID v5 for example.com',
    },
    {
      command: 'uniku uuid -v 8 --payload 0123456789abcdef0123456789abcdef',
      description: 'Encode 16 payload bytes as a UUID v8',
    },
    {
      command: 'uniku uuid -v 7 --timestamp 1720000000000 --counter 42',
      description: 'Generate a UUID v7 for a fixed timestamp and counter',
    },
    { command: 'uniku uuid', description: 'Generate one random UUID v4' },
  ]),
)
