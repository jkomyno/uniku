/**
 * Shared random byte pool for ID generation.
 *
 * Module-level state is per JavaScript isolate, so SharedArrayBuffer and Atomics
 * only add overhead here. Callers read pooled bytes synchronously, before another
 * draw can refill the pool.
 */
const POOL_SIZE = 4096
export const pool: Uint8Array = new Uint8Array(POOL_SIZE)
let poolOffset = POOL_SIZE

/**
 * Reserve `count` random bytes, at most 4096, and return the `pool` offset where they start.
 *
 * Reading by offset spares hot paths the cost of allocating a view per call.
 */
export function reserveRandom(count: number): number {
  if (poolOffset + count > POOL_SIZE) {
    // Look `crypto` up on use, so importing a generator never throws where the global is
    // missing or installed later by a polyfill.
    globalThis.crypto.getRandomValues(pool)
    poolOffset = 0
  }

  const start = poolOffset
  poolOffset += count
  return start
}

/**
 * Return `count` random bytes, at most 4096, in an array the caller owns.
 */
export function randomBytes(count: number): Uint8Array {
  const start = reserveRandom(count)
  return pool.slice(start, start + count)
}

/**
 * Generate a random unsigned 32-bit integer from the shared pool.
 */
export function randomUint32(): number {
  const start = reserveRandom(4)
  return ((pool[start] << 24) | (pool[start + 1] << 16) | (pool[start + 2] << 8) | pool[start + 3]) >>> 0
}
