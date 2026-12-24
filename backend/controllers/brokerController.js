import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { mapBroker, BROKER_PERMISSIONS, MAX_BROKERS } from '../db/mappers.js';
import { logBrokerActivity } from '../services/activityLogger.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { sanitizeEmail, sanitizeString } from '../utils/sanitize.js';
import { validateEmail } from '../validators/authValidators.js';

export const listBrokers = asyncHandler(async (req, res) => {
  const where = [];
  const params = [];

  if (req.query.search) {
    params.push(`%${sanitizeString(req.query.search, 100)}%`);
    const p = `$${params.length}`;
    where.push(`(name ILIKE ${p} OR email ILIKE ${p} OR license_number ILIKE ${p} OR department ILIKE ${p})`);
  }
  if (req.query.status === 'active' || req.query.status === 'inactive') {
    params.push(req.query.status);
    where.push(`status = $${params.length}`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const r = await query(`SELECT * FROM brokers ${clause} ORDER BY is_primary DESC, created_at DESC`, params);

  const countRes = await query('SELECT COUNT(*)::int AS cnt FROM brokers');

  res.json({
    success: true,
    data: r.rows.map(mapBroker),
    availablePermissions: BROKER_PERMISSIONS,
    totalBrokers: countRes.rows[0].cnt,
    maxBrokers: MAX_BROKERS,
  });
});

export const createBroker = asyncHandler(async (req, res) => {
  const name = sanitizeString(req.body?.name, 100);
  const email = sanitizeEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const licenseNumber = sanitizeString(req.body?.licenseNumber, 60);
  const department = sanitizeString(req.body?.department || 'Market Operations', 80);
  const phone = sanitizeString(req.body?.phone, 25);

  if (name.length < 2) throw new ApiError(400, 'Broker name must be at least 2 characters long.');
  if (!validateEmail(email)) throw new ApiError(400, 'Please provide a valid email address.');
  if (password.length < 8) throw new ApiError(400, 'Temporary password must be at least 8 characters long.');

  const countRes = await query('SELECT COUNT(*)::int AS cnt FROM brokers');
  if (countRes.rows[0].cnt >= MAX_BROKERS) {
    throw new ApiError(400, `Maximum broker limit reached. Only ${MAX_BROKERS} brokers are allowed.`);
  }

  const [bRes, uRes] = await Promise.all([
    query('SELECT id FROM brokers WHERE email = $1 LIMIT 1', [email]),
    query('SELECT id FROM users WHERE email = $1 LIMIT 1', [email]),
  ]);
  if (bRes.rows.length || uRes.rows.length) {
    throw new ApiError(409, 'An account with this email address already exists.');
  }

  const permissions = Array.isArray(req.body?.permissions)
    ? req.body.permissions.filter((p) => BROKER_PERMISSIONS.includes(p))
    : BROKER_PERMISSIONS;
  const finalPerms = permissions.length ? permissions : BROKER_PERMISSIONS;
  const passwordHash = await bcrypt.hash(password, 12);
  const status = req.body?.status === 'inactive' ? 'inactive' : 'active';

  const r = await query(
    `INSERT INTO brokers (name, email, password_hash, license_number, department, phone, permissions, role, status, is_primary)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,'broker',$8,false) RETURNING *`,
    [name, email, passwordHash, licenseNumber, department, phone, JSON.stringify(finalPerms), status]
  );

  const broker = mapBroker(r.rows[0]);
  await logBrokerActivity({
    broker: req.user,
    action: 'CREATE',
    entityType: 'broker',
    entityId: broker.id,
    description: `Created broker account ${broker.name} (${broker.email}).`,
  });

  res.status(201).json({ success: true, message: 'Broker account created successfully.', data: broker });
});

export const updateBroker = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM brokers WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Broker account not found.');
  const b = existing.rows[0];

  let nextPerms = Array.isArray(b.permissions) ? b.permissions : [];
  if (Array.isArray(req.body?.permissions) && !b.is_primary) {
    nextPerms = req.body.permissions.filter((p) => BROKER_PERMISSIONS.includes(p));
  }

  let nextHash = b.password_hash;
  if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
    if (req.body.password.length < 8) {
      throw new ApiError(400, 'New password must be at least 8 characters long.');
    }
    nextHash = await bcrypt.hash(req.body.password, 12);
  }

  const r = await query(
    `UPDATE brokers SET name=$1, license_number=$2, department=$3, phone=$4, permissions=$5::jsonb, password_hash=$6, updated_at=NOW()
     WHERE id=$7 RETURNING *`,
    [
      req.body?.name !== undefined ? sanitizeString(req.body.name, 100) : b.name,
      req.body?.licenseNumber !== undefined ? sanitizeString(req.body.licenseNumber, 60) : b.license_number,
      req.body?.department !== undefined ? sanitizeString(req.body.department, 80) : b.department,
      req.body?.phone !== undefined ? sanitizeString(req.body.phone, 25) : b.phone,
      JSON.stringify(nextPerms),
      nextHash,
      req.params.id,
    ]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'broker',
    entityId: req.params.id,
    description: `Updated broker account ${b.email}.`,
  });

  res.json({ success: true, message: 'Broker account updated.', data: mapBroker(r.rows[0]) });
});

export const toggleBrokerStatus = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM brokers WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Broker account not found.');
  const b = existing.rows[0];

  if (b.is_primary) throw new ApiError(400, 'The primary broker account cannot be deactivated.');
  if (String(b.id) === String(req.user.id)) throw new ApiError(400, 'You cannot deactivate your own active broker session.');

  const nextStatus =
    req.body?.status === 'active' || req.body?.status === 'inactive'
      ? req.body.status
      : b.status === 'active'
      ? 'inactive'
      : 'active';

  const r = await query('UPDATE brokers SET status=$1, token_version=token_version+1, updated_at=NOW() WHERE id=$2 RETURNING *', [nextStatus, b.id]);

  await logBrokerActivity({
    broker: req.user,
    action: 'STATUS_CHANGE',
    entityType: 'broker',
    entityId: b.id,
    description: `Changed broker status for ${b.email} to ${nextStatus}.`,
    metadata: { status: nextStatus },
  });

  res.json({
    success: true,
    message: `Broker account ${nextStatus === 'active' ? 'activated' : 'deactivated'}.`,
    data: mapBroker(r.rows[0]),
  });
});

export const deleteBroker = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM brokers WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Broker account not found.');
  const b = existing.rows[0];
  if (b.is_primary) throw new ApiError(400, 'The primary broker account cannot be deleted.');
  if (String(b.id) === String(req.user.id)) throw new ApiError(400, 'You cannot delete your own account.');

  await query('DELETE FROM brokers WHERE id = $1', [b.id]);

  await logBrokerActivity({
    broker: req.user,
    action: 'DELETE',
    entityType: 'broker',
    entityId: b.id,
    description: `Deleted broker account ${b.email}.`,
  });

  res.json({ success: true, message: 'Broker account deleted.' });
});
