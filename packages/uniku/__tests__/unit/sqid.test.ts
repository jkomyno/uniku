import { InvalidInputError } from '@/src/errors'
import { sqid, type SqidOptions } from '@/src/sqid/sqid'

describe('sqid', () => {
  it.each([
    { numbers: [0], id: 'bM' },
    { numbers: [1, 2, 3], id: '86Rf07' },
    { numbers: [0, 1], id: 'n3qa' },
    { numbers: [1, 0], id: 'nWqP' },
  ])('encodes and decodes the upstream vector $id', ({ numbers, id }) => {
    expect(sqid(numbers)).toBe(id)
    expect(sqid.decode(id)).toEqual(numbers)
    expect(sqid.isValid(id)).toBe(true)
  })

  it('accepts readonly arrays through the entire safe integer range', () => {
    const numbers = [0, 2 ** 32, Number.MAX_SAFE_INTEGER] as const
    expect(sqid.decode(sqid(numbers))).toEqual(numbers)
  })

  it('yields empty results for empty input and rejects the empty ID as canonical', () => {
    expect(sqid([])).toBe('')
    expect(sqid.decode('')).toEqual([])
    expect(sqid.isValid('')).toBe(false)
    expect(sqid.isValid(86)).toBe(false)
  })

  it.each([-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])('rejects the invalid number %s', (value) => {
    expect(() => sqid([value])).toThrow(expect.objectContaining({ code: 'VALUE_OUT_OF_RANGE', strategy: 'sqid' }))
  })

  it('rejects sparse arrays', () => {
    expect(() => sqid(Array<number>(1))).toThrow(InvalidInputError)
  })

  it('reports malformed input and blocklist values from JavaScript callers', () => {
    const error = expect.objectContaining({ code: 'INVALID_FORMAT', strategy: 'sqid' })
    expect(() => sqid('' as never)).toThrow(error)
    expect(() => sqid.create({ blocklist: 'word' as never })).toThrow(error)
    expect(() => sqid.create({ blocklist: [123 as never] })).toThrow(error)
  })

  it('rejects an ID that decodes to 2^53', () => {
    const codec = sqid.create({ alphabet: 'abc', blocklist: [] })
    const overflowId = `cc${'a'.repeat(53)}`
    expect(codec.decode(overflowId)).toEqual([])
    expect(codec.isValid(overflowId)).toBe(false)
  })

  it.each(['8', '86!f07', '86Rf07xd!', '86Rf07xdé'])('rejects the invalid ID %j', (id) => {
    expect(sqid.decode(id)).toEqual([])
    expect(sqid.isValid(id)).toBe(false)
  })

  it('encodes with a custom alphabet', () => {
    const codec = sqid.create({ alphabet: '0123456789abcdef' })
    expect(codec([1, 2, 3])).toBe('489158')
    expect(codec.decode('489158')).toEqual([1, 2, 3])
  })

  it('pads to a minimum length and decodes the same numbers with or without padding', () => {
    const codec = sqid.create({ minLength: 8 })
    expect(codec([1, 2, 3])).toBe('86Rf07xd')
    expect(sqid.decode('86Rf07xd')).toEqual([1, 2, 3])
    expect(codec.decode('86Rf07')).toEqual([1, 2, 3])
    expect(sqid.isValid('86Rf07xd')).toBe(false)
    expect(codec.isValid('86Rf07xd')).toBe(true)
    expect(codec([Number.MAX_SAFE_INTEGER]).length).toBeGreaterThan(8)
  })

  it('pads across multiple alphabet shuffles at the maximum minimum length', () => {
    const codec = sqid.create({ minLength: 255 })
    const id = codec([1, 2, 3])
    expect(id).toHaveLength(255)
    expect(codec.decode(id)).toEqual([1, 2, 3])
    expect(codec([])).toBe('')
  })

  const invalidOptions: { options: SqidOptions; code: string }[] = [
    { options: { alphabet: 'ab' }, code: 'ALPHABET_OUT_OF_RANGE' },
    { options: { alphabet: 'abcé' }, code: 'ALPHABET_INVALID_CHAR' },
    { options: { alphabet: 'abca' }, code: 'ALPHABET_DUPLICATE' },
    { options: { minLength: -1 }, code: 'LENGTH_OUT_OF_RANGE' },
    { options: { minLength: 256 }, code: 'LENGTH_OUT_OF_RANGE' },
    { options: { minLength: 2.5 }, code: 'LENGTH_OUT_OF_RANGE' },
    { options: { minLength: NaN }, code: 'LENGTH_OUT_OF_RANGE' },
  ]

  it.each(invalidOptions)('reports $code for $options', ({ options, code }) => {
    expect(() => sqid.create(options)).toThrow(expect.objectContaining({ code, strategy: 'sqid' }))
  })

  it('decodes IDs blocked by the default list and validates the canonical replacement', () => {
    expect(sqid([4_572_721])).toBe('JExTR')
    expect(sqid.decode('aho1e')).toEqual([4_572_721])
    expect(sqid.isValid('aho1e')).toBe(false)
    expect(sqid.isValid('JExTR')).toBe(true)
    expect(sqid.create({ blocklist: [] })([4_572_721])).toBe('aho1e')
  })

  it('replaces the default list with a case-insensitive custom list', () => {
    const codec = sqid.create({ blocklist: ['ArUO'] })
    expect(codec([4_572_721])).toBe('aho1e')
    expect(codec([100_000])).toBe('QyG4')
    expect(codec.decode('ArUO')).toEqual([100_000])
    expect(codec.isValid('ArUO')).toBe(false)
  })

  it.each([
    { word: '86u', numbers: [100], id: 'sec' },
    { word: 'vFo', numbers: [1_000_000], id: 'gMvFo' },
    { word: 'lP3i', numbers: [100, 202, 303, 404], id: 'oDqljxrokxRt' },
    { word: '1HkYs', numbers: [100, 202, 303, 404], id: 'oDqljxrokxRt' },
    { word: '0hfxX', numbers: [101, 202, 303, 404, 505, 606, 707], id: '862REt0hfxXVdsLG8vGWD' },
    { word: 'hfxX', numbers: [101, 202, 303, 404, 505, 606, 707], id: 'seu8n1jO9C4KQQDxdOxsK' },
  ])('matches a custom blocklist word $word according to the Sqids rules', ({ word, numbers, id }) => {
    expect(sqid.create({ blocklist: [word] })(numbers)).toBe(id)
  })

  it('matches alphabet punctuation in blocklist words literally', () => {
    const codec = sqid.create({ alphabet: 'abc[]\\', blocklist: ['a[ba'] })
    expect(codec([1, 2, 3])).toBe('\\cba]b')
    expect(codec.decode('ba[bab')).toEqual([1, 2, 3])
  })

  it('reports an exhausted blocklist and treats the previously decodable ID as noncanonical', () => {
    const codec = sqid.create({ alphabet: 'abc', minLength: 3, blocklist: ['cab', 'abc', 'bca'] })
    expect(() => codec([0])).toThrow(expect.objectContaining({ code: 'BLOCKLIST_EXHAUSTED', strategy: 'sqid' }))
    expect(codec.decode('cab')).toEqual([0])
    expect(codec.isValid('cab')).toBe(false)
  })
})
