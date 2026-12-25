import { afterEach, beforeEach } from 'vitest'
import { copyBytes } from '@/src/common/bytes'
import { ksuid } from '@/src/ksuid/ksuid'
import { objectid } from '@/src/objectid/objectid'
import { ulid } from '@/src/ulid/ulid'
import { uuidv4 } from '@/src/uuid/v4'
import { uuidv7 } from '@/src/uuid/v7'
import { xid } from '@/src/xid/xid'

const NOW = 1_702_387_456_789

/** `count` bytes of the sequence 0, 1, 2, ... from `start`. */
const sequence = (start: number, count: number): Uint8Array => Uint8Array.from({ length: count }, (_, i) => start + i)

describe('pooled random bytes', () => {
  let now = NOW

  beforeEach(() => {
    now = NOW
    vi.resetModules()
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation((array) => {
      if (array instanceof Uint8Array) array.set(sequence(0, array.length))
      return array
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // Each pooled ID must equal the ID built from the next unused bytes, so two IDs never share any.
  it('uuidv4 spends 16 bytes per ID', async () => {
    const { uuidv4: fresh } = await import('@/src/uuid/v4')

    expect(fresh()).toBe(uuidv4({ random: sequence(0, 16) }))
    expect(fresh()).toBe(uuidv4({ random: sequence(16, 16) }))
  })

  it('ksuid spends 16 bytes per ID', async () => {
    const { ksuid: fresh } = await import('@/src/ksuid/ksuid')

    expect(fresh()).toBe(ksuid({ msecs: NOW, random: sequence(0, 16) }))
    expect(fresh()).toBe(ksuid({ msecs: NOW, random: sequence(16, 16) }))
  })

  it('uuidv7 spends 16 bytes per ID', async () => {
    const { uuidv7: fresh } = await import('@/src/uuid/v7')

    expect(fresh()).toBe(uuidv7({ msecs: NOW, random: sequence(0, 16) }))
    // The counter only increments within a millisecond, but the random tail is new.
    expect(fresh().slice(-10)).toBe(uuidv7({ msecs: NOW, random: sequence(16, 16) }).slice(-10))
    now += 1
    expect(fresh()).toBe(uuidv7({ msecs: NOW + 1, random: sequence(32, 16) }))
  })

  it('ulid spends 10 bytes per millisecond', async () => {
    const { ulid: fresh } = await import('@/src/ulid/ulid')

    expect(fresh()).toBe(ulid({ msecs: NOW, random: sequence(0, 10) }))
    fresh()
    now += 1
    expect(fresh()).toBe(ulid({ msecs: NOW + 1, random: sequence(10, 10) }))
  })

  it('nanoid spends one byte per character', async () => {
    const { nanoid: fresh } = await import('@/src/nanoid/nanoid')

    expect(fresh()).toBe(fresh({ random: sequence(0, 21) }))
    expect(fresh(10)).toBe(fresh({ length: 10, random: sequence(21, 10) }))
    expect(fresh()).toBe(fresh({ random: sequence(31, 21) }))
  })
})

describe('caller random bytes that share memory with the output', () => {
  const msecs = NOW

  it.each([
    { name: 'uuidv4', write: (random: Uint8Array, buf: Uint8Array, at: number) => uuidv4({ random }, buf, at) },
    { name: 'uuidv7', write: (random: Uint8Array, buf: Uint8Array, at: number) => uuidv7({ msecs, random }, buf, at) },
    { name: 'ulid', write: (random: Uint8Array, buf: Uint8Array, at: number) => ulid({ msecs, random }, buf, at) },
    { name: 'ksuid', write: (random: Uint8Array, buf: Uint8Array, at: number) => ksuid({ msecs, random }, buf, at) },
    {
      name: 'objectid',
      write: (random: Uint8Array, buf: Uint8Array, at: number) => objectid({ msecs, random, counter: 1 }, buf, at),
    },
    {
      name: 'xid',
      write: (machineId: Uint8Array, buf: Uint8Array, at: number) =>
        xid({ msecs, machineId, processId: 1, counter: 1 }, buf, at),
    },
  ])('$name reads them before it writes', ({ write }) => {
    for (const offset of [0, 3]) {
      const shared = sequence(1, 32)
      const expected = write(copyBytes(shared, 32), new Uint8Array(32), offset)

      write(shared, shared, offset)

      const idBytes = expected.findLastIndex((byte) => byte !== 0) + 1
      expect(shared.subarray(offset, idBytes)).toEqual(expected.subarray(offset, idBytes))
    }
  })
})
