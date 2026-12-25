/**
 * Check that the packaged binary behaves like the CLI source.
 *
 * The binary leaves out parts of the Bun runtime, and a missing part fails only when it is called,
 * so this runs every command.
 *
 * Usage:
 *   bun scripts/build-binary.ts && bun scripts/smoke-binary.ts
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ARTIFACT_NAME, BINARY_NAME } from './artifact'

const TYPES = ['uuid', 'ulid', 'typeid', 'nanoid', 'cuid', 'ksuid', 'objectid', 'tsid', 'xid', 'sqid']
const COMMANDS = ['generate', 'validate', 'inspect', ...TYPES]
const LANGUAGES = ['ar', 'de', 'en', 'es', 'fr', 'hi', 'it', 'ja', 'ko', 'pt', 'ru', 'zh']

const workDir = mkdtempSync(join(tmpdir(), 'uniku-smoke-'))
const binary = join(workDir, BINARY_NAME)

function run(command: string[], stdin = '') {
  const { stdout, stderr, exitCode } = Bun.spawnSync(command, {
    env: { ...process.env, NO_COLOR: '1', NO_UPDATE_NOTIFIER: '1' },
    stdin: Buffer.from(stdin),
  })
  return { stdout: stdout.toString(), stderr: stderr.toString(), exitCode }
}

function fail(message: string): never {
  throw new Error(message)
}

/** Run the binary and the source with the same arguments. Both must print and exit the same way. */
function expectSameAsSource(args: string[], stdin?: string): void {
  const actual = run([binary, ...args], stdin)
  const expected = run(['bun', 'src/bin.ts', ...args], stdin)
  if (!Bun.deepEquals(actual, expected)) {
    fail(
      `"uniku ${args.join(' ')}" differs from the source.\nBinary: ${Bun.inspect(actual)}\nSource: ${Bun.inspect(expected)}`,
    )
  }
}

function generate(type: string): string {
  // A Sqid encodes its input, so it takes numbers instead of a count.
  const args = type === 'sqid' ? ['1', '2', '3'] : ['--count', '3']
  const { stdout, stderr, exitCode } = run([binary, type, ...args])
  if (exitCode !== 0) fail(`"uniku ${type}" exited with code ${exitCode}: ${stderr}`)
  return stdout
}

/**
 * Run a command on a terminal, which starts the update check, and read the check's cache.
 * A request that fails still writes the cache, without a version. A slow one writes nothing.
 */
async function expectUpdateCheckNotToFail(): Promise<void> {
  // Each of these turns the update check off.
  const optOuts = {
    CI: undefined,
    CONTINUOUS_INTEGRATION: undefined,
    NODE_ENV: undefined,
    NO_UPDATE_NOTIFIER: undefined,
  }
  const terminal = { cols: 80, rows: 24, data: () => {} }
  const child = Bun.spawn([binary, 'ulid'], { env: { ...process.env, ...optOuts, TMPDIR: workDir }, terminal })
  if ((await child.exited) !== 0) fail('"uniku ulid" failed on a terminal')

  const cacheFile = readdirSync(workDir).find((name) => name.startsWith('uniku-update-check'))
  const cache = cacheFile ? readFileSync(join(workDir, cacheFile), 'utf8') : undefined
  if (cache && !cache.includes('latestVersion')) fail(`The update check could not reach npm: ${cache}`)
  console.log(`Update check: ${cache ?? 'no answer within the time limit'}`)
}

try {
  const { exitCode, stderr } = run(['tar', '-xzf', `dist/${ARTIFACT_NAME}.tar.gz`, '-C', workDir])
  if (exitCode !== 0) fail(`Could not extract the archive: ${stderr}`)

  for (const args of [
    ['--version'],
    ['--help'],
    ...COMMANDS.map((command) => [command, '--help']),
    ...['bash', 'zsh', 'fish'].map((shell) => ['--completions', shell]),
    ['uuid', '-v', '5', '--namespace', 'dns', '--name', 'example.com'],
    ['uuid', '-v', '8', '--payload', '0123456789abcdef0123456789abcdef'],
    ['sqid', '1', '2', '3', ...LANGUAGES.flatMap((language) => ['--language', language])],
    ['uuid', '--count', '-1'],
    ['nanoid', '--length', '0'],
    ['inspect', 'not-an-id'],
    ['validate', 'not-an-id', '--type', 'uuid', '--json'],
    ['unknown-command'],
  ]) {
    expectSameAsSource(args)
  }

  for (const type of TYPES) {
    const ids = generate(type)
    const [id = fail(`"uniku ${type}" printed nothing`)] = ids.split('\n')
    if (run([binary, 'validate', '--type', type, '--stdin'], ids).exitCode !== 0)
      fail(`Rejected its own ${type}: ${ids}`)
    expectSameAsSource(['validate', '--type', type, '--stdin', '--json'], ids)
    expectSameAsSource(['inspect', '--type', type, '--json', id])
    expectSameAsSource(['inspect', '--type', type, id])
  }

  await expectUpdateCheckNotToFail()
  console.log(`${ARTIFACT_NAME} matches the source`)
} finally {
  rmSync(workDir, { recursive: true, force: true })
}
