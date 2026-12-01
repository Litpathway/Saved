// Create an administrator without loading Prisma's WASM compiler.
require('dotenv/config');
const { Client } = require('pg');
const { rootCertificates } = require('node:tls');
const { randomUUID } = require('node:crypto');
const { hash } = require('bcryptjs');

async function main() {
  const email = process.env.ADMIN_SETUP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_SETUP_PASSWORD;
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  if (!email || !password || password.length < 14) throw new Error('Set ADMIN_SETUP_EMAIL and ADMIN_SETUP_PASSWORD (at least 14 characters).');
  const options = { connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 };
  if (process.env.DATABASE_SSL_CA) {
    const url = new URL(options.connectionString);
    for (const key of ['sslmode', 'sslrootcert', 'sslcert', 'sslkey']) url.searchParams.delete(key);
    options.connectionString = url.toString();
    options.ssl = { ca: [...rootCertificates, process.env.DATABASE_SSL_CA.replace(/\\n/g, '\n')], rejectUnauthorized: true };
  }
  const client = new Client(options);
  try {
    await client.connect();
    const result = await client.query(
      'INSERT INTO "Admin" ("id", "email", "passwordHash", "role") VALUES ($1, $2, $3, $4) ON CONFLICT ("email") DO NOTHING',
      [randomUUID(), email, await hash(password, 12), 'OWNER'],
    );
    if (!result.rowCount) throw new Error('Administrator already exists. This command does not overwrite passwords.');
    console.log('Owner administrator created.');
  } finally {
    await client.end();
  }
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
