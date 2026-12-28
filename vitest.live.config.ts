import { defineConfig } from 'vitest/config'

/** Tests against a real T3 server on this computer (`npm run live:install`, then `npm run test:live`). */
export default defineConfig({
  test: {
    include: ['test/live/*.live.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    fileParallelism: false,
  },
})
