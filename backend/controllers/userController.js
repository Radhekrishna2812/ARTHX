import { query } from '../config/db.js';
import { mapUser } from '../db/mappers.js';
import { logBrokerActivity } from '../services/activityLogger.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { getPagination, sanitizeString } from '../utils/sanitize.js';
import { computeUsersPnlSummaryMap } from '../utils/pnlCalculator.js';

export const listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 100, 500);
  const where = [];
  const params = [];

  if (req.query.search) {
    params.push(`%${sanitizeString(req.query.search, 100)}%`);
    const p = `$${params.length}`;
    where.push(`(name ILIKE ${p} OR email ILIKE ${p} OR country ILIKE ${p})`);
  }
  if (req.query.status === 'active' || req.query.status === 'inactive') {
    params.push(req.query.status);
    where.push(`status = $${params.length}`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const dataParams = [...params, limit, skip];

  const [itemsRes, countRes, activeRes, inactiveRes] = await Promise.all([
    query(`SELECT * FROM users ${clause} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, dataParams),
    query(`SELECT COUNT(*)::int AS cnt FROM users ${clause}`, params),
    query("SELECT COUNT(*)::int AS cnt FROM users WHERE status = 'active'"),
    query("SELECT COUNT(*)::int AS cnt FROM users WHERE status = 'inactive'"),
  ]);

  const total = countRes.rows[0].cnt;
  const activeCount = activeRes.rows[0].cnt;
  const inactiveCount = inactiveRes.rows[0].cnt;

  const userIds = itemsRes.rows.map((row) => row.id);
  let pnlByUser = new Map();
  let walletByUser = new Map();
  if (userIds.length > 0) {
    const [txRes, hRes, wRes] = await Promise.all([
      query(
        `SELECT id, user_id, stock_id, stock_symbol, stock_name, type, quantity, execution_price, total_amount,
                average_buy_price, cost_basis, realized_pnl, realized_pnl_percent, status
         FROM transactions
         WHERE user_id = ANY($1::uuid[])
         ORDER BY executed_at ASC, id ASC`,
        [userIds]
      ),
      query(
        `SELECT p.user_id, p.stock_id, p.quantity, p.average_buy_price, s.symbol, s.name, s.currency, s.current_price
         FROM portfolios p
         JOIN stocks s ON s.id = p.stock_id
         WHERE p.user_id = ANY($1::uuid[]) AND p.quantity > 0`,
        [userIds]
      ),
      query(`SELECT user_id, balance FROM wallets WHERE user_id = ANY($1::uuid[])`, [userIds]),
    ]);
    pnlByUser = computeUsersPnlSummaryMap(userIds, txRes.rows, hRes.rows);
    walletByUser = new Map(wRes.rows.map((w) => [w.user_id, Number(w.balance)]));
  }

  res.json({
    success: true,
    data: itemsRes.rows.map((row) => {
      const ps = pnlByUser.get(row.id) || {};
      return {
        ...mapUser(row),
        walletBalance: walletByUser.has(row.id) ? walletByUser.get(row.id) : 1000000,
        holdingsCount: Number(ps.holdingsCount || 0),
        tradeCount: Number(ps.totalTrades || 0),
        realizedPnl: Number(ps.realizedPnl || 0),
        realizedPnlPercent: Number(ps.realizedPnlPercent || 0),
        unrealizedPnl: Number(ps.unrealizedPnl || 0),
        unrealizedPnlPercent: Number(ps.unrealizedPnlPercent || 0),
        totalPnl: Number(ps.totalPnl || 0),
        totalPnlPercent: Number(ps.totalPnlPercent || 0),
      };
    }),
    stats: { total: activeCount + inactiveCount, activeCount, inactiveCount },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

export const getUser = asyncHandler(async (req, res) => {
  const r = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!r.rows[0]) throw new ApiError(404, 'User account not found.');
  const wl = await query('SELECT stock_ids FROM watchlists WHERE user_id = $1 LIMIT 1', [req.params.id]);
  const list = Array.isArray(wl.rows[0]?.stock_ids) ? wl.rows[0].stock_ids : [];
  res.json({ success: true, data: { ...mapUser(r.rows[0]), watchlistCount: list.length } });
});

export const updateUser = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'User account not found.');
  const u = existing.rows[0];

  const r = await query(
    `UPDATE users SET name=$1, phone=$2, country=$3, bio=$4, updated_at=NOW() WHERE id=$5 RETURNING *`,
    [
      req.body?.name !== undefined ? sanitizeString(req.body.name, 100) : u.name,
      req.body?.phone !== undefined ? sanitizeString(req.body.phone, 25) : u.phone,
      req.body?.country !== undefined ? sanitizeString(req.body.country, 80) : u.country,
      req.body?.bio !== undefined ? sanitizeString(req.body.bio, 300) : u.bio,
      req.params.id,
    ]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'user',
    entityId: req.params.id,
    description: `Updated user account ${u.email}.`,
  });

  res.json({ success: true, message: 'User account updated.', data: mapUser(r.rows[0]) });
});

export const toggleUserStatus = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'User account not found.');
  const u = existing.rows[0];

  const nextStatus =
    req.body?.status === 'active' || req.body?.status === 'inactive'
      ? req.body.status
      : u.status === 'active'
      ? 'inactive'
      : 'active';

  const r = await query('UPDATE users SET status=$1, token_version=token_version+1, updated_at=NOW() WHERE id=$2 RETURNING *', [nextStatus, req.params.id]);

  await logBrokerActivity({
    broker: req.user,
    action: 'STATUS_CHANGE',
    entityType: 'user',
    entityId: req.params.id,
    description: `Changed user status for ${u.email} to ${nextStatus}.`,
    metadata: { status: nextStatus },
  });

  res.json({
    success: true,
    message: `User account ${nextStatus === 'active' ? 'activated' : 'deactivated'}.`,
    data: mapUser(r.rows[0]),
  });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const r = await query('DELETE FROM users WHERE id = $1 RETURNING email', [req.params.id]);
  if (!r.rows[0]) throw new ApiError(404, 'User account not found.');

  await logBrokerActivity({
    broker: req.user,
    action: 'DELETE',
    entityType: 'user',
    entityId: req.params.id,
    description: `Deleted user account ${r.rows[0].email}.`,
  });

  res.json({ success: true, message: 'User account deleted.' });
});
