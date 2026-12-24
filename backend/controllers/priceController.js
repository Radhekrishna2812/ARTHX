import { query } from '../config/db.js';
import { mapStock, mapStockPrice } from '../db/mappers.js';
import { logBrokerActivity, getBrokerActorId } from '../services/activityLogger.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { validatePricePayload } from '../validators/marketValidators.js';
import { getPagination } from '../utils/sanitize.js';

export const listPrices = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 40, 200);
  const where = [];
  const params = [];

  if (req.query.stockId) { params.push(req.query.stockId); where.push(`p.stock_id = $${params.length}`); }
  if (req.query.symbol) { params.push(String(req.query.symbol).toUpperCase()); where.push(`p.symbol = $${params.length}`); }
  if (req.query.dataSource && req.query.dataSource !== 'all') { params.push(req.query.dataSource); where.push(`p.data_source = $${params.length}`); }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rowsRes, countRes] = await Promise.all([
    query(
      `SELECT p.*, s.symbol AS stock_symbol, s.name AS stock_name, s.exchange AS stock_exchange, s.currency AS stock_currency,
              b.name AS broker_name, b.email AS broker_email
       FROM stock_prices p
       LEFT JOIN stocks s ON s.id = p.stock_id
       LEFT JOIN brokers b ON b.id = p.recorded_by
       ${clause}
       ORDER BY p.recorded_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, skip]
    ),
    query(`SELECT COUNT(*)::int AS cnt FROM stock_prices p ${clause}`, params),
  ]);

  const total = countRes.rows[0].cnt;
  res.json({
    success: true,
    data: rowsRes.rows.map(mapStockPrice),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

export const addPrice = asyncHandler(async (req, res) => {
  const { error, data } = validatePricePayload(req.body);
  if (error) throw new ApiError(400, error);

  const sRes = await query('SELECT * FROM stocks WHERE id = $1 LIMIT 1', [data.stockId]);
  const s = sRes.rows[0];
  if (!s) throw new ApiError(404, 'Stock listing not found.');

  const previousClose = data.previousClose !== undefined ? data.previousClose : s.current_price || data.price;
  const change = Number((data.price - previousClose).toFixed(2));
  const changePercent = previousClose > 0 ? Number(((change / previousClose) * 100).toFixed(2)) : 0;
  const recordDate = Number.isNaN(data.recordedAt.getTime()) ? new Date() : data.recordedAt;

  const pRes = await query(
    `INSERT INTO stock_prices (stock_id, symbol, price, previous_close, change, change_percent, volume, open, high, low, data_source, notes, recorded_at, recorded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
    [
      s.id, s.symbol, data.price, previousClose, change, changePercent,
      data.volume, data.open, data.high, data.low, data.dataSource, data.notes, recordDate, getBrokerActorId(req.user),
    ]
  );

  const spark = Array.isArray(s.sparkline) ? s.sparkline : [];
  const nextSpark = [...spark.slice(-11), data.price];
  const nextHigh = Math.max(data.high, data.price);
  const nextLow = Math.min(data.low, data.price);
  const w52High = Math.max(Number(s.week52_high || 0), data.price);
  const w52Low = Number(s.week52_low || 0) === 0 ? data.price : Math.min(Number(s.week52_low), data.price);

  const uRes = await query(
    `UPDATE stocks SET previous_close=$1, current_price=$2, open_price=$3, day_high=$4, day_low=$5,
     week52_high=$6, week52_low=$7, change=$8, change_percent=$9,
     volume=CASE WHEN $10 > 0 THEN $10 ELSE volume END, data_source=$11, last_price_updated_at=$12,
     sparkline=$13::jsonb, updated_by=$14, updated_at=NOW()
     WHERE id=$15 RETURNING *`,
    [
      previousClose, data.price, data.open, nextHigh, nextLow,
      w52High, w52Low, change, changePercent, data.volume, data.dataSource,
      recordDate, JSON.stringify(nextSpark), getBrokerActorId(req.user), s.id,
    ]
  );

  const dayStart = new Date(Date.UTC(recordDate.getUTCFullYear(), recordDate.getUTCMonth(), recordDate.getUTCDate()));
  await query(
    `INSERT INTO market_history (stock_id, symbol, entity_type, open, high, low, close, volume, data_source, date)
     VALUES ($1,$2,'stock',$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (entity_type, symbol, date)
     DO UPDATE SET open=$3, high=GREATEST(market_history.high,$4), low=LEAST(market_history.low,$5),
     close=$6, volume=$7, data_source=$8, updated_at=NOW()`,
    [s.id, s.symbol, data.open, nextHigh, nextLow, data.price, data.volume, data.dataSource, dayStart]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'CREATE',
    entityType: 'stock_price',
    entityId: pRes.rows[0].id,
    description: `Recorded ${data.dataSource} price ${data.price} for ${s.symbol} (${changePercent >= 0 ? '+' : ''}${changePercent}%).`,
  });

  res.status(201).json({
    success: true,
    message: 'Stock price recorded and historical chart updated.',
    data: mapStockPrice(pRes.rows[0]),
    stock: mapStock(uRes.rows[0]),
  });
});

export const updatePrice = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM stock_prices WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Price record not found.');
  const rec = existing.rows[0];

  const price = req.body?.price !== undefined ? Number(Number(req.body.price).toFixed(2)) : Number(rec.price);
  if (!Number.isFinite(price) || price < 0) throw new ApiError(400, 'Invalid price value.');
  const previousClose = req.body?.previousClose !== undefined ? Number(req.body.previousClose) || 0 : Number(rec.previous_close);
  const change = Number((price - previousClose).toFixed(2));
  const changePercent = previousClose > 0 ? Number(((change / previousClose) * 100).toFixed(2)) : 0;
  const volume = req.body?.volume !== undefined ? Math.max(0, Math.round(Number(req.body.volume) || 0)) : rec.volume;
  const notes = req.body?.notes !== undefined ? String(req.body.notes).slice(0, 250) : rec.notes;
  const dataSource = ['live', 'delayed', 'historical', 'simulated', 'manual'].includes(req.body?.dataSource) ? req.body.dataSource : rec.data_source;

  const r = await query(
    `UPDATE stock_prices SET price=$1, previous_close=$2, change=$3, change_percent=$4, volume=$5, notes=$6, data_source=$7, updated_at=NOW()
     WHERE id=$8 RETURNING *`,
    [price, previousClose, change, changePercent, volume, notes, dataSource, rec.id]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'stock_price',
    entityId: rec.id,
    description: `Updated price record for ${rec.symbol} to ${price}.`,
  });

  res.json({ success: true, message: 'Price record updated.', data: mapStockPrice(r.rows[0]) });
});

export const deletePrice = asyncHandler(async (req, res) => {
  const r = await query('DELETE FROM stock_prices WHERE id = $1 RETURNING symbol, price', [req.params.id]);
  if (!r.rows[0]) throw new ApiError(404, 'Price record not found.');

  await logBrokerActivity({
    broker: req.user,
    action: 'DELETE',
    entityType: 'stock_price',
    entityId: req.params.id,
    description: `Deleted price record for ${r.rows[0].symbol} (${r.rows[0].price}).`,
  });

  res.json({ success: true, message: 'Price record deleted.' });
});
