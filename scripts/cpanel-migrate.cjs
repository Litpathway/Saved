// cPanel-compatible equivalent of migrate.ts; no TypeScript runner is needed.
require('dotenv/config');
const { Client } = require('pg');
const { rootCertificates } = require('node:tls');
const { readdir, readFile } = require('node:fs/promises');
const { createHash } = require('node:crypto');
const path = require('node:path');

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  let connectionString = process.env.DATABASE_URL;
  const options = { connectionString, connectionTimeoutMillis: 5000 };
  if (process.env.DATABASE_SSL_CA) {
    const url = new URL(connectionString);
    for (const key of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) url.searchParams.delete(key);
    options.connectionString = url.toString();
    options.ssl = { ca: [...rootCertificates, process.env.DATABASE_SSL_CA.replace(/\\n/g, '\n')], rejectUnauthorized: true };
  }
  const client = new Client(options);
  try {
    await client.connect();
    await client.query('SELECT pg_advisory_lock(771928341)');
    try {
      await client.query('CREATE TABLE IF NOT EXISTS "_savelanded_migrations" (name TEXT PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())');
      const root = path.resolve('prisma/migrations');
      const migrations = (await readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
      for (const name of migrations) {
        const sql = await readFile(path.join(root, name, 'migration.sql'), 'utf8');
        const checksum = createHash('sha256').update(sql).digest('hex');
        const prior = await client.query('SELECT checksum FROM "_savelanded_migrations" WHERE name=$1', [name]);
        if (prior.rows.length) {
          if (prior.rows[0].checksum !== checksum) throw new Error(`Migration checksum mismatch: ${name}`);
          continue;
        }
        await client.query('BEGIN');
        try {
          await client.query(sql);
          await client.query('INSERT INTO "_savelanded_migrations" (name, checksum) VALUES ($1, $2)', [name, checksum]);
          await client.query('COMMIT');
          console.log(`Applied ${name}`);
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        }
      }
      console.log('Database migrations are current.');
    } finally {
      await client.query('SELECT pg_advisory_unlock(771928341)');
    }
  } finally {
    await client.end();
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
