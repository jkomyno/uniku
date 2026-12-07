import * as Effect from 'effect/Effect'
import { UniqueIdError } from 'uniku/errors'
import { uuidv4 } from 'uniku/uuid/v4'
import { uuidv5 } from 'uniku/uuid/v5'
import { uuidv7 } from 'uniku/uuid/v7'
import { uuidv8 } from 'uniku/uuid/v8'
import { CliError, fromUnikuError } from '@/src/domain/errors'

/** Wire encodings accepted by `--payload-encoding`. */
export type UuidPayloadEncoding = 'hex' | 'base64'

export type UuidGenerateOptions = {
  readonly count: number
  readonly version: number
  readonly lowercase: boolean
  /** UUID v5 only: the name to derive the ID from. */
  readonly name?: string
  /** UUID v5 only: a namespace alias (dns, url, oid, x500) or a UUID string. */
  readonly namespace?: string
  /** UUID v8 only: the 16 payload bytes, encoded as `payloadEncoding`. */
  readonly payload?: string
  /** UUID v8 only: how `payload` is encoded. Defaults to `hex`. */
  readonly payloadEncoding?: UuidPayloadEncoding
  /** UUID v7 only: Unix timestamp in milliseconds. */
  readonly timestamp?: number
  /** UUID v7 only: unsigned 32-bit counter. */
  readonly counter?: number
}

const NAMESPACE_HINT = 'Use --namespace dns, url, oid, x500, or a UUID string'
const PAYLOAD_HINT = 'Provide 16 bytes, as 32 hex characters or 24 base64 characters'
const HEX_PAYLOAD = /^[0-9a-fA-F]+$/
const BASE64_PAYLOAD = /^[A-Za-z0-9+/]*={0,2}$/

const namespaceUuids: ReadonlyMap<string, string> = new Map([
  ['dns', uuidv5.DNS],
  ['url', uuidv5.URL],
  ['oid', uuidv5.OID],
  ['x500', uuidv5.X500],
])

function resolveNamespace(input: string): string {
  return namespaceUuids.get(input.toLowerCase()) ?? input
}

function invalidOptions(message: string, hint: string): Effect.Effect<never, CliError> {
  return Effect.fail(new CliError({ code: 'INVALID_OPTIONS', message, hint }))
}

/**
 * Decode `--payload` into bytes. The byte length is left to the library so a
 * wrong-length payload reports `BYTES_INVALID_LENGTH` like every other
 * generator option the CLI forwards.
 */
function decodePayload(value: string, encoding: UuidPayloadEncoding): Uint8Array | undefined {
  if (encoding === 'hex') {
    if (!HEX_PAYLOAD.test(value) || value.length % 2 !== 0) return undefined
    const bytes = new Uint8Array(value.length / 2)
    for (let index = 0; index < bytes.length; index++) {
      bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16)
    }
    return bytes
  }

  if (value.length % 4 !== 0 || !BASE64_PAYLOAD.test(value)) return undefined
  return new Uint8Array(Buffer.from(value, 'base64'))
}

function generateUuidV5(count: number, name: string, namespace: string): Effect.Effect<string[], CliError> {
  return Effect.try({
    try: () => {
      const derive = uuidv5.namespace(resolveNamespace(namespace))
      return Array.from({ length: count }, () => derive(name))
    },
    catch: (err) => {
      if (err instanceof UniqueIdError) {
        const { code, message } = fromUnikuError(err)
        return new CliError({ code, message: `Invalid --namespace "${namespace}": ${message}`, hint: NAMESPACE_HINT })
      }
      return new CliError({ code: 'GENERATE_FAILED', message: String(err) })
    },
  })
}

function generateUuidV8(
  count: number,
  payload: string,
  encoding: UuidPayloadEncoding,
  lowercase: boolean,
): Effect.Effect<string[], CliError> {
  const bytes = decodePayload(payload, encoding)
  if (bytes === undefined) {
    return Effect.fail(
      new CliError({ code: 'INVALID_PAYLOAD', message: `Invalid --payload: "${payload}"`, hint: PAYLOAD_HINT }),
    )
  }

  return Effect.try({
    try: () => {
      const id = uuidv8(bytes)
      const formatted = lowercase ? id.toLowerCase() : id
      return Array.from({ length: count }, () => formatted)
    },
    catch: (err) =>
      err instanceof UniqueIdError
        ? fromUnikuError(err)
        : new CliError({ code: 'GENERATE_FAILED', message: String(err) }),
  })
}

export function generateUuid(options: UuidGenerateOptions): Effect.Effect<string[], CliError> {
  const { version } = options
  const hasNameOrNamespace = options.name !== undefined || options.namespace !== undefined
  const hasV7Options = options.timestamp !== undefined || options.counter !== undefined

  if (options.payload !== undefined && version !== 8) {
    return invalidOptions('--payload only applies to UUID v8', 'Add -v 8 to encode a payload, or drop --payload')
  }

  if (hasV7Options && version !== 7) {
    return invalidOptions(
      '--timestamp and --counter only apply to UUID v7',
      'Add -v 7, or drop --timestamp and --counter',
    )
  }

  if (version === 5) {
    if (options.name === undefined || options.namespace === undefined) {
      return invalidOptions(
        'UUID v5 requires both --name and --namespace',
        'Example: uniku uuid -v 5 --namespace dns --name example.com',
      )
    }
    if (options.count > 1) {
      return invalidOptions(
        'UUID v5 is deterministic: --count greater than 1 would repeat the same ID',
        'Run once per --name to derive several IDs',
      )
    }
    return generateUuidV5(options.count, options.name, options.namespace)
  }

  if (hasNameOrNamespace) {
    return invalidOptions(
      `--name and --namespace only apply to UUID v5, not v${version}`,
      'Add -v 5 to derive a name-based UUID, or drop --name and --namespace',
    )
  }

  if (version === 8) {
    if (options.payload === undefined) {
      return invalidOptions(
        'UUID v8 requires --payload',
        'Example: uniku uuid -v 8 --payload 0123456789abcdef0123456789abcdef',
      )
    }
    if (options.count > 1) {
      return invalidOptions(
        'UUID v8 is deterministic: --count greater than 1 would repeat the same ID',
        'Encode one payload per invocation',
      )
    }
    return generateUuidV8(options.count, options.payload, options.payloadEncoding ?? 'hex', options.lowercase)
  }

  return Effect.try({
    try: () => {
      const v7Options = hasV7Options ? { msecs: options.timestamp, counter: options.counter } : undefined
      const ids: string[] = []
      for (let index = 0; index < options.count; index++) {
        const id = version === 7 ? (v7Options ? uuidv7(v7Options) : uuidv7()) : uuidv4()
        ids.push(options.lowercase ? id.toLowerCase() : id)
      }
      return ids
    },
    catch: (err) =>
      err instanceof UniqueIdError
        ? fromUnikuError(err)
        : new CliError({ code: 'GENERATE_FAILED', message: String(err) }),
  })
}
