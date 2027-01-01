import { query } from '../config/db.js';
import { mapIndex, mapHistory } from '../db/mappers.js';
import { logBrokerActivity, getBrokerActorId } from '../services/activityLogger.js';
import { setIndexAnchorPrice, clearIndexAnchorPrice } from '../services/marketDataService.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { validateIndexPayload } from '../validators/marketValidators.js';
import { isValidUuid } from '../utils/sanitize.js';

export const listIndices = asyncHandler(async (req, res) => {
  const where = [];
  const params = [];

  if (req.query.status === 'active' || req.query.status === 'inactive') {
    params.push(req.query.status); where.push(`status = $${params.length}`);
  }
  if (req.query.exchange && req.query.exchange !== 'all') {
    params.push(String(req.query.exchange).toUpperCase()); where.push(`exchange = $${params.length}`);
  }
  if (req.query.category && req.query.category !== 'all') {
    params.push(req.query.category); where.push(`category = $${params.length}`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const r = await query(`SELECT * FROM market_indices ${clause} ORDER BY category ASC, name ASC`, params);
  res.json({ success: true, data: r.rows.map(mapIndex) });
});

export const getIndex = asyncHandler(async (req, res) => {
  const idOrSymbol = req.params.id;
  const r = isValidUuid(idOrSymbol)
    ? await query('SELECT * FROM market_indices WHERE id = $1 LIMIT 1', [idOrSymbol])
    : await query('SELECT * FROM market_indices WHERE symbol = $1 LIMIT 1', [idOrSymbol.toUpperCase()]);
  if (!r.rows[0]) throw new ApiError(404, 'Market index not found.');
  const index = mapIndex(r.rows[0]);
  const histRes = await query('SELECT * FROM market_history WHERE index_id = $1 ORDER BY date ASC LIMIT 180', [index.id]);
  res.json({ success: true, data: { index, history: histRes.rows.map(mapHistory) } });
});

export const createIndex = asyncHandler(async (req, res) => {
  const { error, data } = validateIndexPayload(req.body, false);
  if (error) throw new ApiError(400, error);

  const prev = data.previousClose || data.value;
  const change = Number((data.value - prev).toFixed(2));
  const changePercent = prev > 0 ? Number(((change / prev) * 100).toFixed(2)) : 0;

  const r = await query(
    `INSERT INTO market_indices (name, symbol, exchange, category, value, previous_close, open, day_high, day_low, change, change_percent, description, sparkline, data_source, status, last_updated_at, updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15,NOW(),$16) RETURNING *`,
    [
      data.name, data.symbol, data.exchange || 'NSE', data.category || 'benchmark',
      data.value, prev, data.open || data.value, data.dayHigh || data.value, data.dayLow || data.value,
      change, changePercent, data.description || '', JSON.stringify([prev, data.value]),
      data.dataSource || 'manual', data.status || 'active', getBrokerActorId(req.user),
    ]
  );

  const index = mapIndex(r.rows[0]);
  await logBrokerActivity({
    broker: req.user,
    action: 'CREATE',
    entityType: 'market_index',
    entityId: index.id,
    description: `Created market index ${index.name} (${index.symbol}) at ${index.value}.`,
  });

  res.status(201).json({ success: true, message: 'Market index created successfully.', data: index });
});

export const updateIndex = asyncHandler(async (req, res) => {
  const { error, data } = validateIndexPayload(req.body, true);
  if (error) throw new ApiError(400, error);

  const existing = await query('SELECT * FROM market_indices WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Market index not found.');
  const i = existing.rows[0];

  const val = data.value ?? i.value;
  const prev = data.previousClose ?? i.previous_close ?? val;
  const valueChanged = data.value !== undefined && Number(val) !== Number(i.value);
  const prevChanged = data.previousClose !== undefined && Number(prev) !== Number(i.previous_close);
  const explicitlyChangedSource = data.dataSource !== undefined && data.dataSource !== i.data_source;
  const nextSource =
    valueChanged || prevChanged
      ? (data.dataSource === 'manual' || !explicitlyChangedSource ? 'manual' : data.dataSource)
      : (data.dataSource ?? i.data_source);
  const change = Number((val - prev).toFixed(2));
  const changePercent = prev > 0 ? Number(((change / prev) * 100).toFixed(2)) : 0;
  const spark = [...(Array.isArray(i.sparkline) ? i.sparkline : []).slice(-11), val];

  const r = await query(
    `UPDATE market_indices SET name=$1, symbol=$2, exchange=$3, category=$4, value=$5, previous_close=$6,
     open=$7, day_high=$8, day_low=$9, change=$10, change_percent=$11, description=$12, sparkline=$13::jsonb,
     data_source=$14, status=$15, last_updated_at=NOW(), updated_by=$16, updated_at=NOW() WHERE id=$17 RETURNING *`,
    [
      data.name ?? i.name, data.symbol ?? i.symbol, data.exchange ?? i.exchange, data.category ?? i.category,
      val, prev, data.open ?? i.open, data.dayHigh ?? i.day_high, data.dayLow ?? i.day_low,
      change, changePercent, data.description ?? i.description, JSON.stringify(spark),
      nextSource, data.status ?? i.status, getBrokerActorId(req.user), i.id,
    ]
  );

  const index = mapIndex(r.rows[0]);
  if (nextSource === 'manual' && (valueChanged || prevChanged)) {
    setIndexAnchorPrice(index.symbol, val);
  } else if (explicitlyChangedSource && nextSource === 'live') {
    clearIndexAnchorPrice(index.symbol);
  }
  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'market_index',
    entityId: index.id,
    description: `Updated market index ${index.name} (${index.symbol}) to ${index.value}.`,
  });

  res.json({ success: true, message: 'Market index updated successfully.', data: index });
});

export const deleteIndex = asyncHandler(async (req, res) => {
  const r = await query('DELETE FROM market_indices WHERE id = $1 RETURNING name, symbol', [req.params.id]);
  if (!r.rows[0]) throw new ApiError(404, 'Market index not found.');

  await logBrokerActivity({
    broker: req.user,
    action: 'DELETE',
    entityType: 'market_index',
    entityId: req.params.id,
    description: `Deleted market index ${r.rows[0].name} (${r.rows[0].symbol}).`,
  });

  res.json({ success: true, message: 'Market index deleted successfully.' });
});
