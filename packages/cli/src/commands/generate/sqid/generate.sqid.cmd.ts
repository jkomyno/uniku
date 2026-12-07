import { Argument, Command, Flag } from 'effect/cli'
import { SQID_LANGUAGE_LIST } from '@/src/domain/constants'
import { countFlag, jsonFlag } from '../generate.flags'
import { runGenerateSqid } from './generate.sqid.handler'

const numbers = Argument.Int('numbers').pipe(
  Argument.withDescription('Non-negative integers to encode, e.g. 1 2 3'),
  Argument.atLeast(1),
)

// Stays `Flag.String`, like `--node`, so a bad code fails with a coded CliError
// instead of a framework parse dump that would break `--json`.
const language = Flag.String('language').pipe(
  Flag.withDescription(`Profanity language to avoid, repeatable: ${SQID_LANGUAGE_LIST}`),
  Flag.atLeast(0),
)

const alphabet = Flag.String('alphabet').pipe(
  Flag.withDescription('Custom alphabet (at least 3 unique ASCII characters)'),
  Flag.optional,
)

const minLength = Flag.Int('min-length').pipe(Flag.withDescription('Minimum ID length (0-255)'), Flag.optional)

export const generateCmd$Sqid = Command.make(
  'sqid',
  { count: countFlag, json: jsonFlag, numbers, language, alphabet, minLength },
  runGenerateSqid,
).pipe(
  Command.withDescription('Generate Sqids from non-negative integers'),
  Command.withExamples([
    { command: 'uniku sqid 1 2 3', description: 'Encode the numbers 1, 2, and 3 as one Sqid' },
    { command: 'uniku sqid 1 2 3 --language en --language de', description: 'Avoid English and German words' },
    {
      command: 'uniku sqid 42 --min-length 10 --alphabet abcdef',
      description: 'Pad to 10 characters from a custom alphabet',
    },
  ]),
)
