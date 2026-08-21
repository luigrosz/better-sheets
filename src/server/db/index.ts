import { drizzle } from 'drizzle-orm/node-postgres'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { Pool } from 'pg'
import { config } from '../config'
import * as schema from './schema/index'

export const pool = new Pool({ connectionString: config.databaseUrl })

export const db = drizzle(pool, { schema })

export async function runMigrations(): Promise<void> {
  await migrate(db, { migrationsFolder: config.migrationsFolder })
}

export async function closeDb(): Promise<void> {
  await pool.end()
}

export { schema }
