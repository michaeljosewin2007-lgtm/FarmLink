const fs = require('fs/promises');
const path = require('path');

const MIGRATIONS_DIRECTORY = path.join(__dirname, 'migrations');
const MIGRATION_LOCK_ID = 731904218;

async function migrate(pool) {
  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);
    lockAcquired = true;
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const files = (await fs.readdir(MIGRATIONS_DIRECTORY))
      .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
      .sort();

    for (const name of files) {
      const existing = await client.query(
        'SELECT 1 FROM schema_migrations WHERE name = $1',
        [name],
      );
      if (existing.rowCount > 0) continue;

      const sql = await fs.readFile(path.join(MIGRATIONS_DIRECTORY, name), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        await client.query('COMMIT');
        console.info(`[FarmLink database] applied migration ${name}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Database migration ${name} failed.`, { cause: error });
      }
    }
  } finally {
    if (lockAcquired) {
      try {
        await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]);
      } catch (error) {
        console.error('[FarmLink database] failed to release migration lock', error.code || 'UNKNOWN');
      }
    }
    client.release();
  }
}

module.exports = { migrate };
