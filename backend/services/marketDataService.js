import { env } from '../config/env.js';
import { query } from '../config/db.js';

const quoteCache = new Map();
const anchorPrices = new Map(); // symbol -> real reference price from provider

const YAHOO_INDEX_MAP = {
  NIFTY50: '^NSEI',
  SENSEX: '^BSESN',
  BANKNIFTY: '^NSEBANK',
  NIFTYIT: '^CNXIT',
  NIFTYPHARMA: '^CNXPHARMA',
  NIFTYMID100: 'NIFTY_MIDCAP_100.NS',
};

const KEYLESS_PROVIDERS = new Set(['yahoo']);
const KEY_REQUIRED_PROVIDERS = new Set(['twelvedata', 'finnhub', 'alphavantage', 'custom']);

let lastSyncTimestamp = 0;
let lastTickTimestamp = 0;
let syncInProgress = false;
let syncTimer = null;
let tickTimer = null;
let tickInProgress = false;
let plansInProgress = false;
let cachedFluctuationSettings = null;
let cachedFluctuationAt = 0;
let cachedStockPlans = null;
let cachedStockPlansAt = 0;
let activeTickIntervalMs = 0;

export function normalizeFluctuationSettings(raw = {}) {
  const defaultSec = Math.max(2, Math.min(300, Math.round((env.marketTickIntervalMs || 5000) / 1000)));
  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : env.marketLiveFluctuation;
  const tickIntervalSec = Math.max(
    2,
    Math.min(300, Math.round(Number(raw.tickIntervalSec ?? defaultSec) || defaultSec))
  );
  const maxStepPercent = Number(
    Math.max(0.01, Math.min(10, Number(raw.maxStepPercent ?? 0.25) || 0.25)).toFixed(2)
  );
  const maxBandPercent = Number(
    Math.max(
      Math.max(0.1, maxStepPercent),
      Math.min(50, Number(raw.maxBandPercent ?? 1.8) || 1.8)
    ).toFixed(2)
  );
  return {
    enabled,
    tickIntervalSec,
    maxStepPercent,
    maxBandPercent,
    updatedAt: raw.updatedAt || null,
    updatedByName: raw.updatedByName || null,
  };
}

export async function getFluctuationSettings({ forceRefresh = false } = {}) {
  if (!forceRefresh && cachedFluctuationSettings && Date.now() - cachedFluctuationAt < 3000) {
    return cachedFluctuationSettings;
  }
  try {
    const res = await query("SELECT platform_settings FROM market_configs WHERE key = 'default' LIMIT 1");
    const raw = res.rows[0]?.platform_settings?.fluctuation || {};
    cachedFluctuationSettings = normalizeFluctuationSettings(raw);
    cachedFluctuationAt = Date.now();
  } catch {
    if (!cachedFluctuationSettings) {
      cachedFluctuationSettings = normalizeFluctuationSettings({});
    }
  }
  return cachedFluctuationSettings;
}

export function applyFluctuationSettings(settings) {
  const normalized = normalizeFluctuationSettings(settings);
  cachedFluctuationSettings = normalized;
  cachedFluctuationAt = Date.now();
  rescheduleTickTimer(normalized);
  return normalized;
}

export async function getStockFluctuationPlans({ forceRefresh = false } = {}) {
  if (!forceRefresh && cachedStockPlans && Date.now() - cachedStockPlansAt < 2000) {
    return cachedStockPlans;
  }
  try {
    const res = await query("SELECT platform_settings FROM market_configs WHERE key = 'default' LIMIT 1");
    const raw = res.rows[0]?.platform_settings?.stockFluctuations;
    cachedStockPlans = raw && typeof raw === 'object' ? { ...raw } : {};
    cachedStockPlansAt = Date.now();
  } catch {
    if (!cachedStockPlans) cachedStockPlans = {};
  }
  return cachedStockPlans;
}

export function setStockAnchorPrice(symbol, price) {
  const sym = String(symbol || '').toUpperCase().trim();
  const num = Number(price);
  if (!sym || !Number.isFinite(num) || num <= 0) return;
  anchorPrices.set(`stock:${sym}`, round2(num));
}

export function clearStockAnchorPrice(symbol) {
  const sym = String(symbol || '').toUpperCase().trim();
  if (!sym) return;
  anchorPrices.delete(`stock:${sym}`);
}

export function setIndexAnchorPrice(symbol, value) {
  const sym = String(symbol || '').toUpperCase().trim();
  const num = Number(value);
  if (!sym || !Number.isFinite(num) || num <= 0) return;
  anchorPrices.set(`index:${sym}`, round2(num));
}

export function clearIndexAnchorPrice(symbol) {
  const sym = String(symbol || '').toUpperCase().trim();
  if (!sym) return;
  anchorPrices.delete(`index:${sym}`);
}

async function ensureMarketConfigRow() {
  const existing = await query("SELECT id FROM market_configs WHERE key = 'default' LIMIT 1");
  if (!existing.rows[0]) {
    await query(
      `INSERT INTO market_configs (key, market_status, active_data_mode, default_currency, platform_settings)
       VALUES ('default', 'open', 'live', 'INR', '{}'::jsonb)
       ON CONFLICT (key) DO NOTHING`
    );
  }
}

async function setSingleStockFluctuationPlanRow(sym, plan) {
  await ensureMarketConfigRow();
  await query(
    `UPDATE market_configs
     SET platform_settings = jsonb_set(
           jsonb_set(
             COALESCE(platform_settings, '{}'::jsonb),
             '{stockFluctuations}',
             COALESCE(platform_settings->'stockFluctuations', '{}'::jsonb),
             true
           ),
           ARRAY['stockFluctuations', $1],
           $2::jsonb,
           true
         ),
         updated_at = NOW()
     WHERE key = 'default'`,
    [sym, JSON.stringify(plan)]
  );
  cachedStockPlans = null;
  cachedStockPlansAt = 0;
}

async function deleteSingleStockFluctuationPlanRow(sym) {
  await query(
    `UPDATE market_configs
     SET platform_settings = COALESCE(platform_settings, '{}'::jsonb) #- ARRAY['stockFluctuations', $1],
         updated_at = NOW()
     WHERE key = 'default'`,
    [sym]
  );
  cachedStockPlans = null;
  cachedStockPlansAt = 0;
}

export async function setStockFluctuationPlan({
  symbol,
  startPrice,
  targetPrice,
  durationSeconds,
  stepSeconds = 5,
  holdTarget = true,
  updatedByName = 'Broker/Admin',
}) {
  const sym = String(symbol || '').toUpperCase().trim();
  const sPrice = round2(Math.max(0.01, Number(startPrice)));
  const tPrice = round2(Math.max(0.01, Number(targetPrice)));
  const dur = Math.max(2, Math.min(86400, Math.round(Number(durationSeconds) || 60)));
  const step = Math.max(1, Math.min(dur, Math.min(300, Math.round(Number(stepSeconds) || 5))));
  const now = Date.now();

  const plan = {
    symbol: sym,
    enabled: true,
    status: 'running',
    direction: tPrice < sPrice ? 'down' : tPrice > sPrice ? 'up' : 'flat',
    startPrice: sPrice,
    targetPrice: tPrice,
    durationSeconds: dur,
    stepSeconds: step,
    holdTarget: Boolean(holdTarget),
    startedAt: new Date(now).toISOString(),
    endsAt: new Date(now + dur * 1000).toISOString(),
    lastStepAt: new Date(now).toISOString(),
    completedAt: null,
    updatedByName,
  };
  await setSingleStockFluctuationPlanRow(sym, plan);
  anchorPrices.set(`stock:${sym}`, tPrice);

  const plans = await getStockFluctuationPlans({ forceRefresh: true });
  const settings = await getFluctuationSettings();
  rescheduleTickTimer(settings, plans);
  return plan;
}

export async function clearStockFluctuationPlan(symbol) {
  const sym = String(symbol || '').toUpperCase().trim();
  const existing = await getStockFluctuationPlans({ forceRefresh: true });
  if (!existing[sym]) return { cleared: false };
  await deleteSingleStockFluctuationPlanRow(sym);

  const plans = await getStockFluctuationPlans({ forceRefresh: true });
  const settings = await getFluctuationSettings();
  rescheduleTickTimer(settings, plans);
  return { cleared: true, symbol: sym };
}

function getEffectiveTickIntervalMs(settings, plans = cachedStockPlans || {}) {
  let minSec = settings?.enabled ? Math.max(2, Number(settings.tickIntervalSec || 5)) : Infinity;
  let hasRunningPlan = false;
  for (const plan of Object.values(plans || {})) {
    if (plan?.enabled && plan?.status === 'running') {
      hasRunningPlan = true;
      minSec = Math.min(minSec, Math.max(1, Number(plan.stepSeconds || 5)));
    }
  }
  if (!hasRunningPlan && !settings?.enabled) return 0;
  return Math.max(1000, Math.round(minSec * 1000));
}

function rescheduleTickTimer(settings, plans = cachedStockPlans || {}) {
  const nextMs = getEffectiveTickIntervalMs(settings, plans);
  if (tickTimer && activeTickIntervalMs === nextMs && nextMs > 0) return;
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
    activeTickIntervalMs = 0;
  }
  if (nextMs <= 0 || process.env.VERCEL) return;
  activeTickIntervalMs = nextMs;
  tickTimer = setInterval(() => {
    runLivePriceTick().catch(() => {});
  }, nextMs);
  tickTimer.unref?.();
}

function toYahooSymbol(symbol, exchange = 'NSE', entityType = 'stock') {
  const sym = String(symbol || '').toUpperCase().trim();
  if (entityType === 'index') {
    return YAHOO_INDEX_MAP[sym] || `^${sym}`;
  }
  if (sym.includes('.') || sym.startsWith('^')) return sym;
  const ex = String(exchange || '').toUpperCase().trim();
  if (ex === 'NSE') return `${sym}.NS`;
  if (ex === 'BSE') return `${sym}.BO`;
  return sym;
}

function toProviderSymbol(symbol, exchange = 'NSE', provider = env.marketDataProvider) {
  const sym = String(symbol || '').toUpperCase().trim();
  const ex = String(exchange || '').toUpperCase().trim();
  if (provider === 'yahoo') return toYahooSymbol(sym, ex, 'stock');
  if (provider === 'twelvedata') {
    if (ex === 'NSE' || ex === 'BSE') return `${sym}:${ex}`;
    return sym;
  }
  if (provider === 'finnhub' || provider === 'alphavantage') {
    if (ex === 'NSE') return `${sym}.NS`;
    if (ex === 'BSE') return `${sym}.BO`;
    return sym;
  }
  return sym;
}

function round2(n) {
  return Number(Number(n || 0).toFixed(2));
}

function isWithinMarketHours(meta) {
  const period = meta?.currentTradingPeriod?.regular;
  if (period?.start && period?.end) {
    const nowSec = Math.floor(Date.now() / 1000);
    return nowSec >= Number(period.start) && nowSec <= Number(period.end);
  }
  // Fallback: IST weekday 09:15–15:30
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const wd = parts.find((p) => p.type === 'weekday')?.value;
  if (wd === 'Sat' || wd === 'Sun') return false;
  const hhmm = `${parts.find((p) => p.type === 'hour')?.value || '00'}:${parts.find((p) => p.type === 'minute')?.value || '00'}`;
  return hhmm >= '09:15' && hhmm <= '15:30';
}

export function getProviderStatus() {
  const provider = env.marketDataProvider || 'none';
  let configured = false;
  let requiresApiKey = true;

  if (KEYLESS_PROVIDERS.has(provider)) {
    configured = true;
    requiresApiKey = false;
  } else if (provider === 'custom') {
    configured = Boolean(env.marketDataApiUrl) && Boolean(env.marketDataApiKey);
  } else if (KEY_REQUIRED_PROVIDERS.has(provider)) {
    configured = Boolean(env.marketDataApiKey);
  }

  const activeFluctuation = cachedFluctuationSettings || normalizeFluctuationSettings({});

  let message = 'No external market data provider connected. Displaying database records with explicit source labels (simulated/manual/historical).';
  if (configured && provider === 'yahoo') {
    message = activeFluctuation.enabled
      ? `Live Yahoo Finance feed connected (keyless NSE/BSE/Index quotes). Fluctuation: every ${activeFluctuation.tickIntervalSec}s (±${activeFluctuation.maxStepPercent}% step, ±${activeFluctuation.maxBandPercent}% range).`
      : 'Live Yahoo Finance feed connected (keyless NSE/BSE/Index quotes).';
  } else if (configured) {
    message = `External market data provider "${provider}" is connected and active.`;
  } else if (provider !== 'none' && requiresApiKey && !env.marketDataApiKey) {
    message = `Provider "${provider}" is selected, but MARKET_DATA_API_KEY is missing in backend/.env.`;
  }

  return {
    provider,
    configured,
    connected: configured,
    requiresApiKey,
    liveFluctuation: activeFluctuation.enabled,
    syncIntervalMs: env.marketDataSyncIntervalMs,
    tickIntervalMs: activeFluctuation.tickIntervalSec * 1000,
    fluctuationSettings: activeFluctuation,
    mode: configured ? 'live' : 'database',
    message,
    lastSyncedAt: lastSyncTimestamp ? new Date(lastSyncTimestamp).toISOString() : null,
    lastCheckedAt: new Date().toISOString(),
  };
}

async function fetchJsonWithTimeout(urlStr, headers = {}, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(urlStr, { signal: controller.signal, headers });
    if (!response.ok) return { ok: false, reason: `HTTP_${response.status}`, payload: null };
    const payload = await response.json();
    return { ok: true, payload };
  } catch (err) {
    return { ok: false, reason: err.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR', payload: null };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooChart(yahooSymbol, { range = '5d', interval = '1d' } = {}) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=${encodeURIComponent(interval)}&range=${encodeURIComponent(range)}`;
  const res = await fetchJsonWithTimeout(url, {
    'User-Agent': 'Mozilla/5.0 (compatible; ARTHX-MarketPlatform/1.0)',
    Accept: 'application/json',
  });
  if (!res.ok) return { ok: false, reason: res.reason, data: null };

  const result = res.payload?.chart?.result?.[0];
  const meta = result?.meta;
  const price = Number(meta?.regularMarketPrice);
  if (!meta || !Number.isFinite(price) || price <= 0) {
    return { ok: false, reason: 'INVALID_YAHOO_PAYLOAD', data: null };
  }

  const timestamps = Array.isArray(result.timestamp) ? result.timestamp : [];
  const quoteArr = result.indicators?.quote?.[0] || {};
  const bars = [];
  for (let i = 0; i < timestamps.length; i++) {
    const ts = Number(timestamps[i]);
    const c = Number(quoteArr.close?.[i]);
    const o = Number(quoteArr.open?.[i] ?? c);
    const h = Number(quoteArr.high?.[i] ?? Math.max(o, c));
    const l = Number(quoteArr.low?.[i] ?? Math.min(o, c));
    const v = Number(quoteArr.volume?.[i] ?? 0);
    if (!Number.isFinite(ts) || !Number.isFinite(c) || c <= 0) continue;
    const d = new Date(ts * 1000);
    const dayStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    bars.push({
      date: dayStart,
      open: round2(o > 0 ? o : c),
      high: round2(Math.max(h > 0 ? h : c, o > 0 ? o : c, c)),
      low: round2(Math.min(l > 0 ? l : c, o > 0 ? o : c, c)),
      close: round2(c),
      volume: Number.isFinite(v) && v >= 0 ? Math.round(v) : 0,
    });
  }

  const lastBar = bars[bars.length - 1];
  const prevBar = bars.length >= 2 ? bars[bars.length - 2] : null;
  const previousClose = Number(
    prevBar?.close ?? meta.previousClose ?? meta.chartPreviousClose ?? price
  );
  const open = Number(lastBar?.open ?? meta.regularMarketOpen ?? previousClose);
  const dayHigh = Number(meta.regularMarketDayHigh ?? lastBar?.high ?? Math.max(price, open));
  const dayLow = Number(meta.regularMarketDayLow ?? lastBar?.low ?? Math.min(price, open));
  const week52High = Number(meta.fiftyTwoWeekHigh ?? Math.max(dayHigh, price));
  const week52Low = Number(meta.fiftyTwoWeekLow ?? Math.min(dayLow, price));
  const volume = Number(meta.regularMarketVolume ?? lastBar?.volume ?? 0);
  const change = round2(price - previousClose);
  const changePercent = previousClose > 0 ? round2((change / previousClose) * 100) : 0;
  const openNow = isWithinMarketHours(meta);

  return {
    ok: true,
    data: {
      price: round2(price),
      previousClose: round2(previousClose),
      open: round2(open > 0 ? open : price),
      dayHigh: round2(Math.max(dayHigh > 0 ? dayHigh : price, price)),
      dayLow: round2(Math.min(dayLow > 0 ? dayLow : price, price)),
      week52High: round2(Math.max(week52High > 0 ? week52High : price, price)),
      week52Low: round2(Math.min(week52Low > 0 ? week52Low : price, price)),
      change,
      changePercent,
      volume: Number.isFinite(volume) && volume >= 0 ? Math.round(volume) : 0,
      dataSource: openNow ? 'live' : 'delayed',
      bars,
      sparkline: bars.slice(-12).map((b) => b.close),
      updatedAt: meta.regularMarketTime
        ? new Date(Number(meta.regularMarketTime) * 1000).toISOString()
        : new Date().toISOString(),
    },
  };
}

export async function fetchExternalQuote(symbol, options = {}) {
  const status = getProviderStatus();
  if (!status.configured) {
    return { ok: false, reason: 'PROVIDER_NOT_CONFIGURED', data: null };
  }

  const normalized = String(symbol || '').toUpperCase();
  const exchange = options.exchange || 'NSE';
  const entityType = options.entityType || 'stock';
  const includeHistory = Boolean(options.includeHistory);
  const cacheKey = `${status.provider}:${entityType}:${normalized}:${includeHistory ? 'H' : 'Q'}`;
  const cached = quoteCache.get(cacheKey);
  if (cached && !options.skipCache && Date.now() - cached.cachedAt < env.marketDataCacheTtlMs) {
    return { ok: true, cached: true, data: cached.data };
  }

  let res = { ok: false, reason: 'UNSUPPORTED_PROVIDER', data: null };

  if (status.provider === 'yahoo') {
    const yahooSym = toYahooSymbol(normalized, exchange, entityType);
    res = await fetchYahooChart(yahooSym, {
      range: includeHistory ? '3mo' : '5d',
      interval: '1d',
    });
    if (res.ok) res.data.symbol = normalized;
  } else if (status.provider === 'twelvedata') {
    const url = new URL('https://api.twelvedata.com/quote');
    url.searchParams.set('symbol', toProviderSymbol(normalized, exchange, 'twelvedata'));
    url.searchParams.set('apikey', env.marketDataApiKey);
    const r = await fetchJsonWithTimeout(url.toString());
    if (r.ok) {
      const q = normalizeExternalQuote(r.payload, normalized);
      res = q ? { ok: true, data: q } : { ok: false, reason: 'INVALID_PROVIDER_PAYLOAD', data: null };
    } else {
      res = { ok: false, reason: r.reason, data: null };
    }
  } else if (status.provider === 'finnhub') {
    const url = new URL('https://finnhub.io/api/v1/quote');
    url.searchParams.set('symbol', toProviderSymbol(normalized, exchange, 'finnhub'));
    url.searchParams.set('token', env.marketDataApiKey);
    const r = await fetchJsonWithTimeout(url.toString());
    if (r.ok) {
      const q = normalizeExternalQuote(r.payload, normalized);
      res = q ? { ok: true, data: q } : { ok: false, reason: 'INVALID_PROVIDER_PAYLOAD', data: null };
    } else {
      res = { ok: false, reason: r.reason, data: null };
    }
  } else if (status.provider === 'alphavantage') {
    const url = new URL('https://www.alphavantage.co/query');
    url.searchParams.set('function', 'GLOBAL_QUOTE');
    url.searchParams.set('symbol', toProviderSymbol(normalized, exchange, 'alphavantage'));
    url.searchParams.set('apikey', env.marketDataApiKey);
    const r = await fetchJsonWithTimeout(url.toString());
    if (r.ok) {
      const gq = r.payload?.['Global Quote'];
      const q = gq
        ? normalizeExternalQuote(
            {
              price: gq['05. price'],
              previous_close: gq['08. previous close'],
              open: gq['02. open'],
              high: gq['03. high'],
              low: gq['04. low'],
              change: gq['09. change'],
              percent_change: String(gq['10. change percent'] || '').replace('%', ''),
              volume: gq['06. volume'],
            },
            normalized
          )
        : null;
      res = q ? { ok: true, data: q } : { ok: false, reason: 'INVALID_PROVIDER_PAYLOAD', data: null };
    } else {
      res = { ok: false, reason: r.reason, data: null };
    }
  } else if (status.provider === 'custom') {
    try {
      const url = new URL(env.marketDataApiUrl);
      url.searchParams.set('symbol', normalized);
      url.searchParams.set('apikey', env.marketDataApiKey);
      const r = await fetchJsonWithTimeout(url.toString());
      if (r.ok) {
        const q = normalizeExternalQuote(r.payload, normalized);
        res = q ? { ok: true, data: q } : { ok: false, reason: 'INVALID_PROVIDER_PAYLOAD', data: null };
      } else {
        res = { ok: false, reason: r.reason, data: null };
      }
    } catch {
      res = { ok: false, reason: 'INVALID_PROVIDER_URL', data: null };
    }
  }

  if (res.ok && res.data) {
    quoteCache.set(cacheKey, { data: res.data, cachedAt: Date.now() });
    return { ok: true, cached: false, data: res.data };
  }
  return res;
}

function normalizeExternalQuote(payload, symbol) {
  if (!payload || typeof payload !== 'object') return null;
  const price = Number(payload.price ?? payload.close ?? payload.c);
  if (!Number.isFinite(price) || price <= 0) return null;

  const previousClose = Number(payload.previous_close ?? payload.previousClose ?? payload.pc ?? price);
  const open = Number(payload.open ?? payload.o ?? previousClose);
  const dayHigh = Number(payload.high ?? payload.h ?? Math.max(price, open));
  const dayLow = Number(payload.low ?? payload.l ?? Math.min(price, open));
  const change = Number(payload.change ?? payload.d ?? (price - previousClose));
  const changePercent = Number(
    payload.percent_change ?? payload.changePercent ?? payload.dp ?? (previousClose ? (change / previousClose) * 100 : 0)
  );
  const volume = Number(payload.volume ?? 0);

  return {
    symbol,
    price: round2(price),
    previousClose: round2(previousClose),
    open: round2(open > 0 ? open : price),
    dayHigh: round2(Math.max(dayHigh > 0 ? dayHigh : price, price)),
    dayLow: round2(Math.min(dayLow > 0 ? dayLow : price, price)),
    week52High: round2(Number(payload.fifty_two_week?.high ?? Math.max(dayHigh, price))),
    week52Low: round2(Number(payload.fifty_two_week?.low ?? Math.min(dayLow, price))),
    change: round2(change),
    changePercent: round2(changePercent),
    volume: Number.isFinite(volume) && volume >= 0 ? Math.round(volume) : 0,
    dataSource: payload.is_market_open === false ? 'delayed' : 'live',
    updatedAt: new Date().toISOString(),
  };
}

async function upsertHistoryBars({ stockId = null, indexId = null, symbol, entityType, bars, dataSource }) {
  if (!Array.isArray(bars) || !bars.length) return;
  const minDate = bars.reduce((min, b) => (b.date < min ? b.date : min), bars[0].date);
  await query(
    `DELETE FROM market_history WHERE entity_type=$1 AND symbol=$2 AND date >= $3`,
    [entityType, symbol, minDate]
  );
  const values = [];
  const placeholders = bars.map((b, i) => {
    const o = i * 11;
    values.push(stockId, indexId, symbol, entityType, b.open, b.high, b.low, b.close, b.volume, dataSource, b.date);
    return `($${o + 1},$${o + 2},$${o + 3},$${o + 4},$${o + 5},$${o + 6},$${o + 7},$${o + 8},$${o + 9},$${o + 10},$${o + 11})`;
  });
  await query(
    `INSERT INTO market_history (stock_id, index_id, symbol, entity_type, open, high, low, close, volume, data_source, date)
     VALUES ${placeholders.join(',')}
     ON CONFLICT (entity_type, symbol, date)
     DO UPDATE SET open=EXCLUDED.open, high=EXCLUDED.high, low=EXCLUDED.low, close=EXCLUDED.close,
     volume=EXCLUDED.volume, data_source=EXCLUDED.data_source, updated_at=NOW()`,
    values
  );
}

export async function syncMarketFromProvider({ includeHistory = false, skipCache = false } = {}) {
  const status = getProviderStatus();
  if (!status.configured) {
    const [stockRes, idxRes] = await Promise.all([
      query('SELECT COUNT(*)::int AS cnt FROM stocks'),
      query('SELECT COUNT(*)::int AS cnt FROM market_indices'),
    ]);
    return {
      synced: false,
      providerStatus: status,
      updatedStocks: 0,
      failedStocks: 0,
      updatedIndices: 0,
      failedIndices: 0,
      totalDatabaseStocks: stockRes.rows[0].cnt,
      totalDatabaseIndices: idxRes.rows[0].cnt,
      timestamp: new Date().toISOString(),
    };
  }

  if (syncInProgress) {
    return { synced: false, skipped: true, reason: 'SYNC_IN_PROGRESS', providerStatus: status, timestamp: new Date().toISOString() };
  }

  syncInProgress = true;
  try {
    const [stocksRes, indicesRes, activePlans] = await Promise.all([
      query("SELECT id, symbol, exchange, sparkline, week52_high, week52_low, volume, data_source FROM stocks WHERE listing_status = 'active' LIMIT 50"),
      query("SELECT id, symbol, exchange, sparkline, data_source FROM market_indices WHERE status = 'active' LIMIT 20"),
      getStockFluctuationPlans({ forceRefresh: true }),
    ]);

    let updatedStocks = 0;
    let failedStocks = 0;
    let updatedIndices = 0;
    let failedIndices = 0;

    await Promise.all(
      stocksRes.rows.map(async (stock) => {
        // Respect admin/broker manual overrides — never overwrite manual prices from external feeds
        if (stock.data_source === 'manual') {
          return;
        }
        const plan = activePlans?.[stock.symbol];
        if (plan?.enabled && (plan.status === 'running' || (plan.status === 'completed' && plan.holdTarget))) {
          return;
        }
        const res = await fetchExternalQuote(stock.symbol, {
          exchange: stock.exchange,
          entityType: 'stock',
          includeHistory,
          skipCache,
        });
        if (!res.ok || !res.data) {
          failedStocks += 1;
          return;
        }
        const q = res.data;
        const existingSpark = Array.isArray(stock.sparkline) ? stock.sparkline : [];
        const nextSpark = q.sparkline?.length ? q.sparkline : [...existingSpark.slice(-11), q.price];
        const w52High = Math.max(Number(stock.week52_high || 0), q.week52High || q.price);
        const w52Low =
          q.week52Low > 0
            ? (includeHistory ? q.week52Low : Math.min(Number(stock.week52_low || q.week52Low), q.week52Low))
            : Number(stock.week52_low || q.price);

        // Guard in SQL too so a concurrent manual edit made while Yahoo was in-flight is never overwritten
        const updRes = await query(
          `UPDATE stocks SET current_price=$1, previous_close=$2, open_price=$3, day_high=$4, day_low=$5,
           week52_high=$6, week52_low=$7, change=$8, change_percent=$9,
           volume=CASE WHEN $10 > 0 THEN $10 ELSE volume END, sparkline=$11::jsonb,
           data_source=$12, last_price_updated_at=NOW(), updated_at=NOW()
           WHERE id=$13 AND data_source <> 'manual'
           RETURNING id`,
          [
            q.price, q.previousClose, q.open, q.dayHigh, q.dayLow,
            round2(w52High), round2(w52Low), q.change, q.changePercent,
            q.volume, JSON.stringify(nextSpark), q.dataSource, stock.id,
          ]
        );
        if (!updRes.rows[0]) {
          return;
        }
        anchorPrices.set(`stock:${stock.symbol}`, q.price);

        if (includeHistory && q.bars?.length) {
          await upsertHistoryBars({
            stockId: stock.id,
            symbol: stock.symbol,
            entityType: 'stock',
            bars: q.bars,
            dataSource: q.dataSource,
          });
        } else {
          const now = new Date();
          const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
          await query(
            `INSERT INTO market_history (stock_id, symbol, entity_type, open, high, low, close, volume, data_source, date)
             VALUES ($1,$2,'stock',$3,$4,$5,$6,$7,$8,$9)
             ON CONFLICT (entity_type, symbol, date)
             DO UPDATE SET open=$3, high=GREATEST(market_history.high,$4), low=LEAST(market_history.low,$5),
             close=$6, volume=CASE WHEN $7 > 0 THEN $7 ELSE market_history.volume END,
             data_source=$8, updated_at=NOW()`,
            [stock.id, stock.symbol, q.open, q.dayHigh, q.dayLow, q.price, q.volume, q.dataSource, dayStart]
          );
        }

        updatedStocks += 1;
      })
    );

    await Promise.all(
      indicesRes.rows.map(async (idx) => {
        if (idx.data_source === 'manual') {
          return;
        }
        const res = await fetchExternalQuote(idx.symbol, {
          exchange: idx.exchange,
          entityType: 'index',
          includeHistory,
          skipCache,
        });
        if (!res.ok || !res.data) {
          failedIndices += 1;
          return;
        }
        const q = res.data;
        const existingSpark = Array.isArray(idx.sparkline) ? idx.sparkline : [];
        const nextSpark = q.sparkline?.length ? q.sparkline : [...existingSpark.slice(-11), q.price];

        const updRes = await query(
          `UPDATE market_indices SET value=$1, previous_close=$2, open=$3, day_high=$4, day_low=$5,
           change=$6, change_percent=$7, sparkline=$8::jsonb, data_source=$9,
           last_updated_at=NOW(), updated_at=NOW()
           WHERE id=$10 AND data_source <> 'manual'
           RETURNING id`,
          [
            q.price, q.previousClose, q.open, q.dayHigh, q.dayLow,
            q.change, q.changePercent, JSON.stringify(nextSpark), q.dataSource, idx.id,
          ]
        );
        if (!updRes.rows[0]) {
          return;
        }
        anchorPrices.set(`index:${idx.symbol}`, q.price);

        if (includeHistory && q.bars?.length) {
          await upsertHistoryBars({
            indexId: idx.id,
            symbol: idx.symbol,
            entityType: 'index',
            bars: q.bars,
            dataSource: q.dataSource,
          });
        } else {
          const now = new Date();
          const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
          await query(
            `INSERT INTO market_history (index_id, symbol, entity_type, open, high, low, close, volume, data_source, date)
             VALUES ($1,$2,'index',$3,$4,$5,$6,$7,$8,$9)
             ON CONFLICT (entity_type, symbol, date)
             DO UPDATE SET open=$3, high=GREATEST(market_history.high,$4), low=LEAST(market_history.low,$5),
             close=$6, data_source=$8, updated_at=NOW()`,
            [idx.id, idx.symbol, q.open, q.dayHigh, q.dayLow, q.price, q.volume || 0, q.dataSource, dayStart]
          );
        }

        updatedIndices += 1;
      })
    );

    if (updatedStocks > 0 || updatedIndices > 0) {
      lastSyncTimestamp = Date.now();
      await query(
        `UPDATE market_configs SET last_synced_at = NOW(), active_data_mode = $1,
         status_message = $2, updated_at = NOW() WHERE key = 'default'`,
        [
          status.mode === 'live' ? 'live' : 'simulated',
          status.provider === 'yahoo'
            ? 'Live market feed connected via Yahoo Finance (NSE/BSE). Quotes update automatically.'
            : `Live market feed connected via ${status.provider}. Quotes update automatically.`,
        ]
      ).catch(() => {});
    }

    return {
      synced: updatedStocks > 0 || updatedIndices > 0,
      providerStatus: getProviderStatus(),
      updatedStocks,
      failedStocks,
      updatedIndices,
      failedIndices,
      timestamp: new Date().toISOString(),
    };
  } finally {
    syncInProgress = false;
  }
}

/**
 * Applies a realistic, bounded, mean-reverting tick to active stocks and indices
 * so prices fluctuate smoothly across all panels (Public, User, Broker, Admin, Trading)
 * while staying anchored near real exchange prices.
 */
export async function syncSingleStockFromProvider(stockId) {
  const status = getProviderStatus();
  if (!status.configured || !stockId) return { synced: false };

  const sRes = await query(
    "SELECT id, symbol, exchange, sparkline, week52_high, week52_low, volume, data_source FROM stocks WHERE id = $1 LIMIT 1",
    [stockId]
  );
  const stock = sRes.rows[0];
  if (!stock || stock.data_source === 'manual') return { synced: false };

  const res = await fetchExternalQuote(stock.symbol, {
    exchange: stock.exchange,
    entityType: 'stock',
    includeHistory: false,
    skipCache: true,
  });
  if (!res.ok || !res.data) return { synced: false, reason: res.reason };

  const q = res.data;
  const existingSpark = Array.isArray(stock.sparkline) ? stock.sparkline : [];
  const nextSpark = q.sparkline?.length ? q.sparkline : [...existingSpark.slice(-11), q.price];
  const w52High = Math.max(Number(stock.week52_high || 0), q.week52High || q.price);
  const w52Low =
    q.week52Low > 0
      ? Math.min(Number(stock.week52_low || q.week52Low), q.week52Low)
      : Number(stock.week52_low || q.price);

  const updRes = await query(
    `UPDATE stocks SET current_price=$1, previous_close=$2, open_price=$3, day_high=$4, day_low=$5,
     week52_high=$6, week52_low=$7, change=$8, change_percent=$9,
     volume=CASE WHEN $10 > 0 THEN $10 ELSE volume END, sparkline=$11::jsonb,
     data_source=$12, last_price_updated_at=NOW(), updated_at=NOW()
     WHERE id=$13 AND data_source <> 'manual'
     RETURNING *`,
    [
      q.price, q.previousClose, q.open, q.dayHigh, q.dayLow,
      round2(w52High), round2(w52Low), q.change, q.changePercent,
      q.volume, JSON.stringify(nextSpark), q.dataSource, stock.id,
    ]
  );
  if (!updRes.rows[0]) return { synced: false };

  anchorPrices.set(`stock:${stock.symbol}`, q.price);
  const now = new Date();
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  await query(
    `INSERT INTO market_history (stock_id, symbol, entity_type, open, high, low, close, volume, data_source, date)
     VALUES ($1,$2,'stock',$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (entity_type, symbol, date)
     DO UPDATE SET open=$3, high=GREATEST(market_history.high,$4), low=LEAST(market_history.low,$5),
     close=$6, volume=CASE WHEN $7 > 0 THEN $7 ELSE market_history.volume END,
     data_source=$8, updated_at=NOW()`,
    [stock.id, stock.symbol, q.open, q.dayHigh, q.dayLow, q.price, q.volume, q.dataSource, dayStart]
  );
  return { synced: true, row: updRes.rows[0], quote: q };
}

export async function processStockFluctuationPlans() {
  if (plansInProgress) return { processed: 0 };
  plansInProgress = true;
  try {
    const plans = await getStockFluctuationPlans({ forceRefresh: true });
    const runningEntries = Object.values(plans).filter((p) => p?.enabled && p?.status === 'running');
    if (!runningEntries.length) return { processed: 0 };

    const now = Date.now();
    const dayStart = new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate()));
    let processed = 0;

    const symbols = runningEntries.map((p) => p.symbol);
    const stocksRes = await query(
      `SELECT id, symbol, current_price, previous_close, open_price, day_high, day_low,
              week52_high, week52_low, volume, sparkline
       FROM stocks WHERE symbol = ANY($1::text[])`,
      [symbols]
    );
    const bySymbol = new Map(stocksRes.rows.map((r) => [r.symbol, r]));

    for (const plan of runningEntries) {
      const s = bySymbol.get(plan.symbol);
      if (!s) continue;

      const startedMs = new Date(plan.startedAt).getTime();
      const endsMs = new Date(plan.endsAt).getTime();
      const lastStepMs = new Date(plan.lastStepAt || plan.startedAt).getTime();
      const stepMs = Math.max(1000, Number(plan.stepSeconds || 5) * 1000);
      const isFinished = now >= endsMs;

      if (!isFinished && now - lastStepMs < stepMs - 150) {
        continue;
      }

      const totalMs = Math.max(1000, endsMs - startedMs);
      const progress = isFinished ? 1 : Math.min(1, Math.max(0, (now - startedMs) / totalMs));
      const startPrice = Number(plan.startPrice);
      const targetPrice = Number(plan.targetPrice);
      const delta = targetPrice - startPrice;
      const baseNext = startPrice + delta * progress;

      let nextPrice;
      if (isFinished || Math.abs(delta) < 0.005) {
        nextPrice = round2(targetPrice);
      } else {
        // Natural minor up-and-down oscillation while moving toward target price
        const prevCurr = Number(s.current_price || baseNext);
        const wave = Math.sin(progress * Math.PI * 6) * Math.max(0.05, Math.abs(delta) * 0.06);
        const randomBounce = (Math.random() * 2 - 1) * Math.max(startPrice * 0.0022, Math.abs(delta) * 0.08);
        const candidate = baseNext + wave + randomBounce;
        // Avoid flat/identical repeat tick when price is moving
        const adjusted = Math.abs(candidate - prevCurr) < 0.05
          ? candidate + (Math.random() > 0.5 ? 0.12 : -0.12)
          : candidate;
        const padding = Math.max(startPrice * 0.003, Math.abs(delta) * 0.05);
        const minBound = Math.max(0.01, Math.min(startPrice, targetPrice) - padding);
        const maxBound = Math.max(startPrice, targetPrice) + padding;
        nextPrice = round2(Math.min(maxBound, Math.max(minBound, adjusted)));
      }

      const updatedPlan = { ...plan, lastStepAt: new Date(now).toISOString() };
      if (isFinished) {
        updatedPlan.status = 'completed';
        updatedPlan.completedAt = new Date(now).toISOString();
        // Atomically claim completion so concurrent requests/serverless instances never emit duplicate rows
        const claimRes = updatedPlan.holdTarget
          ? await query(
              `UPDATE market_configs
               SET platform_settings = jsonb_set(
                     COALESCE(platform_settings, '{}'::jsonb),
                     ARRAY['stockFluctuations', $1],
                     $2::jsonb,
                     true
                   ),
                   updated_at = NOW()
               WHERE key = 'default'
                 AND platform_settings->'stockFluctuations'->$1->>'status' = 'running'
                 AND platform_settings->'stockFluctuations'->$1->>'startedAt' = $3
               RETURNING id`,
              [s.symbol, JSON.stringify(updatedPlan), plan.startedAt]
            )
          : await query(
              `UPDATE market_configs
               SET platform_settings = COALESCE(platform_settings, '{}'::jsonb) #- ARRAY['stockFluctuations', $1],
                   updated_at = NOW()
               WHERE key = 'default'
                 AND platform_settings->'stockFluctuations'->$1->>'status' = 'running'
                 AND platform_settings->'stockFluctuations'->$1->>'startedAt' = $2
               RETURNING id`,
              [s.symbol, plan.startedAt]
            );
        if (!claimRes.rows[0]) {
          continue;
        }
        cachedStockPlans = null;
        cachedStockPlansAt = 0;
      } else {
        await query(
          `UPDATE market_configs
           SET platform_settings = jsonb_set(
                 COALESCE(platform_settings, '{}'::jsonb),
                 ARRAY['stockFluctuations', $1],
                 $2::jsonb,
                 true
               ),
               updated_at = NOW()
           WHERE key = 'default'
             AND platform_settings->'stockFluctuations'->$1->>'status' = 'running'
             AND platform_settings->'stockFluctuations'->$1->>'startedAt' = $3`,
          [s.symbol, JSON.stringify(updatedPlan), plan.startedAt]
        );
        cachedStockPlans = null;
        cachedStockPlansAt = 0;
      }

      const prevClose = Number(s.previous_close || startPrice || nextPrice);
      const change = round2(nextPrice - prevClose);
      const changePercent = prevClose > 0 ? round2((change / prevClose) * 100) : 0;
      const openPrice = Number(s.open_price || prevClose || nextPrice);
      const dayHigh = round2(Math.max(Number(s.day_high || nextPrice), nextPrice));
      const dayLow = round2(
        Number(s.day_low || 0) > 0 ? Math.min(Number(s.day_low), nextPrice) : nextPrice
      );
      const w52High = round2(Math.max(Number(s.week52_high || nextPrice), nextPrice));
      const w52Low = round2(
        Number(s.week52_low || 0) > 0 ? Math.min(Number(s.week52_low), nextPrice) : nextPrice
      );
      const nextVol = Math.round(Number(s.volume || 0) + Math.random() * 5500);
      const spark = Array.isArray(s.sparkline) ? [...s.sparkline.slice(-11), nextPrice] : [nextPrice];
      const nextSource = isFinished ? 'manual' : 'simulated';

      await query(
        `UPDATE stocks SET current_price=$1, change=$2, change_percent=$3, day_high=$4, day_low=$5,
         week52_high=$6, week52_low=$7, volume=$8, sparkline=$9::jsonb, data_source=$10,
         last_price_updated_at=NOW(), updated_at=NOW()
         WHERE id=$11`,
        [nextPrice, change, changePercent, dayHigh, dayLow, w52High, w52Low, nextVol, JSON.stringify(spark), nextSource, s.id]
      );

      // Update the single daily candle for today instead of creating separate intraday candles
      await query(
        `INSERT INTO market_history (stock_id, symbol, entity_type, open, high, low, close, volume, data_source, date)
         VALUES ($1,$2,'stock',$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (entity_type, symbol, date)
         DO UPDATE SET high=GREATEST(market_history.high,$4), low=LEAST(market_history.low,$5),
         close=$6, volume=$7, data_source=$8, updated_at=NOW()`,
        [s.id, s.symbol, openPrice, dayHigh, dayLow, nextPrice, nextVol, nextSource, dayStart]
      );

      anchorPrices.set(`stock:${s.symbol}`, nextPrice);
      if (isFinished) {
        await query(
          `INSERT INTO stock_prices (stock_id, symbol, price, previous_close, change, change_percent, volume, open, high, low, data_source, notes, recorded_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'manual',$11,NOW())`,
          [
            s.id, s.symbol, nextPrice, prevClose, change, changePercent, nextVol,
            openPrice, dayHigh, dayLow,
            `Auto fluctuation reached target ${nextPrice} (from ${startPrice} over ${plan.durationSeconds}s)`,
          ]
        );
      }

      processed += 1;
    }

    return { processed };
  } finally {
    plansInProgress = false;
  }
}

export async function runLivePriceTick() {
  if (tickInProgress) return { ticked: false };
  tickInProgress = true;
  try {
    const [settings, planRes, plans] = await Promise.all([
      getFluctuationSettings(),
      processStockFluctuationPlans().catch(() => ({ processed: 0 })),
      getStockFluctuationPlans(),
    ]);
    rescheduleTickTimer(settings, plans);

    if (!settings.enabled) {
      if (planRes.processed > 0) lastTickTimestamp = Date.now();
      return { ticked: planRes.processed > 0, updated: planRes.processed, reason: 'GLOBAL_FLUCTUATION_DISABLED' };
    }

    const cfgRes = await query("SELECT market_status FROM market_configs WHERE key = 'default' LIMIT 1");
    const marketStatus = cfgRes.rows[0]?.market_status || 'open';
    if (marketStatus !== 'open') {
      return { ticked: planRes.processed > 0, updated: planRes.processed, reason: 'MARKET_CLOSED' };
    }

    const stockMaxStep = settings.maxStepPercent / 100;
    const stockMaxBandRatio = settings.maxBandPercent / 100;
    const indexMaxStep = Math.max(0.0001, stockMaxStep * 0.5);
    const indexMaxBandRatio = Math.max(0.001, stockMaxBandRatio * 0.55);

    const [stocksRes, indicesRes] = await Promise.all([
      query(
        `SELECT id, symbol, current_price, previous_close, open_price, day_high, day_low,
                volume, sparkline, data_source
         FROM stocks WHERE listing_status = 'active'`
      ),
      query(
        `SELECT id, symbol, value, previous_close, open, day_high, day_low, sparkline, data_source
         FROM market_indices WHERE status = 'active'`
      ),
    ]);

    const now = new Date();
    const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    let updated = planRes.processed || 0;
    await Promise.all([
      ...stocksRes.rows.map(async (s) => {
        const plan = plans?.[s.symbol];
        if (plan?.enabled && (plan.status === 'running' || (plan.status === 'completed' && plan.holdTarget))) {
          return;
        }
        if (s.data_source === 'manual') return;
        const current = Number(s.current_price || 0);
        if (!Number.isFinite(current) || current <= 0) return;

        const prevClose = Number(s.previous_close || current);
        const key = `stock:${s.symbol}`;
        if (!anchorPrices.has(key)) anchorPrices.set(key, current);
        const anchor = anchorPrices.get(key) || prevClose;

        // Admin-controlled mean-reverting random walk
        const drift = (anchor - current) / Math.max(anchor, 1);
        const stepPct = (Math.random() * 2 - 1) * stockMaxStep + drift * 0.25;
        const maxBand = anchor * stockMaxBandRatio;
        const rawNext = current * (1 + stepPct);
        const nextPrice = round2(Math.max(0.5, Math.min(anchor + maxBand, Math.max(anchor - maxBand, rawNext))));
        const change = round2(nextPrice - prevClose);
        const changePercent = prevClose > 0 ? round2((change / prevClose) * 100) : 0;
        const openPrice = Number(s.open_price || prevClose || nextPrice);
        const dayHigh = round2(Math.max(Number(s.day_high || nextPrice), nextPrice));
        const dayLow = round2(
          Number(s.day_low || 0) > 0 ? Math.min(Number(s.day_low), nextPrice) : nextPrice
        );
        const nextVol = Math.round(Number(s.volume || 0) + Math.random() * 4500);
        const spark = Array.isArray(s.sparkline) ? [...s.sparkline.slice(-11), nextPrice] : [nextPrice];

        const tickUpd = await query(
          `UPDATE stocks SET current_price=$1, change=$2, change_percent=$3, day_high=$4, day_low=$5,
           volume=$6, sparkline=$7::jsonb, last_price_updated_at=NOW(), updated_at=NOW()
           WHERE id=$8 AND data_source <> 'manual'
           RETURNING id`,
          [nextPrice, change, changePercent, dayHigh, dayLow, nextVol, JSON.stringify(spark), s.id]
        );
        if (!tickUpd.rows[0]) return;

        await query(
          `INSERT INTO market_history (stock_id, symbol, entity_type, open, high, low, close, volume, data_source, date)
           VALUES ($1,$2,'stock',$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (entity_type, symbol, date)
           DO UPDATE SET high=GREATEST(market_history.high,$4), low=LEAST(market_history.low,$5),
           close=$6, volume=$7, updated_at=NOW()`,
          [s.id, s.symbol, openPrice, dayHigh, dayLow, nextPrice, nextVol, s.data_source, dayStart]
        );
        updated += 1;
      }),
      ...indicesRes.rows.map(async (idx) => {
        if (idx.data_source === 'manual') return;
        const current = Number(idx.value || 0);
        if (!Number.isFinite(current) || current <= 0) return;

        const prevClose = Number(idx.previous_close || current);
        const key = `index:${idx.symbol}`;
        if (!anchorPrices.has(key)) anchorPrices.set(key, current);
        const anchor = anchorPrices.get(key) || prevClose;

        const drift = (anchor - current) / Math.max(anchor, 1);
        const stepPct = (Math.random() * 2 - 1) * indexMaxStep + drift * 0.25;
        const maxBand = anchor * indexMaxBandRatio;
        const rawNext = current * (1 + stepPct);
        const nextVal = round2(Math.max(1, Math.min(anchor + maxBand, Math.max(anchor - maxBand, rawNext))));
        const change = round2(nextVal - prevClose);
        const changePercent = prevClose > 0 ? round2((change / prevClose) * 100) : 0;
        const openVal = Number(idx.open || prevClose || nextVal);
        const dayHigh = round2(Math.max(Number(idx.day_high || nextVal), nextVal));
        const dayLow = round2(
          Number(idx.day_low || 0) > 0 ? Math.min(Number(idx.day_low), nextVal) : nextVal
        );
        const spark = Array.isArray(idx.sparkline) ? [...idx.sparkline.slice(-11), nextVal] : [nextVal];

        const tickIdxUpd = await query(
          `UPDATE market_indices SET value=$1, change=$2, change_percent=$3, day_high=$4, day_low=$5,
           sparkline=$6::jsonb, last_updated_at=NOW(), updated_at=NOW()
           WHERE id=$7 AND data_source <> 'manual'
           RETURNING id`,
          [nextVal, change, changePercent, dayHigh, dayLow, JSON.stringify(spark), idx.id]
        );
        if (!tickIdxUpd.rows[0]) return;

        await query(
          `INSERT INTO market_history (index_id, symbol, entity_type, open, high, low, close, volume, data_source, date)
           VALUES ($1,$2,'index',$3,$4,$5,$6,0,$7,$8)
           ON CONFLICT (entity_type, symbol, date)
           DO UPDATE SET high=GREATEST(market_history.high,$4), low=LEAST(market_history.low,$5),
           close=$6, updated_at=NOW()`,
          [idx.id, idx.symbol, openVal, dayHigh, dayLow, nextVal, idx.data_source, dayStart]
        );
        updated += 1;
      }),
    ]);

    if (updated > 0) lastTickTimestamp = Date.now();
    return { ticked: updated > 0, updated, settings, timestamp: now.toISOString() };
  } catch (err) {
    console.warn('Live price tick skipped:', err.message);
    return { ticked: false, error: err.message };
  } finally {
    tickInProgress = false;
  }
}

export async function startMarketLiveFeed() {
  stopMarketLiveFeed();
  const status = getProviderStatus();

  if (status.configured) {
    // Initial sync in background (non-blocking)
    syncMarketFromProvider({ includeHistory: false, skipCache: false })
      .then((res) => {
        if (res.synced) {
          console.log(`Live market sync (${status.provider}): updated ${res.updatedStocks} stocks, ${res.updatedIndices} indices.`);
        }
      })
      .catch((err) => console.warn('Initial market sync failed:', err.message));

    syncTimer = setInterval(() => {
      syncMarketFromProvider({ includeHistory: false, skipCache: true }).catch(() => {});
    }, env.marketDataSyncIntervalMs);
    syncTimer.unref?.();
  }

  const [settings, plans] = await Promise.all([
    getFluctuationSettings({ forceRefresh: true }),
    getStockFluctuationPlans({ forceRefresh: true }),
  ]);
  rescheduleTickTimer(settings, plans);

  console.log(
    `Market live feed started (provider=${status.provider}, syncEvery=${env.marketDataSyncIntervalMs}ms, liveTick=${settings.enabled}, tickEvery=${settings.tickIntervalSec}s, maxStep=${settings.maxStepPercent}%, maxBand=${settings.maxBandPercent}%)`
  );
}

export function stopMarketLiveFeed() {
  if (syncTimer) clearInterval(syncTimer);
  if (tickTimer) clearInterval(tickTimer);
  syncTimer = null;
  tickTimer = null;
  activeTickIntervalMs = 0;
}

/**
 * Serverless-friendly freshness helper (e.g., on Vercel where timers don't persist).
 * Triggers a quick background/awaited tick or sync if data is stale.
 */
export async function ensureFreshMarketData() {
  if (tickInProgress || syncInProgress) return;
  const status = getProviderStatus();
  const [settings, plans] = await Promise.all([
    getFluctuationSettings(),
    getStockFluctuationPlans(),
  ]);
  const hasRunningPlan = Object.values(plans || {}).some((p) => p?.enabled && p?.status === 'running');
  const now = Date.now();
  const tickIntervalMs = getEffectiveTickIntervalMs(settings, plans);
  if (hasRunningPlan) {
    await processStockFluctuationPlans().catch(() => {});
  }
  if (status.configured && now - lastSyncTimestamp > Math.max(env.marketDataSyncIntervalMs, 30000)) {
    await syncMarketFromProvider({ includeHistory: false, skipCache: false }).catch(() => {});
  } else if (tickIntervalMs > 0 && now - lastTickTimestamp > tickIntervalMs) {
    await runLivePriceTick().catch(() => {});
  }
}
