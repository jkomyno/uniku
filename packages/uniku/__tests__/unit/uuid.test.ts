import { ParseError, uuid } from '@/src/uuid/uuid'
import { expectValidTypeGuard } from '../helpers/assertions'

const withVersion = (version: string, variant = '8') => `6ba7b810-9dad-${version}1d1-${variant}0b4-00c04fd430c8`

describe('uuid', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('accepts and reads version %i', (version) => {
    const id = withVersion(String(version))

    expect(uuid.isValid(id)).toBe(true)
    expect(uuid.isValid(id.toUpperCase())).toBe(true)
    expect(uuid.version(id)).toBe(version)
  })

  it('accepts the NIL and MAX UUIDs, which have no version', () => {
    expect(uuid.isValid(uuid.NIL)).toBe(true)
    expect(uuid.version(uuid.NIL)).toBe(0)
    expect(uuid.isValid(uuid.MAX)).toBe(true)
    expect(uuid.version(uuid.MAX)).toBe(15)
  })

  it.each([
    { name: 'version 0', id: withVersion('0') },
    { name: 'version 9', id: withVersion('9') },
    { name: 'the NCS variant', id: withVersion('4', '7') },
    { name: 'the Microsoft variant', id: withVersion('4', 'c') },
  ])('rejects $name', ({ id }) => {
    expect(uuid.isValid(id)).toBe(false)
    expect(() => uuid.version(id)).toThrow(ParseError)
    expect(() => uuid.version(id)).toThrow(expect.objectContaining({ code: 'INVALID_FORMAT', strategy: 'uuid' }))
  })

  it.each([
    { id: '', code: 'INVALID_LENGTH' },
    { id: withVersion('4').replaceAll('-', '_'), code: 'INVALID_FORMAT' },
    { id: withVersion('4').replace('6ba', 'xba'), code: 'INVALID_CHAR' },
  ])('rejects malformed input with $code', ({ id, code }) => {
    expect(uuid.isValid(id)).toBe(false)
    expect(() => uuid.version(id)).toThrow(expect.objectContaining({ code }))
  })

  it('narrows unknown values', () => {
    const maybeId: unknown = withVersion('4')

    expect(uuid.isValid(undefined)).toBe(false)
    expect(uuid.isValid(42)).toBe(false)
    expectValidTypeGuard<string>(maybeId, uuid.isValid)
  })
})
