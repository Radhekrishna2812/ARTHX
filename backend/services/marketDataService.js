import { env } from '../config/env.js';
import { query } from '../config/db.js';

const quoteCache = new Map();

export function getProviderStatus() {
  const configured =
    env.marketDataProvider !== 'none' &&
    Boolean(env.marketDataApiUrl) &&
    Boolean(env.marketDataApiKey);

  return {
    provider: env.marketDataProvider,
    configured,
    connected: configured,
    mode: configured ? 'live' : 'database',
    message: configured
      ? `External provider "${env.marketDataProvider}" is configured.`
      : 'No external market data provider connected. Displaying database records with explicit source labels (simulated/manual/historical).',
    lastCheckedAt: new Date().toISOString(),
  };
}

export async function fetchExternalQuote(symbol) {
  const status = getProviderStatus();
  if (!status.configured) {
    return { ok: false, reason: 'PROVIDER_NOT_CONFIGURED', data: null };
  }

  const normalized = symbol.toUpperCase();
  const cached = quoteCache.get(normalized);
  if (cached && Date.now() - cached.cachedAt < env.marketDataCacheTtlMs) {
    return { ok: true, cached: true, data: cached.data };
  }

  try {
    const url = new URL(env.marketDataApiUrl);
    url.searchParams.set('symbol', normalized);
    url.searchParams.set('apikey', env.marketDataApiKey);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const response = await fetch(url.toString(), { signal: controller.signal });
    clearTimeout(timer);

    if (!response.ok) return { ok: false, reason: `HTTP_${response.status}`, data: null };

    const payload = await response.json();
    const quote = normalizeExternalQuote(payload, normalized);
    if (!quote) return { ok: false, reason: 'INVALID_PROVIDER_PAYLOAD', data: null };

    quoteCache.set(normalized, { data: quote, cachedAt: Date.now() });
    return { ok: true, cached: false, data: quote };
  } catch (err) {
    return { ok: false, reason: err.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR', data: null };
  }
}

function normalizeExternalQuote(payload, symbol) {
  if (!payload || typeof payload !== 'object') return null;
  const price = Number(payload.price ?? payload.close ?? payload.c);
  if (!Number.isFinite(price) || price <= 0) return null;

  const previousClose = Number(payload.previous_close ?? payload.previousClose ?? payload.pc ?? price);
  const change = Number(payload.change ?? payload.d ?? (price - previousClose));
  const changePercent = Number(
    payload.percent_change ?? payload.changePercent ?? payload.dp ?? (previousClose ? (change / previousClose) * 100 : 0)
  );
  const volume = Number(payload.volume ?? 0);

  return {
    symbol,
    price: Number(price.toFixed(2)),
    previousClose: Number(previousClose.toFixed(2)),
    change: Number(change.toFixed(2)),
    changePercent: Number(changePercent.toFixed(2)),
    volume: Number.isFinite(volume) ? volume : 0,
    dataSource: payload.is_market_open === false ? 'delayed' : 'live',
    updatedAt: new Date().toISOString(),
  };
}

export async function syncMarketFromProvider() {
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
      totalDatabaseStocks: stockRes.rows[0].cnt,
      totalDatabaseIndices: idxRes.rows[0].cnt,
      timestamp: new Date().toISOString(),
    };
  }

  const { rows: stocks } = await query("SELECT id, symbol, volume FROM stocks WHERE listing_status = 'active' LIMIT 50");
  let updatedStocks = 0;
  let failedStocks = 0;

  for (const stock of stocks) {
    const res = await fetchExternalQuote(stock.symbol);
    if (res.ok && res.data) {
      await query(
        `UPDATE stocks SET current_price=$1, previous_close=$2, change=$3, change_percent=$4,
         volume=CASE WHEN $5 > 0 THEN $5 ELSE volume END, data_source=$6, last_price_updated_at=NOW(), updated_at=NOW()
         WHERE id=$7`,
        [res.data.price, res.data.previousClose, res.data.change, res.data.changePercent, res.data.volume, res.data.dataSource, stock.id]
      );
      updatedStocks += 1;
    } else {
      failedStocks += 1;
    }
  }

  return {
    synced: updatedStocks > 0,
    providerStatus: status,
    updatedStocks,
    failedStocks,
    timestamp: new Date().toISOString(),
  };
}
