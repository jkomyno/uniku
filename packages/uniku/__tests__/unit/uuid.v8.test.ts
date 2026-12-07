import { runInNewContext } from 'node:vm'
import { validate, version } from 'uuid'
import { describe, expect, it } from 'vitest'
import { BufferError, InvalidInputError } from '@/src/errors'
import { uuidv8 } from '@/src/uuid/v8'

const VECTOR_PAYLOAD = '5c146b14-3c52-4afd-d38a-375d0df1fbf6'
const VECTOR_UUID = '5c146b14-3c52-8afd-938a-375d0df1fbf6'

describe('uuidv8', () => {
  it('reproduces the RFC 9562 Appendix B.1 time-based layout', () => {
    const payload = uuidv8.toBytes('2489e9ad-2ee2-0e00-0ec9-32d5f69181c0')

    expect(uuidv8(payload)).toBe('2489e9ad-2ee2-8e00-8ec9-32d5f69181c0')
  })

  it('reproduces the RFC 9562 Appendix B.2 vector from its truncated SHA-256 digest', () => {
    const digest = Buffer.from('5c146b143c524afd938a375d0df1fbf6fe12a66b645f72f6158759387e51f3c8', 'hex')
    const id = uuidv8(digest.subarray(0, 16))

    expect(id).toBe(VECTOR_UUID)
    expect(validate(id)).toBe(true)
    expect(version(id)).toBe(8)
  })

  it('overwrites only the six reserved bits and leaves the string input bytes intact', () => {
    const payload = uuidv8.toBytes(VECTOR_PAYLOAD)

    expect(uuidv8(payload)).toBe(VECTOR_UUID)
    expect(uuidv8.fromBytes(payload)).toBe(VECTOR_PAYLOAD)
    expect(uuidv8(new Uint8Array(16).fill(0xff))).toBe('ffffffff-ffff-8fff-bfff-ffffffffffff')
  })

  it('accepts a Uint8Array from another realm with a custom string tag', () => {
    const payload: Uint8Array = runInNewContext(
      "Object.defineProperty(new Uint8Array(16), Symbol.toStringTag, { value: 'Payload' })",
    )
    expect(uuidv8(payload)).toBe('00000000-0000-8000-8000-000000000000')
  })

  it('rejects a signed byte array with a spoofed string tag', () => {
    const payload = Object.defineProperty(new Int8Array(16).fill(-1), Symbol.toStringTag, { value: 'Uint8Array' })

    // @ts-expect-error Exercising a call with the wrong typed array.
    expect(() => uuidv8(payload)).toThrow(InvalidInputError)
  })

  it.each([15, 17])('rejects a %i-byte payload', (length) => {
    expect(() => uuidv8(new Uint8Array(length))).toThrow(
      expect.objectContaining({ _tag: 'InvalidInputError', code: 'BYTES_INVALID_LENGTH', strategy: 'uuid' }),
    )
  })

  it('rejects a missing payload from JavaScript', () => {
    // @ts-expect-error Exercising a call without a required argument.
    expect(() => uuidv8()).toThrow(InvalidInputError)
  })

  it('writes and returns the caller buffer, even when the payload overlaps the destination', () => {
    const out = new Uint8Array(24).fill(0xee)
    const payload = out.subarray(0, 16)
    payload.set(uuidv8.toBytes(VECTOR_PAYLOAD))

    expect(uuidv8(payload, out, 4)).toBe(out)
    expect(uuidv8.fromBytes(out.subarray(4, 20))).toBe(VECTOR_UUID)
    expect(out.subarray(0, 4)).toEqual(Uint8Array.of(0x5c, 0x14, 0x6b, 0x14))
    expect(out.subarray(20)).toEqual(new Uint8Array(4).fill(0xee))
  })

  it.each([-1, 0.5, 5])('rejects an invalid destination offset %s before writing', (offset) => {
    const out = new Uint8Array(20).fill(0xff)

    expect(() => uuidv8(new Uint8Array(16), out, offset)).toThrow(BufferError)
    expect(out).toEqual(new Uint8Array(20).fill(0xff))
  })

  it('validates the format, version, and RFC variant independently of the byte codec', () => {
    expect(uuidv8.isValid(VECTOR_UUID.toUpperCase())).toBe(true)
    expect(uuidv8.isValid(VECTOR_PAYLOAD)).toBe(false)
    expect(uuidv8.isValid(VECTOR_UUID.replace('-938a-', '-d38a-'))).toBe(false)
    expect(uuidv8.isValid(`${VECTOR_UUID}\n`)).toBe(false)
    expect(uuidv8.isValid(null)).toBe(false)

    for (const id of [uuidv8.NIL, uuidv8.MAX, VECTOR_PAYLOAD]) {
      expect(uuidv8.fromBytes(uuidv8.toBytes(id))).toBe(id)
      expect(uuidv8.isValid(id)).toBe(false)
    }
  })
})
