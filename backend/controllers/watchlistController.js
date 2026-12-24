import { query } from '../config/db.js';
import { mapStock } from '../db/mappers.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { isValidUuid, sanitizeString } from '../utils/sanitize.js';

async function loadPopulatedWatchlist(userId) {
  let wlRes = await query('SELECT * FROM watchlists WHERE user_id = $1 LIMIT 1', [userId]);
  if (!wlRes.rows[0]) {
    wlRes = await query(
      "INSERT INTO watchlists (user_id, name, stock_ids) VALUES ($1, 'My Watchlist', '[]'::jsonb) RETURNING *",
      [userId]
    );
  }
  const wl = wlRes.rows[0];
  const ids = Array.isArray(wl.stock_ids) ? wl.stock_ids.filter((id) => isValidUuid(String(id))) : [];
  let stocks = [];
  if (ids.length) {
    const sRes = await query(
      `SELECT s.*, c.name AS company_name, c.symbol AS company_symbol, c.sector AS company_sector, c.exchange AS company_exchange
       FROM stocks s LEFT JOIN companies c ON c.id = s.company_id WHERE s.id = ANY($1::uuid[])`,
      [ids]
    );
    stocks = sRes.rows.map((r) => mapStock(r));
  }
  return {
    id: wl.id,
    _id: wl.id,
    userId: wl.user_id,
    name: wl.name,
    stockIds: stocks,
    createdAt: wl.created_at,
    updatedAt: wl.updated_at,
  };
}

export const getMyWatchlist = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await loadPopulatedWatchlist(req.user.id) });
});

export const addToWatchlist = asyncHandler(async (req, res) => {
  const stockId = String(req.body?.stockId || '');
  if (!isValidUuid(stockId)) throw new ApiError(400, 'Valid stockId is required.');

  const sRes = await query('SELECT id, symbol FROM stocks WHERE id = $1 LIMIT 1', [stockId]);
  if (!sRes.rows[0]) throw new ApiError(404, 'Stock listing not found.');

  let wlRes = await query('SELECT * FROM watchlists WHERE user_id = $1 LIMIT 1', [req.user.id]);
  if (!wlRes.rows[0]) {
    const name = sanitizeString(req.body?.name, 80) || 'My Watchlist';
    await query('INSERT INTO watchlists (user_id, name, stock_ids) VALUES ($1, $2, $3::jsonb)', [
      req.user.id, name, JSON.stringify([stockId]),
    ]);
  } else {
    const current = Array.isArray(wlRes.rows[0].stock_ids) ? wlRes.rows[0].stock_ids : [];
    if (!current.includes(stockId)) {
      current.push(stockId);
      await query('UPDATE watchlists SET stock_ids = $1::jsonb, updated_at = NOW() WHERE user_id = $2', [
        JSON.stringify(current), req.user.id,
      ]);
    }
  }

  res.status(200).json({
    success: true,
    message: `${sRes.rows[0].symbol} added to your watchlist.`,
    data: await loadPopulatedWatchlist(req.user.id),
  });
});

export const removeFromWatchlist = asyncHandler(async (req, res) => {
  const stockId = req.params.stockId;
  if (!isValidUuid(stockId)) throw new ApiError(400, 'Invalid stock identifier.');

  const wlRes = await query('SELECT stock_ids FROM watchlists WHERE user_id = $1 LIMIT 1', [req.user.id]);
  if (wlRes.rows[0]) {
    const next = (Array.isArray(wlRes.rows[0].stock_ids) ? wlRes.rows[0].stock_ids : []).filter(
      (id) => String(id) !== stockId
    );
    await query('UPDATE watchlists SET stock_ids = $1::jsonb, updated_at = NOW() WHERE user_id = $2', [
      JSON.stringify(next), req.user.id,
    ]);
  }

  res.json({
    success: true,
    message: 'Stock removed from your watchlist.',
    data: await loadPopulatedWatchlist(req.user.id),
  });
});

export const renameWatchlist = asyncHandler(async (req, res) => {
  const name = sanitizeString(req.body?.name, 80);
  if (!name) throw new ApiError(400, 'Watchlist name is required.');

  await query(
    `INSERT INTO watchlists (user_id, name, stock_ids) VALUES ($1, $2, '[]'::jsonb)
     ON CONFLICT (user_id) DO UPDATE SET name = $2, updated_at = NOW()`,
    [req.user.id, name]
  );

  res.json({ success: true, message: 'Watchlist name updated.', data: await loadPopulatedWatchlist(req.user.id) });
});
