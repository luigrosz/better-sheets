export default async function globalSetup(): Promise<void> {
  // The global-setup process does not receive `test.env`, so resolve the test
  // database URL here and set it before the db module (and its connection
  // pool) is imported.
  const url =
    process.env.TEST_DATABASE_URL ??
    process.env.DATABASE_URL ??
    'postgres://kanban:kanban@localhost:5433/kanban_test'
  process.env.DATABASE_URL = url

  const { runMigrations, pool } = await import('../src/server/db/index')
  await runMigrations()
  await pool.end()
}
