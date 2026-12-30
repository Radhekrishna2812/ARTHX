import bcrypt from 'bcryptjs';
import { connectDB, query, closeDB } from '../config/db.js';
import { MAX_ADMINS } from '../db/mappers.js';

async function run() {
  await connectDB();

  // Replace/upsert dedicated hidden Admin account with requested username
  const adminHash = await bcrypt.hash('NENu@2812', 12);
  await query("DELETE FROM admins WHERE email = 'admin@arthx.market' AND username IS NULL");

  const existingNenu = await query("SELECT id FROM admins WHERE LOWER(username) = 'nenu' LIMIT 1");
  if (!existingNenu.rows[0]) {
    const cntRes = await query('SELECT COUNT(*)::int AS cnt FROM admins');
    if (cntRes.rows[0].cnt >= MAX_ADMINS) {
      throw new Error(`Maximum admin limit reached. Only ${MAX_ADMINS} admins are allowed.`);
    }
  }

  const adminRes = await query(
    `INSERT INTO admins (name, username, email, password_hash, phone, department, role, status, token_version)
     VALUES ('NENu', 'NENu', 'nenu@arthx.market', $1, '', 'Platform Authority', 'admin', 'active', 0)
     ON CONFLICT (username) DO UPDATE
     SET password_hash = EXCLUDED.password_hash, status = 'active', token_version = admins.token_version + 1, updated_at = NOW()
     RETURNING id`,
    [adminHash]
  );
  const adminId = adminRes.rows[0].id;

  // Default trading schedule (Mon-Fri 09:15-15:30 IST)
  await query(
    `INSERT INTO trading_schedules (key, trading_enabled, enforce_hours, open_time, close_time, trading_days, timezone, updated_by)
     VALUES ('default', TRUE, TRUE, '09:15', '15:30', '[1,2,3,4,5]'::jsonb, 'Asia/Kolkata', $1)
     ON CONFLICT (key) DO NOTHING`,
    [adminId]
  );

  // Backfill ₹10,00,000 wallets for all existing users
  const usersRes = await query('SELECT id FROM users');
  for (const u of usersRes.rows) {
    await query(
      `INSERT INTO wallets (user_id, balance, currency) VALUES ($1, 1000000.00, 'INR')
       ON CONFLICT (user_id) DO NOTHING`,
      [u.id]
    );
  }

  // Assign existing demo users to primary broker
  const brokerRes = await query('SELECT id FROM brokers WHERE is_primary = TRUE LIMIT 1');
  if (brokerRes.rows[0]) {
    const brokerId = brokerRes.rows[0].id;
    for (const u of usersRes.rows) {
      await query(
        `INSERT INTO broker_assignments (user_id, broker_id, assigned_by, notes)
         VALUES ($1, $2, $3, 'Initial assignment')
         ON CONFLICT (user_id) DO NOTHING`,
        [u.id, brokerId, adminId]
      );
    }
  }

  console.log('Hidden Admin account configured cleanly (username: NENu).');
  await closeDB();
}

run().catch(async (err) => {
  console.error('Seed admin failed:', err);
  await closeDB();
  process.exit(1);
});
