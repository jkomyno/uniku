import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import { baseTestConfig } from '../../vitest.config.base'

const alias = {
  '@': resolve(import.meta.dirname, 'src'),
}

export default defineConfig({
  resolve: { alias },
  test: {
    ...baseTestConfig,
    include: ['src/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/.source/**', '**/dist/**'],
  },
})
