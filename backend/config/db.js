import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './env.js';

const { Pool, types } = pg;

// Return numeric/bigint Postgres values as JS numbers for clean JSON API output
types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

let pool = null;

export function getPool() {
  if (!pool) {
    if (!env.databaseUrl) {
      throw new Error('DATABASE_URL is not configured in backend/.env');
    }
    const needsSsl =
      env.databaseUrl.includes('sslmode=require') ||
      env.databaseUrl.includes('neon.tech') ||
      env.isProduction;

    pool = new Pool({
      connectionString: env.databaseUrl,
      ssl: needsSsl ? { rejectUnauthorized: false } : false,
      max: 25,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 15000,
    });

    pool.on('error', (err) => {
      console.error('Neon Postgres pool error:', err.message);
    });
  }
  return pool;
}

export async function query(text, params = []) {
  return getPool().query(text, params);
}

export async function connectDB() {
  const p = getPool();
  const res = await p.query('SELECT current_database() AS db, current_user AS usr, version() AS ver');
  const row = res.rows[0];
  console.log(`ARTHX Neon Postgres connected: database="${row.db}" user="${row.usr}"`);

  // Ensure schema tables exist idempotently
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const schemaPath = path.resolve(__dirname, '../db/schema.sql');
  if (fs.existsSync(schemaPath)) {
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await p.query(sql);
  }
}

let initPromise = null;

export async function ensureDB() {
  if (!initPromise) {
    initPromise = connectDB().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

export async function closeDB() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
