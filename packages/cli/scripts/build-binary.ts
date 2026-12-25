/**
 * Compile the CLI into a standalone binary for the platform this runs on.
 *
 * Usage:
 *   bun scripts/build-binary.ts    # writes dist/uniku-<platform>-<arch>.tar.gz
 *
 * Bun can only compile ahead of time for the current platform, so releases build each binary on
 * its own runner.
 */

import * as BunRuntime from '@effect/platform-bun/BunRuntime'
import * as BunServices from '@effect/platform-bun/BunServices'
import { Console, Effect } from 'effect'
import { ARTIFACT_NAME, BINARY_NAME } from './artifact'
import { exec } from './exec'

/**
 * Parts of the Bun runtime that the CLI never calls. Bun cannot tell on its own, because Effect
 * passes built-in objects around in ways that hide which members it uses.
 *
 * Using a removed part fails only when it is called. Run `scripts/smoke-binary.ts` after a change
 * here, or after an Effect or Bun upgrade.
 */
const UNUSED_RUNTIME_FEATURES: Bun.Build.TrimFeature[] = [
  'archive',
  'brotli',
  'bundler',
  'color',
  'diff',
  'html-rewriter',
  'http3',
  'image',
  'inspector',
  'interpreter',
  'markdown',
  'native-code',
  'redis',
  's3',
  'serve',
  'spawn',
  'temporal',
  'xml',
]

// ── Build steps ─────────────────────────────────────────────────────

const compile = (outFile: string) =>
  Effect.tryPromise({
    try: () =>
      Bun.build({
        entrypoints: ['./src/bin.ts'],
        target: 'bun',
        minify: true,
        define: { __STANDALONE_BINARY__: 'true' },
        compile: {
          outfile: outFile,
          aot: true,
          functionSource: false,
          // Bun ships locale data for Linux only. Help text needs `Intl.Segmenter`, but not other languages.
          trim: { remove: UNUSED_RUNTIME_FEATURES, locales: ['en'] },
        },
      }),
    catch: (cause) => new Error(`Bun could not compile the CLI: ${Bun.inspect(cause)}`, { cause }),
  })

const computeSha256 = (filePath: string) =>
  Effect.gen(function* () {
    const file = Bun.file(filePath)
    const buffer = yield* Effect.promise(() => file.arrayBuffer())
    const hasher = new Bun.CryptoHasher('sha256')
    hasher.update(buffer)
    return hasher.digest('hex')
  })

// ── Main program ────────────────────────────────────────────────────

const program = Effect.gen(function* () {
  const outDir = 'dist'
  const outFile = `${outDir}/${ARTIFACT_NAME}`
  const packageDir = `${outDir}/${ARTIFACT_NAME}-package`
  const packageBinary = `${packageDir}/${BINARY_NAME}`

  yield* Console.log(`Building CLI binary`)
  yield* Console.log(`  Output:   ${outFile}`)
  yield* Console.log('')

  // 1. Ensure output directory exists
  yield* exec('mkdir -p dist', 'mkdir', '-p', outDir)

  // 2. Compile binary
  yield* compile(outFile)

  // 3. Create tarball
  yield* exec(`rm -rf ${packageDir}`, 'rm', '-rf', packageDir)
  yield* exec(`mkdir -p ${packageDir}`, 'mkdir', '-p', packageDir)
  yield* exec(`cp ${ARTIFACT_NAME} → ${BINARY_NAME}`, 'cp', outFile, packageBinary)
  yield* exec(`chmod +x ${BINARY_NAME}`, 'chmod', '+x', packageBinary)

  const tarball = `${ARTIFACT_NAME}.tar.gz`
  yield* exec(`tar -czf ${tarball}`, 'tar', '-czf', `${outDir}/${tarball}`, '-C', packageDir, BINARY_NAME)
  yield* exec(`rm -rf ${packageDir}`, 'rm', '-rf', packageDir)

  // 4. Generate SHA256 checksum (using Bun crypto — platform-independent)
  const hash = yield* computeSha256(`${outDir}/${tarball}`)
  const checksumContent = `${hash}  ${tarball}\n`
  const checksumFile = `${outDir}/${tarball}.sha256`
  yield* Effect.promise(() => Bun.write(checksumFile, checksumContent))
  yield* Console.log(`  sha256: ${hash}`)

  yield* Console.log('')
  yield* Console.log(`Done: ${outDir}/${tarball}`)
})

// ── Run ─────────────────────────────────────────────────────────────

program.pipe(
  Effect.catch((err) =>
    Effect.sync(() => {
      process.stderr.write(`Build failed: ${err instanceof Error ? err.message : String(err)}\n`)
      process.exitCode = 1
    }),
  ),
  Effect.provide(BunServices.layer),
  BunRuntime.runMain,
)
