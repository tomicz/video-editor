import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve('src/shared'),
      '@': resolve('src/renderer'),
    },
  },
  test: {
    globals: true,
    include: ['src/**/*.test.ts'],
  },
})
