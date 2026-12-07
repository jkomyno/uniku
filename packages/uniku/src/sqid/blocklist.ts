import { InvalidInputError } from '../errors'

type BlockedWord = {
  value: string
  position: 'prefix' | 'suffix' | 'anywhere'
}

function appendBlockKey(key: number, charCode: number): number {
  return ((key << 5) | (charCode & 31)) & 0xfffff
}

export function compileBlocklist(
  alphabet: string,
  blocklist: readonly string[],
): ((id: string) => boolean) | undefined {
  if (!Array.isArray(blocklist)) {
    throw new InvalidInputError('INVALID_FORMAT', 'Sqids blocklist must be an array of strings', { strategy: 'sqid' })
  }
  if (blocklist.length === 0) return undefined

  const exact = new Set<string>()
  const words = new Map<number, BlockedWord[]>()
  const present = new Uint32Array(2048)
  const lowerAlphabet = alphabet.toLowerCase()

  function add(value: string, position: BlockedWord['position'], offset = 0): void {
    let key = 0
    for (let index = offset; index < offset + 4; index++) {
      key = appendBlockKey(key, value.charCodeAt(index))
    }
    const word = { value, position }
    const bucket = words.get(key)
    if (bucket === undefined) {
      words.set(key, [word])
    } else {
      bucket.push(word)
    }
    present[(key >>> 5) & 2047] |= 1 << (key & 31)
  }

  for (const entry of blocklist) {
    if (typeof entry !== 'string') {
      throw new InvalidInputError('INVALID_FORMAT', 'Sqids blocklist entries must be strings', { strategy: 'sqid' })
    }
    const value = entry.toLowerCase()
    if (value.length < 3 || [...value].some((char) => !lowerAlphabet.includes(char))) continue
    if (value.length === 3) {
      exact.add(value)
    } else if (/\d/.test(value)) {
      add(value, 'prefix')
      add(value, 'suffix', value.length - 4)
    } else {
      add(value, 'anywhere')
    }
  }
  if (words.size === 0 && exact.size === 0) return undefined

  return (id) => {
    if (id.length <= 3) return id.length === 3 && exact.has(id.toLowerCase())
    // Low bits fold ASCII case. The bitmap skips most positions and a
    // literal comparison resolves collisions.
    let key = ((id.charCodeAt(0) & 31) << 10) | ((id.charCodeAt(1) & 31) << 5) | (id.charCodeAt(2) & 31)
    let lower: string | undefined
    for (let end = 3; end < id.length; end++) {
      key = appendBlockKey(key, id.charCodeAt(end))
      if ((present[(key >>> 5) & 2047] & (1 << (key & 31))) === 0) continue
      const bucket = words.get(key)
      if (bucket === undefined) continue
      lower ??= id.toLowerCase()
      for (const word of bucket) {
        switch (word.position) {
          case 'prefix':
            if (end === 3 && lower.startsWith(word.value)) return true
            break
          case 'suffix':
            if (end === id.length - 1 && lower.endsWith(word.value)) return true
            break
          case 'anywhere':
            if (lower.startsWith(word.value, end - 3)) return true
            break
        }
      }
    }
    return false
  }
}
