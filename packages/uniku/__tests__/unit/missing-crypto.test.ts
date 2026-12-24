import { ENTRYPOINTS } from '../../scripts/entrypoints.mjs'

describe('without a crypto global', () => {
  beforeEach(() => {
    vi.stubGlobal('crypto', undefined)
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it.each(ENTRYPOINTS.map(({ name, src }) => ({ name, src })))('imports $name', async ({ src }) => {
    const url = new URL(`../../${src}`, import.meta.url).href
    await expect(import(/* @vite-ignore */ url)).resolves.toBeDefined()
  })

  it('generates once a polyfill installs crypto after the import', async () => {
    const { uuidv7 } = await import('@/src/uuid/v7')
    expect(uuidv7.isValid('01890f41-6b46-7e38-8f1d-7a5a8b7d83f1')).toBe(true)

    vi.unstubAllGlobals()

    expect(uuidv7.isValid(uuidv7())).toBe(true)
  })
})
