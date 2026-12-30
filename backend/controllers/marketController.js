import { query } from '../config/db.js';
import { mapIndex, mapStock, mapNews, mapHistory, mapMarketConfig } from '../db/mappers.js';
import { getProviderStatus, syncMarketFromProvider, ensureFreshMarketData } from '../services/marketDataService.js';
import { logBrokerActivity, getBrokerActorId } from '../services/activityLogger.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { sanitizeEmail, sanitizeString } from '../utils/sanitize.js';

const DEFAULT_EXCHANGES = [
  { code: 'NSE', name: 'National Stock Exchange of India', country: 'India', timezone: 'Asia/Kolkata', openTime: '09:15', closeTime: '15:30', currency: 'INR', status: 'open', description: 'Benchmark equity exchange hosting NIFTY 50 constituents.' },
  { code: 'BSE', name: 'Bombay Stock Exchange', country: 'India', timezone: 'Asia/Kolkata', openTime: '09:15', closeTime: '15:30', currency: 'INR', status: 'open', description: 'Asia’s oldest stock exchange hosting SENSEX constituents.' },
  { code: 'NASDAQ', name: 'Nasdaq Stock Market', country: 'United States', timezone: 'America/New_York', openTime: '09:30', closeTime: '16:00', currency: 'USD', status: 'open', description: 'Global technology and growth equities exchange.' },
];

const DEFAULT_SETTINGS = {
  siteName: 'ARTHX',
  tagline: 'Smarter Insights. Better Market Visibility.',
  supportEmail: 'support@arthx.market',
  allowUserRegistration: true,
  maintenanceMode: false,
  disclaimerText: 'ARTHX is a stock market information and management platform. It does not execute real-money trades or provide investment advice.',
  dataRefreshIntervalSec: 60,
  sessionTimeoutHours: 168,
};

async function getOrCreateConfig() {
  const existing = await query("SELECT * FROM market_configs WHERE key = 'default' LIMIT 1");
  if (existing.rows[0]) return existing.rows[0];

  const created = await query(
    `INSERT INTO market_configs (key, market_status, status_message, active_data_mode, default_currency, exchanges, platform_settings)
     VALUES ('default', 'open', 'Simulated live market session is open. Connect an external market API key in backend/.env for real exchange feeds.', 'simulated', 'INR', $1::jsonb, $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET key = EXCLUDED.key
     RETURNING *`,
    [JSON.stringify(DEFAULT_EXCHANGES), JSON.stringify(DEFAULT_SETTINGS)]
  );
  return created.rows[0];
}

export const getMarketOverview = asyncHandler(async (_req, res) => {
  if (process.env.VERCEL) {
    await ensureFreshMarketData();
  }
  const [configRow, idxRes, gainersRes, losersRes, featuredRes, newsRes, aggRes, sectorRes, compCountRes] =
    await Promise.all([
      getOrCreateConfig(),
      query("SELECT * FROM market_indices WHERE status = 'active' ORDER BY category ASC, name ASC"),
      query("SELECT * FROM stocks WHERE listing_status = 'active' AND change_percent > 0 ORDER BY change_percent DESC LIMIT 6"),
      query("SELECT * FROM stocks WHERE listing_status = 'active' AND change_percent < 0 ORDER BY change_percent ASC LIMIT 6"),
      query("SELECT * FROM stocks WHERE listing_status = 'active' AND is_featured = TRUE ORDER BY market_cap DESC LIMIT 8"),
      query("SELECT * FROM news WHERE status = 'published' ORDER BY published_at DESC NULLS LAST LIMIT 4"),
      query(`
        SELECT
          COUNT(*)::int AS total_stocks,
          SUM(CASE WHEN change_percent > 0 THEN 1 ELSE 0 END)::int AS advancing,
          SUM(CASE WHEN change_percent < 0 THEN 1 ELSE 0 END)::int AS declining,
          SUM(CASE WHEN change_percent = 0 THEN 1 ELSE 0 END)::int AS unchanged,
          COALESCE(SUM(volume), 0)::bigint AS total_volume,
          COALESCE(SUM(market_cap), 0)::double precision AS total_market_cap,
          COALESCE(AVG(change_percent), 0)::double precision AS avg_change_percent
        FROM stocks
      `),
      query(`
        SELECT sector, COUNT(*)::int AS stock_count,
          COALESCE(AVG(change_percent), 0)::double precision AS avg_change,
          COALESCE(SUM(volume), 0)::bigint AS total_volume,
          COALESCE(SUM(market_cap), 0)::double precision AS total_market_cap
        FROM stocks GROUP BY sector ORDER BY stock_count DESC
      `),
      query("SELECT COUNT(*)::int AS cnt FROM companies WHERE status = 'active'"),
    ]);

  const config = mapMarketConfig(configRow);
  const indices = idxRes.rows.map(mapIndex);
  const primaryIndex = indices.find((i) => i.symbol === 'NIFTY50') || indices[0] || null;
  let benchmarkHistory = [];
  if (primaryIndex) {
    const hRes = await query('SELECT * FROM market_history WHERE index_id = $1 ORDER BY date ASC LIMIT 90', [primaryIndex.id]);
    benchmarkHistory = hRes.rows.map(mapHistory);
  }

  const a = aggRes.rows[0] || {};
  res.json({
    success: true,
    data: {
      marketStatus: config.marketStatus,
      statusMessage: config.statusMessage,
      activeDataMode: config.activeDataMode,
      exchanges: config.exchanges,
      platformSettings: { ...DEFAULT_SETTINGS, ...(config.platformSettings || {}) },
      providerStatus: getProviderStatus(),
      lastSyncedAt: config.lastSyncedAt,
      summary: {
        totalStocks: a.total_stocks || 0,
        advancing: a.advancing || 0,
        declining: a.declining || 0,
        unchanged: a.unchanged || 0,
        totalVolume: Number(a.total_volume || 0),
        totalMarketCap: Number(a.total_market_cap || 0),
        totalCompanies: compCountRes.rows[0].cnt || 0,
        avgChangePercent: Number((Number(a.avg_change_percent || 0)).toFixed(2)),
      },
      indices,
      primaryIndex,
      benchmarkHistory,
      gainers: gainersRes.rows.map((s) => mapStock(s)),
      losers: losersRes.rows.map((s) => mapStock(s)),
      featuredStocks: featuredRes.rows.map((s) => mapStock(s)),
      sectorBreakdown: sectorRes.rows.map((s) => ({
        sector: s.sector || 'Other',
        stockCount: s.stock_count,
        avgChange: Number(Number(s.avg_change || 0).toFixed(2)),
        totalVolume: Number(s.total_volume || 0),
        totalMarketCap: Number(s.total_market_cap || 0),
      })),
      latestNews: newsRes.rows.map(mapNews),
    },
  });
});

export const getMarketConfig = asyncHandler(async (_req, res) => {
  const config = mapMarketConfig(await getOrCreateConfig());
  res.json({
    success: true,
    data: {
      marketStatus: config.marketStatus,
      statusMessage: config.statusMessage,
      activeDataMode: config.activeDataMode,
      defaultCurrency: config.defaultCurrency,
      exchanges: config.exchanges,
      platformSettings: { ...DEFAULT_SETTINGS, ...(config.platformSettings || {}) },
      lastSyncedAt: config.lastSyncedAt,
      providerStatus: getProviderStatus(),
    },
  });
});

export const updateMarketConfig = asyncHandler(async (req, res) => {
  const row = await getOrCreateConfig();
  const validStatuses = ['open', 'closed', 'pre-open', 'after-hours', 'holiday', 'maintenance'];
  const marketStatus = validStatuses.includes(req.body?.marketStatus) ? req.body.marketStatus : row.market_status;
  const statusMessage = req.body?.statusMessage !== undefined ? sanitizeString(req.body.statusMessage, 300) : row.status_message;
  const activeDataMode = ['live', 'delayed', 'historical', 'simulated', 'manual'].includes(req.body?.activeDataMode) ? req.body.activeDataMode : row.active_data_mode;
  const defaultCurrency = req.body?.defaultCurrency !== undefined ? (sanitizeString(req.body.defaultCurrency, 10).toUpperCase() || 'INR') : row.default_currency;

  const exchanges = Array.isArray(req.body?.exchanges)
    ? req.body.exchanges.map((ex) => ({
        code: sanitizeString(ex.code, 20).toUpperCase(),
        name: sanitizeString(ex.name, 120),
        country: sanitizeString(ex.country || 'India', 80),
        timezone: sanitizeString(ex.timezone || 'Asia/Kolkata', 60),
        openTime: sanitizeString(ex.openTime || '09:15', 10),
        closeTime: sanitizeString(ex.closeTime || '15:30', 10),
        currency: sanitizeString(ex.currency || 'INR', 10).toUpperCase(),
        status: validStatuses.includes(ex.status) ? ex.status : 'closed',
        description: sanitizeString(ex.description || '', 300),
      }))
    : row.exchanges;

  const currentSettings = { ...DEFAULT_SETTINGS, ...(row.platform_settings || {}) };
  if (req.body?.platformSettings && typeof req.body.platformSettings === 'object') {
    const ps = req.body.platformSettings;
    if (ps.siteName !== undefined) currentSettings.siteName = sanitizeString(ps.siteName, 80);
    if (ps.tagline !== undefined) currentSettings.tagline = sanitizeString(ps.tagline, 160);
    if (ps.supportEmail !== undefined) currentSettings.supportEmail = sanitizeEmail(ps.supportEmail);
    if (typeof ps.allowUserRegistration === 'boolean') currentSettings.allowUserRegistration = ps.allowUserRegistration;
    if (typeof ps.maintenanceMode === 'boolean') currentSettings.maintenanceMode = ps.maintenanceMode;
    if (ps.disclaimerText !== undefined) currentSettings.disclaimerText = sanitizeString(ps.disclaimerText, 500);
    if (ps.dataRefreshIntervalSec !== undefined) currentSettings.dataRefreshIntervalSec = Math.max(10, Number(ps.dataRefreshIntervalSec) || 60);
  }

  const updated = await query(
    `UPDATE market_configs SET market_status=$1, status_message=$2, active_data_mode=$3, default_currency=$4,
     exchanges=$5::jsonb, platform_settings=$6::jsonb, updated_by=$7, updated_at=NOW() WHERE key='default' RETURNING *`,
    [marketStatus, statusMessage, activeDataMode, defaultCurrency, JSON.stringify(exchanges), JSON.stringify(currentSettings), getBrokerActorId(req.user)]
  );

  const config = mapMarketConfig(updated.rows[0]);
  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'market_config',
    entityId: config.id,
    description: `Updated market configuration (status: ${config.marketStatus}, data mode: ${config.activeDataMode}).`,
  });

  res.json({ success: true, message: 'Market configuration updated successfully.', data: config });
});

export const getMarketHistory = asyncHandler(async (req, res) => {
  const symbol = String(req.query.symbol || 'NIFTY50').toUpperCase();
  const range = String(req.query.range || '3M').toUpperCase();
  const rangeDaysMap = { '1W': 7, '1M': 30, '3M': 90, '6M': 180, '1Y': 365, ALL: 3650 };
  const days = rangeDaysMap[range] || 90;
  const since = new Date(Date.now() - days * 86400000);

  const r = await query('SELECT * FROM market_history WHERE symbol = $1 AND date >= $2 ORDER BY date ASC', [symbol, since]);
  res.json({ success: true, symbol, range, data: r.rows.map(mapHistory) });
});

export const triggerMarketSync = asyncHandler(async (req, res) => {
  const includeHistory = req.body?.includeHistory !== false;
  const result = await syncMarketFromProvider({ includeHistory, skipCache: true });
  const cfg = await getOrCreateConfig();
  await query("UPDATE market_configs SET last_synced_at = NOW(), updated_at = NOW() WHERE key = 'default'");

  await logBrokerActivity({
    broker: req.user,
    action: 'SYNC',
    entityType: 'market_data',
    entityId: cfg.id,
    description: result.synced
      ? `Synced ${result.updatedStocks} stock(s) and ${result.updatedIndices || 0} index(es) from ${result.providerStatus?.provider || 'external'} feed.`
      : 'Checked external market data provider (not connected; database records retained).',
  });

  res.json({
    success: true,
    message: result.synced
      ? `Synced ${result.updatedStocks} stock(s) and ${result.updatedIndices || 0} index(es) from ${result.providerStatus?.provider || 'external'} feed.`
      : result.providerStatus.message,
    data: result,
  });
});

export const submitContactInquiry = asyncHandler(async (req, res) => {
  const name = sanitizeString(req.body?.name, 100);
  const email = sanitizeEmail(req.body?.email);
  const subject = sanitizeString(req.body?.subject, 160);
  const message = sanitizeString(req.body?.message, 1500);

  if (name.length < 2) throw new ApiError(400, 'Please enter your name.');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new ApiError(400, 'Please enter a valid email address.');
  if (!subject) throw new ApiError(400, 'Please enter a subject.');
  if (message.length < 10) throw new ApiError(400, 'Please write a message of at least 10 characters.');

  const cfg = await getOrCreateConfig();
  const list = Array.isArray(cfg.contact_inquiries) ? cfg.contact_inquiries : [];
  list.push({ name, email, subject, message, submittedAt: new Date().toISOString() });
  const trimmed = list.slice(-200);

  await query("UPDATE market_configs SET contact_inquiries = $1::jsonb, updated_at = NOW() WHERE key = 'default'", [JSON.stringify(trimmed)]);
  res.status(201).json({ success: true, message: 'Thank you for contacting ARTHX. Your inquiry has been received.' });
});
