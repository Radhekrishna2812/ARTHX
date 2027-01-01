import { query } from '../config/db.js';
import { mapStock, mapHistory, mapStockPrice } from '../db/mappers.js';
import { logBrokerActivity, getBrokerActorId } from '../services/activityLogger.js';
import {
  getStockFluctuationPlans,
  setStockFluctuationPlan,
  clearStockFluctuationPlan,
  processStockFluctuationPlans,
  setStockAnchorPrice,
  clearStockAnchorPrice,
  syncSingleStockFromProvider,
} from '../services/marketDataService.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { validateStockPayload } from '../validators/marketValidators.js';
import { getPagination, isValidUuid, sanitizeString } from '../utils/sanitize.js';

const SORT_MAP = {
  symbol: 's.symbol ASC',
  name: 's.name ASC',
  price_asc: 's.current_price ASC',
  price_desc: 's.current_price DESC',
  change_asc: 's.change_percent ASC',
  change_desc: 's.change_percent DESC',
  volume_desc: 's.volume DESC',
  marketCap_desc: 's.market_cap DESC, s.symbol ASC',
};

const STOCK_JOIN = `
  SELECT s.*,
    c.name AS company_name, c.symbol AS company_symbol, c.sector AS company_sector,
    c.exchange AS company_exchange, c.description AS company_description,
    c.headquarters AS company_headquarters, c.ceo AS company_ceo,
    c.founded_year AS company_founded_year, c.employees AS company_employees,
    c.website AS company_website, c.market_cap AS company_market_cap, c.isin AS company_isin
  FROM stocks s
  LEFT JOIN companies c ON c.id = s.company_id
`;

export const listStocks = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 50, 200);
  const where = [];
  const params = [];

  if (req.query.search) {
    params.push(`%${sanitizeString(req.query.search, 100)}%`);
    const p = `$${params.length}`;
    where.push(`(s.symbol ILIKE ${p} OR s.name ILIKE ${p} OR s.sector ILIKE ${p})`);
  }
  if (req.query.exchange && req.query.exchange !== 'all') {
    params.push(String(req.query.exchange).toUpperCase());
    where.push(`s.exchange = $${params.length}`);
  }
  if (req.query.sector && req.query.sector !== 'all') {
    params.push(req.query.sector);
    where.push(`s.sector = $${params.length}`);
  }
  if (req.query.listingStatus && req.query.listingStatus !== 'all') {
    params.push(req.query.listingStatus);
    where.push(`s.listing_status = $${params.length}`);
  }
  if (req.query.featured === 'true') where.push('s.is_featured = TRUE');
  if (req.query.mover === 'gainers') where.push('s.change_percent > 0');
  else if (req.query.mover === 'losers') where.push('s.change_percent < 0');

  let orderBy = SORT_MAP[req.query.sort] || 's.market_cap DESC, s.symbol ASC';
  if (req.query.mover === 'gainers' && !req.query.sort) orderBy = 's.change_percent DESC';
  if (req.query.mover === 'losers' && !req.query.sort) orderBy = 's.change_percent ASC';

  if (process.env.VERCEL) {
    await processStockFluctuationPlans().catch(() => {});
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const [rowsRes, countRes, exRes, secRes, plans] = await Promise.all([
    query(`${STOCK_JOIN} ${clause} ORDER BY ${orderBy} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, skip]),
    query(`SELECT COUNT(*)::int AS cnt FROM stocks s ${clause}`, params),
    query('SELECT DISTINCT exchange FROM stocks ORDER BY exchange ASC'),
    query('SELECT DISTINCT sector FROM stocks ORDER BY sector ASC'),
    getStockFluctuationPlans(),
  ]);

  const total = countRes.rows[0].cnt;
  res.json({
    success: true,
    data: rowsRes.rows.map((r) => ({ ...mapStock(r), fluctuationPlan: plans?.[r.symbol] || null })),
    filters: {
      exchanges: exRes.rows.map((r) => r.exchange),
      sectors: secRes.rows.map((r) => r.sector),
    },
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

export const getGainers = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const r = await query(
    `${STOCK_JOIN} WHERE s.listing_status = 'active' AND s.change_percent > 0 ORDER BY s.change_percent DESC LIMIT $1`,
    [limit]
  );
  res.json({ success: true, data: r.rows.map((row) => mapStock(row)) });
});

export const getLosers = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const r = await query(
    `${STOCK_JOIN} WHERE s.listing_status = 'active' AND s.change_percent < 0 ORDER BY s.change_percent ASC LIMIT $1`,
    [limit]
  );
  res.json({ success: true, data: r.rows.map((row) => mapStock(row)) });
});

export const getStockDetails = asyncHandler(async (req, res) => {
  if (process.env.VERCEL) {
    await processStockFluctuationPlans().catch(() => {});
  }
  const idOrSymbol = req.params.symbol;
  const r = isValidUuid(idOrSymbol)
    ? await query(`${STOCK_JOIN} WHERE s.id = $1 LIMIT 1`, [idOrSymbol])
    : await query(`${STOCK_JOIN} WHERE s.symbol = $1 LIMIT 1`, [idOrSymbol.toUpperCase()]);

  if (!r.rows[0]) throw new ApiError(404, 'Stock listing not found.');
  const plans = await getStockFluctuationPlans();
  const stock = { ...mapStock(r.rows[0]), fluctuationPlan: plans?.[r.rows[0].symbol] || null };

  const range = String(req.query.range || '3M').toUpperCase();
  const rangeDaysMap = { '1W': 7, '1M': 30, '3M': 90, '6M': 180, '1Y': 365, ALL: 3650 };
  const days = rangeDaysMap[range] || 90;
  const since = new Date(Date.now() - days * 86400000);

  const [histRes, priceRes] = await Promise.all([
    query('SELECT * FROM market_history WHERE stock_id = $1 AND date >= $2 ORDER BY date ASC', [stock.id, since]),
    query('SELECT * FROM stock_prices WHERE stock_id = $1 ORDER BY recorded_at DESC LIMIT 15', [stock.id]),
  ]);

  res.json({
    success: true,
    data: {
      stock,
      history: histRes.rows.map(mapHistory),
      recentPrices: priceRes.rows.map(mapStockPrice),
    },
  });
});

export const createStock = asyncHandler(async (req, res) => {
  const { error, data } = validateStockPayload(req.body, false);
  if (error) throw new ApiError(400, error);

  const cRes = await query('SELECT * FROM companies WHERE id = $1 LIMIT 1', [data.companyId]);
  const company = cRes.rows[0];
  if (!company) throw new ApiError(404, 'Selected company does not exist.');

  const currentPrice = data.currentPrice ?? 0;
  const previousClose = data.previousClose || currentPrice;
  const change = Number((currentPrice - previousClose).toFixed(2));
  const changePercent = previousClose > 0 ? Number(((change / previousClose) * 100).toFixed(2)) : 0;
  const sparkline = currentPrice > 0 ? [previousClose || currentPrice, currentPrice] : [];

  const r = await query(
    `INSERT INTO stocks (company_id, symbol, name, exchange, sector, currency, listing_status,
     current_price, previous_close, open_price, day_high, day_low, week52_high, week52_low,
     change, change_percent, volume, market_cap, pe_ratio, dividend_yield, sparkline, data_source, is_featured, last_price_updated_at, updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::jsonb,$22,$23,NOW(),$24)
     RETURNING *`,
    [
      data.companyId,
      data.symbol,
      data.name,
      data.exchange || company.exchange,
      data.sector || company.sector,
      data.currency || 'INR',
      data.listingStatus || 'active',
      currentPrice,
      previousClose,
      data.openPrice || currentPrice,
      data.dayHigh || currentPrice,
      data.dayLow || currentPrice,
      data.week52High || currentPrice,
      data.week52Low || currentPrice,
      change,
      changePercent,
      data.volume || 0,
      data.marketCap || company.market_cap || 0,
      data.peRatio ?? null,
      data.dividendYield ?? null,
      JSON.stringify(sparkline),
      data.dataSource || 'manual',
      Boolean(data.isFeatured),
      getBrokerActorId(req.user),
    ]
  );

  const stock = mapStock(r.rows[0]);

  if (currentPrice > 0) {
    await query(
      `INSERT INTO stock_prices (stock_id, symbol, price, previous_close, change, change_percent, volume, open, high, low, data_source, notes, recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'Initial listing price',$12)`,
      [
        stock.id, stock.symbol, currentPrice, previousClose, change, changePercent,
        stock.volume, stock.openPrice, stock.dayHigh, stock.dayLow, stock.dataSource, getBrokerActorId(req.user),
      ]
    );
  }

  await logBrokerActivity({
    broker: req.user,
    action: 'CREATE',
    entityType: 'stock',
    entityId: stock.id,
    description: `Listed new stock ${stock.symbol} (${stock.name}) on ${stock.exchange}.`,
  });

  res.status(201).json({ success: true, message: 'Stock listing created successfully.', data: stock });
});

export const updateStock = asyncHandler(async (req, res) => {
  const { error, data } = validateStockPayload(req.body, true);
  if (error) throw new ApiError(400, error);

  const existing = await query('SELECT * FROM stocks WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Stock listing not found.');
  const s = existing.rows[0];

  const actorBrokerId = getBrokerActorId(req.user);
  const currentPrice = data.currentPrice ?? s.current_price;
  const previousClose = data.previousClose ?? s.previous_close;
  const prev = previousClose || currentPrice;
  const priceChanged = data.currentPrice !== undefined && Number(currentPrice) !== Number(s.current_price);
  const prevCloseChanged = data.previousClose !== undefined && Number(previousClose) !== Number(s.previous_close);
  const change = priceChanged || prevCloseChanged
    ? Number((currentPrice - prev).toFixed(2))
    : s.change;
  const changePercent = priceChanged || prevCloseChanged
    ? (prev > 0 ? Number(((change / prev) * 100).toFixed(2)) : 0)
    : s.change_percent;

  const baseOpen = data.openPrice ?? (Number(s.open_price) > 0 ? Number(s.open_price) : currentPrice);
  const dayHigh = data.dayHigh ?? (priceChanged ? Math.max(Number(s.day_high || currentPrice), currentPrice) : s.day_high);
  const dayLow = data.dayLow ?? (priceChanged
    ? (Number(s.day_low || 0) > 0 ? Math.min(Number(s.day_low), currentPrice) : currentPrice)
    : s.day_low);
  const week52High = data.week52High ?? (priceChanged ? Math.max(Number(s.week52_high || currentPrice), currentPrice) : s.week52_high);
  const week52Low = data.week52Low ?? (priceChanged
    ? (Number(s.week52_low || 0) > 0 ? Math.min(Number(s.week52_low), currentPrice) : currentPrice)
    : s.week52_low);
  const spark = Array.isArray(s.sparkline) ? s.sparkline : [];
  const nextSpark = priceChanged ? [...spark.slice(-11), currentPrice] : spark;
  const nextVolume = data.volume ?? s.volume;
  const explicitlyChangedSource = data.dataSource !== undefined && data.dataSource !== s.data_source;
  const resumingLiveFeed = !priceChanged && !prevCloseChanged && explicitlyChangedSource && data.dataSource !== 'manual';
  // Lock manually edited prices as 'manual' so live sync / random ticks cannot overwrite them
  const nextSource =
    priceChanged || prevCloseChanged
      ? (data.dataSource === 'manual' || !explicitlyChangedSource ? 'manual' : data.dataSource)
      : (data.dataSource ?? s.data_source);
  const now = new Date();

  const r = await query(
    `UPDATE stocks SET company_id=$1, symbol=$2, name=$3, exchange=$4, sector=$5, currency=$6,
     listing_status=$7, current_price=$8, previous_close=$9, open_price=$10, day_high=$11, day_low=$12,
     week52_high=$13, week52_low=$14, change=$15, change_percent=$16, volume=$17, market_cap=$18,
     pe_ratio=$19, dividend_yield=$20, sparkline=$21::jsonb, data_source=$22, is_featured=$23,
     last_price_updated_at=CASE WHEN $24::boolean THEN NOW() ELSE last_price_updated_at END,
     updated_by=$25, updated_at=NOW()
     WHERE id=$26 RETURNING *`,
    [
      data.companyId ?? s.company_id,
      data.symbol ?? s.symbol,
      data.name ?? s.name,
      data.exchange ?? s.exchange,
      data.sector ?? s.sector,
      data.currency ?? s.currency,
      data.listingStatus ?? s.listing_status,
      currentPrice,
      previousClose,
      baseOpen,
      dayHigh,
      dayLow,
      week52High,
      week52Low,
      change,
      changePercent,
      nextVolume,
      data.marketCap ?? s.market_cap,
      data.peRatio !== undefined ? data.peRatio : s.pe_ratio,
      data.dividendYield !== undefined ? data.dividendYield : s.dividend_yield,
      JSON.stringify(nextSpark),
      nextSource,
      typeof data.isFeatured === 'boolean' ? data.isFeatured : s.is_featured,
      priceChanged || prevCloseChanged,
      actorBrokerId,
      s.id,
    ]
  );

  let stock = mapStock(r.rows[0]);
  let planCleared = false;

  if (priceChanged || prevCloseChanged) {
    // Keep anchor synced and clear any stale auto-fluctuation plan when admin edits price manually
    if (nextSource === 'manual') {
      setStockAnchorPrice(stock.symbol, currentPrice);
      const cleared = await clearStockFluctuationPlan(stock.symbol).catch(() => ({ cleared: false }));
      planCleared = Boolean(cleared?.cleared);
    } else if (explicitlyChangedSource) {
      clearStockAnchorPrice(stock.symbol);
      const cleared = await clearStockFluctuationPlan(stock.symbol).catch(() => ({ cleared: false }));
      planCleared = Boolean(cleared?.cleared);
    }

    const actorLabel = req.user?.role === 'admin' ? 'Admin' : 'Broker';
    await query(
      `INSERT INTO stock_prices (stock_id, symbol, price, previous_close, change, change_percent, volume, open, high, low, data_source, notes, recorded_at, recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        stock.id, stock.symbol, currentPrice, previousClose, change, changePercent,
        nextVolume, baseOpen, dayHigh, dayLow, nextSource,
        `${actorLabel} immediate price update (${change >= 0 ? '+' : ''}${change}, ${changePercent >= 0 ? '+' : ''}${changePercent}%)`,
        now, actorBrokerId,
      ]
    );

    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    await query(
      `INSERT INTO market_history (stock_id, symbol, entity_type, open, high, low, close, volume, data_source, date)
       VALUES ($1,$2,'stock',$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (entity_type, symbol, date)
       DO UPDATE SET high=GREATEST(market_history.high,$4), low=LEAST(market_history.low,$5),
       close=$6, volume=$7, data_source=$8, updated_at=NOW()`,
      [stock.id, stock.symbol, baseOpen, Math.max(dayHigh, currentPrice), Math.min(dayLow || currentPrice, currentPrice), currentPrice, nextVolume, nextSource, dayStart]
    );
  } else if (resumingLiveFeed) {
    clearStockAnchorPrice(stock.symbol);
    const cleared = await clearStockFluctuationPlan(stock.symbol).catch(() => ({ cleared: false }));
    planCleared = Boolean(cleared?.cleared);
    if (data.dataSource === 'live') {
      const liveRes = await syncSingleStockFromProvider(stock.id).catch(() => ({ synced: false }));
      if (liveRes?.synced && liveRes.row) {
        stock = mapStock(liveRes.row);
      }
    }
  }

  const activePlans = planCleared ? null : await getStockFluctuationPlans().catch(() => null);
  stock = {
    ...stock,
    fluctuationPlan: planCleared ? null : (activePlans?.[stock.symbol] || null),
  };

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'stock',
    entityId: stock.id,
    description: priceChanged || prevCloseChanged
      ? `Updated stock ${stock.symbol} price to ${stock.currentPrice} (prev ${stock.previousClose}, ${changePercent >= 0 ? '+' : ''}${changePercent}%, source: ${stock.dataSource}).`
      : resumingLiveFeed
      ? `Resumed ${stock.dataSource} feed for stock ${stock.symbol} (${stock.currentPrice}).`
      : `Updated stock ${stock.symbol} (${stock.name}).`,
  });

  res.json({
    success: true,
    message: priceChanged || prevCloseChanged
      ? `${stock.symbol} updated to ${stock.currentPrice} (${changePercent >= 0 ? '+' : ''}${changePercent}%)${nextSource === 'manual' ? ' · locked as Manual' : ''}.`
      : resumingLiveFeed
      ? `${stock.symbol} switched back to ${stock.dataSource.toUpperCase()} feed.`
      : 'Stock listing updated successfully.',
    data: stock,
  });
});

export const deleteStock = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM stocks WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Stock listing not found.');
  const s = existing.rows[0];

  await query('DELETE FROM stocks WHERE id = $1', [s.id]);
  await clearStockFluctuationPlan(s.symbol).catch(() => {});
  // Clean deleted stock ID from watchlists jsonb arrays
  await query(
    `UPDATE watchlists SET stock_ids = COALESCE(
      (SELECT jsonb_agg(elem) FROM jsonb_array_elements_text(stock_ids) elem WHERE elem <> $1),
      '[]'::jsonb
    ), updated_at = NOW()`,
    [String(s.id)]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'DELETE',
    entityType: 'stock',
    entityId: s.id,
    description: `Deleted stock ${s.symbol} (${s.name}) and associated price records.`,
  });

  res.json({ success: true, message: 'Stock listing deleted successfully.' });
});

export const setStockFluctuation = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM stocks WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Stock listing not found.');
  const s = existing.rows[0];

  const targetPrice = Number(req.body?.targetPrice);
  const durationSeconds = Number(req.body?.durationSeconds);
  const stepSeconds = req.body?.stepSeconds !== undefined ? Number(req.body.stepSeconds) : 5;
  const holdTarget = req.body?.holdTarget !== undefined ? Boolean(req.body.holdTarget) : true;
  const startPrice =
    req.body?.startPrice !== undefined && Number(req.body.startPrice) > 0
      ? Number(req.body.startPrice)
      : Number(s.current_price || 0);

  if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
    throw new ApiError(400, 'Please enter a valid target price greater than 0.');
  }
  if (!Number.isFinite(durationSeconds) || durationSeconds < 2 || durationSeconds > 86400) {
    throw new ApiError(400, 'Duration must be between 2 and 86400 seconds.');
  }
  if (!Number.isFinite(stepSeconds) || stepSeconds < 1 || stepSeconds > 300) {
    throw new ApiError(400, 'Step interval must be between 1 and 300 seconds.');
  }
  if (!Number.isFinite(startPrice) || startPrice <= 0) {
    throw new ApiError(400, 'Current stock price must be greater than 0.');
  }

  const plan = await setStockFluctuationPlan({
    symbol: s.symbol,
    startPrice,
    targetPrice,
    durationSeconds,
    stepSeconds,
    holdTarget,
    updatedByName: req.user?.name || req.user?.email || 'Broker/Admin',
  });

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'stock_fluctuation',
    entityId: s.id,
    description: `Scheduled auto fluctuation for ${s.symbol}: ${plan.startPrice} → ${plan.targetPrice} over ${plan.durationSeconds}s (every ${plan.stepSeconds}s).`,
    metadata: plan,
  });

  res.json({
    success: true,
    message: `${s.symbol} auto-fluctuation started: ${plan.startPrice} → ${plan.targetPrice} over ${plan.durationSeconds}s.`,
    data: plan,
  });
});

export const clearStockFluctuation = asyncHandler(async (req, res) => {
  const existing = await query('SELECT id, symbol FROM stocks WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Stock listing not found.');
  const s = existing.rows[0];

  await clearStockFluctuationPlan(s.symbol);
  clearStockAnchorPrice(s.symbol);
  await query(
    `UPDATE stocks SET data_source = 'live', updated_at = NOW() WHERE id = $1 AND data_source IN ('simulated', 'manual')`,
    [s.id]
  ).catch(() => {});
  const liveRes = await syncSingleStockFromProvider(s.id).catch(() => ({ synced: false }));

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'stock_fluctuation',
    entityId: s.id,
    description: `Cleared auto fluctuation plan for ${s.symbol} and resumed live market feed.`,
  });

  res.json({
    success: true,
    message: `${s.symbol} auto-fluctuation stopped. Live feed resumed.`,
    ...(liveRes?.synced && liveRes.row ? { data: { ...mapStock(liveRes.row), fluctuationPlan: null } } : {}),
  });
});
