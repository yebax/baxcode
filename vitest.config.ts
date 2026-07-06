import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/unit/**/*.test.ts'],
    exclude: ['node_modules', 'dist', 'dist-electron', 'release']
  },
  resolve: {
    alias: {
      // Keep electron imports resolvable where needed
    }
  }
})
