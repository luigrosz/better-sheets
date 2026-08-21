import { defineConfig } from 'vitest/config'

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? 'postgres://kanban:kanban@localhost:5433/kanban_test'

export default defineConfig({
  test: {
    env: {
      DATABASE_URL: testDatabaseUrl,
      NODE_ENV: 'test',
    },
    globalSetup: './tests/global-setup.ts',
    testTimeout: 20000,
    hookTimeout: 20000,
    fileParallelism: false,
  },
})
