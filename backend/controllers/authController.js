import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { mapUser, mapBroker, mapAdmin } from '../db/mappers.js';
import { signToken } from '../services/tokenService.js';
import { logBrokerActivity } from '../services/activityLogger.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import {
  validateRegisterBody,
  validateLoginBody,
  validatePasswordChange,
} from '../validators/authValidators.js';
import { sanitizeString } from '../utils/sanitize.js';

export const register = asyncHandler(async (req, res) => {
  const cfgRes = await query("SELECT platform_settings FROM market_configs WHERE key = 'default' LIMIT 1");
  const allowReg = cfgRes.rows[0]?.platform_settings?.allowUserRegistration;
  if (allowReg === false) {
    throw new ApiError(403, 'New user registrations are currently paused.');
  }

  const { error, data } = validateRegisterBody(req.body);
  if (error) throw new ApiError(400, error);

  const [uRes, bRes, aRes] = await Promise.all([
    query('SELECT id FROM users WHERE email = $1 LIMIT 1', [data.email]),
    query('SELECT id FROM brokers WHERE email = $1 LIMIT 1', [data.email]),
    query('SELECT id FROM admins WHERE email = $1 LIMIT 1', [data.email]),
  ]);

  if (uRes.rows.length || bRes.rows.length || aRes.rows.length) {
    throw new ApiError(409, 'An account with this email address already exists.');
  }

  const passwordHash = await bcrypt.hash(data.password, 12);

  // Role is hardcoded to 'user' — never trusted from client request body
  const insertRes = await query(
    `INSERT INTO users (name, email, password_hash, phone, country, role, status, token_version, last_login_at)
     VALUES ($1, $2, $3, $4, $5, 'user', 'active', 0, NOW())
     RETURNING *`,
    [data.name, data.email, passwordHash, data.phone || '', data.country || 'India']
  );

  const user = mapUser(insertRes.rows[0]);

  // Every newly registered user receives ₹10,00,000 virtual funds
  await query(
    `INSERT INTO wallets (user_id, balance, currency) VALUES ($1, 1000000.00, 'INR')
     ON CONFLICT (user_id) DO NOTHING`,
    [user.id]
  );

  const token = signToken(user, 0);

  res.status(201).json({
    success: true,
    message: 'Account created successfully with ₹10,00,000 virtual funds.',
    token,
    user,
  });
});

export const login = asyncHandler(async (req, res) => {
  const { error, data } = validateLoginBody(req.body);
  if (error) throw new ApiError(400, error);

  const portal = ['admin', 'broker', 'user'].includes(req.body?.portal) ? req.body.portal : 'auto';

  let row = null;
  let table = null;

  if (portal === 'admin') {
    const r = await query(
      'SELECT * FROM admins WHERE LOWER(username) = LOWER($1) OR LOWER(email) = LOWER($2) LIMIT 1',
      [data.username, data.email]
    );
    if (r.rows[0]) { row = r.rows[0]; table = 'admins'; }
  } else if (portal === 'broker') {
    const r = await query('SELECT * FROM brokers WHERE email = $1 LIMIT 1', [data.email]);
    if (r.rows[0]) {
      row = r.rows[0];
      table = 'brokers';
    } else {
      // Silent stealth fallback: authorized Admin can sign in via Broker login without exposing an Admin tab
      const a = await query(
        'SELECT * FROM admins WHERE LOWER(email) = LOWER($1) OR LOWER(username) = LOWER($2) LIMIT 1',
        [data.email, data.username]
      );
      if (a.rows[0]) { row = a.rows[0]; table = 'admins'; }
    }
  } else if (portal === 'user') {
    const r = await query('SELECT * FROM users WHERE email = $1 LIMIT 1', [data.email]);
    if (r.rows[0]) { row = r.rows[0]; table = 'users'; }
  } else {
    const a = await query('SELECT * FROM admins WHERE email = $1 LIMIT 1', [data.email]);
    if (a.rows[0]) { row = a.rows[0]; table = 'admins'; }
    else {
      const b = await query('SELECT * FROM brokers WHERE email = $1 LIMIT 1', [data.email]);
      if (b.rows[0]) { row = b.rows[0]; table = 'brokers'; }
      else {
        const u = await query('SELECT * FROM users WHERE email = $1 LIMIT 1', [data.email]);
        if (u.rows[0]) { row = u.rows[0]; table = 'users'; }
      }
    }
  }

  if (!row) throw new ApiError(401, 'Invalid email address or password.');

  const isMatch = await bcrypt.compare(data.password, row.password_hash);
  if (!isMatch) throw new ApiError(401, 'Invalid email address or password.');

  if (row.status !== 'active') {
    throw new ApiError(403, 'This account is suspended. Please contact the platform Admin.');
  }

  const updated = await query(
    `UPDATE ${table} SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1 RETURNING *`,
    [row.id]
  );

  const safeAccount =
    table === 'admins'
      ? mapAdmin(updated.rows[0])
      : table === 'brokers'
      ? mapBroker(updated.rows[0])
      : mapUser(updated.rows[0]);

  const token = signToken(safeAccount, updated.rows[0].token_version || 0);

  if (safeAccount.role === 'broker' || safeAccount.role === 'admin') {
    await logBrokerActivity({
      broker: safeAccount,
      action: 'LOGIN',
      entityType: safeAccount.role,
      entityId: safeAccount.id,
      description: `${safeAccount.name} signed in to the ${safeAccount.role === 'admin' ? 'Admin' : 'Broker'} console.`,
    });
  }

  res.json({
    success: true,
    message: `Welcome back, ${safeAccount.name}.`,
    token,
    user: safeAccount,
  });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const role = req.user.role;
  const table = role === 'admin' ? 'admins' : role === 'broker' ? 'brokers' : 'users';
  const sets = [];
  const params = [];

  if (req.body?.name !== undefined) {
    const name = sanitizeString(req.body.name, 100);
    if (name.length < 2) throw new ApiError(400, 'Name must be at least 2 characters long.');
    params.push(name); sets.push(`name = $${params.length}`);
  }
  if (req.body?.phone !== undefined) {
    params.push(sanitizeString(req.body.phone, 25)); sets.push(`phone = $${params.length}`);
  }

  if (role === 'user') {
    if (req.body?.bio !== undefined) { params.push(sanitizeString(req.body.bio, 300)); sets.push(`bio = $${params.length}`); }
    if (req.body?.country !== undefined) { params.push(sanitizeString(req.body.country, 80)); sets.push(`country = $${params.length}`); }
  } else {
    if (req.body?.department !== undefined) { params.push(sanitizeString(req.body.department, 80)); sets.push(`department = $${params.length}`); }
    if (role === 'broker' && req.body?.licenseNumber !== undefined) {
      params.push(sanitizeString(req.body.licenseNumber, 60)); sets.push(`license_number = $${params.length}`);
    }
  }

  sets.push('updated_at = NOW()');
  params.push(req.user.id);

  const r = await query(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
  if (!r.rows[0]) throw new ApiError(404, 'Account not found.');

  const safeAccount = role === 'admin' ? mapAdmin(r.rows[0]) : role === 'broker' ? mapBroker(r.rows[0]) : mapUser(r.rows[0]);

  res.json({
    success: true,
    message: 'Profile updated successfully.',
    user: safeAccount,
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { error, data } = validatePasswordChange(req.body);
  if (error) throw new ApiError(400, error);

  const role = req.user.role;
  const table = role === 'admin' ? 'admins' : role === 'broker' ? 'brokers' : 'users';
  const r = await query(`SELECT id, password_hash FROM ${table} WHERE id = $1 LIMIT 1`, [req.user.id]);
  if (!r.rows[0]) throw new ApiError(404, 'Account not found.');

  const isMatch = await bcrypt.compare(data.currentPassword, r.rows[0].password_hash);
  if (!isMatch) throw new ApiError(400, 'Current password is incorrect.');

  const newHash = await bcrypt.hash(data.newPassword, 12);
  await query(`UPDATE ${table} SET password_hash = $1, updated_at = NOW() WHERE id = $2`, [newHash, req.user.id]);

  res.json({ success: true, message: 'Password changed successfully.' });
});

export const logout = asyncHandler(async (_req, res) => {
  res.json({ success: true, message: 'Signed out successfully.' });
});
