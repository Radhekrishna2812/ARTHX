import { query } from '../config/db.js';
import { mapActivityLog, mapStock, mapCompany, mapUser, mapIndex } from '../db/mappers.js';
import { logBrokerActivity } from '../services/activityLogger.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { toCsv } from '../utils/csvExport.js';

export const getDashboardStats = asyncHandler(async (_req, res) => {
  const [countsRes, logsRes, sectorRes, exchangeRes, stocksRes] = await Promise.all([
    query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS total_users,
        (SELECT COUNT(*)::int FROM users WHERE status='active') AS active_users,
        (SELECT COUNT(*)::int FROM brokers) AS total_brokers,
        (SELECT COUNT(*)::int FROM brokers WHERE status='active') AS active_brokers,
        (SELECT COUNT(*)::int FROM companies) AS total_companies,
        (SELECT COUNT(*)::int FROM stocks) AS total_stocks,
        (SELECT COUNT(*)::int FROM stocks WHERE listing_status='active') AS active_stocks,
        (SELECT COUNT(*)::int FROM market_indices) AS total_indices,
        (SELECT COUNT(*)::int FROM news WHERE status='published') AS published_news,
        (SELECT COUNT(*)::int FROM news WHERE status='draft') AS draft_news,
        (SELECT COUNT(*)::int FROM stock_prices) AS total_price_records,
        (SELECT COUNT(*)::int FROM notifications WHERE is_active=TRUE) AS active_notifications
    `),
    query('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT 12'),
    query(`
      SELECT sector, COUNT(*)::int AS count,
        COALESCE(SUM(market_cap),0)::double precision AS total_market_cap,
        COALESCE(SUM(volume),0)::bigint AS total_volume,
        COALESCE(AVG(change_percent),0)::double precision AS avg_change_percent
      FROM stocks GROUP BY sector ORDER BY count DESC
    `),
    query('SELECT exchange, COUNT(*)::int AS count, COALESCE(SUM(volume),0)::bigint AS total_volume FROM stocks GROUP BY exchange ORDER BY count DESC'),
    query('SELECT * FROM stocks ORDER BY change_percent DESC'),
  ]);

  const c = countsRes.rows[0];
  const stocks = stocksRes.rows.map((s) => mapStock(s));
  const dataSourceBreakdown = stocks.reduce((acc, s) => {
    acc[s.dataSource] = (acc[s.dataSource] || 0) + 1;
    return acc;
  }, {});

  res.json({
    success: true,
    data: {
      counts: {
        totalUsers: c.total_users,
        activeUsers: c.active_users,
        totalBrokers: c.total_brokers,
        activeBrokers: c.active_brokers,
        totalCompanies: c.total_companies,
        totalStocks: c.total_stocks,
        activeStocks: c.active_stocks,
        totalIndices: c.total_indices,
        publishedNews: c.published_news,
        draftNews: c.draft_news,
        totalPriceRecords: c.total_price_records,
        activeNotifications: c.active_notifications,
        gainersCount: stocks.filter((s) => s.changePercent > 0).length,
        losersCount: stocks.filter((s) => s.changePercent < 0).length,
      },
      sectorStats: sectorRes.rows.map((s) => ({
        sector: s.sector || 'Other',
        count: s.count,
        totalMarketCap: Number(s.total_market_cap || 0),
        totalVolume: Number(s.total_volume || 0),
        avgChangePercent: Number(Number(s.avg_change_percent || 0).toFixed(2)),
      })),
      exchangeStats: exchangeRes.rows.map((e) => ({
        exchange: e.exchange || 'N/A',
        count: e.count,
        totalVolume: Number(e.total_volume || 0),
      })),
      dataSourceBreakdown,
      topGainers: stocks.slice(0, 5),
      topLosers: [...stocks].reverse().slice(0, 5),
      recentLogs: logsRes.rows.map(mapActivityLog),
    },
  });
});

export const exportReportCsv = asyncHandler(async (req, res) => {
  const type = String(req.params.type || '').toLowerCase();
  let csv = '';
  const filename = `arthx-${type}-report.csv`;

  if (type === 'stocks') {
    const r = await query('SELECT * FROM stocks ORDER BY symbol ASC');
    csv = toCsv(r.rows.map((s) => mapStock(s)), [
      { label: 'Symbol', key: 'symbol' },
      { label: 'Name', key: 'name' },
      { label: 'Exchange', key: 'exchange' },
      { label: 'Sector', key: 'sector' },
      { label: 'Currency', key: 'currency' },
      { label: 'Price', key: 'currentPrice' },
      { label: 'Change', key: 'change' },
      { label: 'Change %', key: 'changePercent' },
      { label: 'Volume', key: 'volume' },
      { label: 'Market Cap', key: 'marketCap' },
      { label: 'Status', key: 'listingStatus' },
      { label: 'Data Source', key: 'dataSource' },
      { label: 'Last Updated', key: 'lastPriceUpdatedAt' },
    ]);
  } else if (type === 'companies') {
    const r = await query('SELECT * FROM companies ORDER BY name ASC');
    csv = toCsv(r.rows.map(mapCompany), [
      { label: 'Name', key: 'name' },
      { label: 'Symbol', key: 'symbol' },
      { label: 'Sector', key: 'sector' },
      { label: 'Industry', key: 'industry' },
      { label: 'Exchange', key: 'exchange' },
      { label: 'CEO', key: 'ceo' },
      { label: 'Headquarters', key: 'headquarters' },
      { label: 'Founded', key: 'foundedYear' },
      { label: 'Market Cap', key: 'marketCap' },
      { label: 'Status', key: 'status' },
    ]);
  } else if (type === 'users') {
    const r = await query('SELECT * FROM users ORDER BY created_at DESC');
    csv = toCsv(r.rows.map(mapUser), [
      { label: 'Name', key: 'name' },
      { label: 'Email', key: 'email' },
      { label: 'Country', key: 'country' },
      { label: 'Phone', key: 'phone' },
      { label: 'Status', key: 'status' },
      { label: 'Last Login', key: 'lastLoginAt' },
      { label: 'Registered At', key: 'createdAt' },
    ]);
  } else if (type === 'market') {
    const r = await query('SELECT * FROM market_indices ORDER BY symbol ASC');
    csv = toCsv(r.rows.map(mapIndex), [
      { label: 'Index Name', key: 'name' },
      { label: 'Symbol', key: 'symbol' },
      { label: 'Exchange', key: 'exchange' },
      { label: 'Category', key: 'category' },
      { label: 'Value', key: 'value' },
      { label: 'Change', key: 'change' },
      { label: 'Change %', key: 'changePercent' },
      { label: 'Data Source', key: 'dataSource' },
      { label: 'Updated At', key: 'lastUpdatedAt' },
    ]);
  } else {
    throw new ApiError(400, 'Invalid report type. Allowed types: stocks, companies, users, market.');
  }

  await logBrokerActivity({
    broker: req.user,
    action: 'EXPORT',
    entityType: 'report',
    entityId: type,
    description: `Exported ${type} report as CSV.`,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});
