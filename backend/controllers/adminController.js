import bcrypt from 'bcryptjs';
import { query, getPool } from '../config/db.js';
import { mapUser, mapBroker, mapTransaction, mapActivityLog, BROKER_PERMISSIONS, MAX_BROKERS } from '../db/mappers.js';
import { logBrokerActivity } from '../services/activityLogger.js';
import {
  getFluctuationSettings,
  normalizeFluctuationSettings,
  applyFluctuationSettings,
} from '../services/marketDataService.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { isValidUuid, sanitizeEmail, sanitizeString } from '../utils/sanitize.js';
import { validateEmail } from '../validators/authValidators.js';
import { computeUserPnl, computeMultiUserTxPnl, computeUsersPnlSummaryMap } from '../utils/pnlCalculator.js';
import { buildPnlCsv, buildPnlWorkbookBuffer } from '../utils/pnlExport.js';

const round2 = (value) => Number((Number(value) || 0).toFixed(2));

async function buildAdminPnlReport(rawFilters = {}) {
  const where = [];
  const params = [];

  const userId = rawFilters.userId && isValidUuid(String(rawFilters.userId)) ? String(rawFilters.userId) : '';
  const brokerId = rawFilters.brokerId && isValidUuid(String(rawFilters.brokerId)) ? String(rawFilters.brokerId) : '';
  const type = rawFilters.type === 'BUY' || rawFilters.type === 'SELL' ? rawFilters.type : '';
  const stockFilter = rawFilters.stock ? sanitizeString(String(rawFilters.stock), 40) : '';
  const fromStr = rawFilters.from ? String(rawFilters.from).trim() : '';
  const toStr = rawFilters.to ? String(rawFilters.to).trim() : '';

  if (userId) { params.push(userId); where.push(`t.user_id = $${params.length}`); }
  if (brokerId) { params.push(brokerId); where.push(`t.broker_id = $${params.length}`); }
  if (type) { params.push(type); where.push(`t.type = $${params.length}`); }
  if (stockFilter) {
    params.push(`%${stockFilter}%`);
    where.push(`(t.stock_symbol ILIKE $${params.length} OR t.stock_name ILIKE $${params.length})`);
  }
  if (fromStr) {
    const start = new Date(fromStr);
    if (!Number.isNaN(start.getTime())) {
      params.push(start);
      where.push(`t.executed_at >= $${params.length}`);
    }
  }
  if (toStr) {
    const end = new Date(toStr);
    if (!Number.isNaN(end.getTime())) {
      end.setHours(23, 59, 59, 999);
      params.push(end);
      where.push(`t.executed_at <= $${params.length}`);
    }
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const txRes = await query(
    `SELECT t.*, b.name AS broker_name, b.email AS broker_email, u.name AS user_name, u.email AS user_email,
            s.current_price AS stock_current_price, s.currency AS stock_currency
     FROM transactions t
     JOIN brokers b ON b.id = t.broker_id
     JOIN users u ON u.id = t.user_id
     LEFT JOIN stocks s ON s.id = t.stock_id
     ${clause}
     ORDER BY t.executed_at DESC, t.id DESC
     LIMIT 1000`,
    params
  );

  // Determine users whose full history & open holdings we need for exact weighted-avg P&L
  const userIdsFromTx = [...new Set(txRes.rows.map((r) => r.user_id))];
  const holdingsWhere = ['p.quantity > 0'];
  const holdingsParams = [];
  if (userId) {
    holdingsParams.push(userId);
    holdingsWhere.push(`p.user_id = $${holdingsParams.length}`);
  } else if (brokerId) {
    holdingsParams.push(brokerId);
    holdingsWhere.push(`EXISTS (SELECT 1 FROM broker_assignments ba WHERE ba.user_id = p.user_id AND ba.broker_id = $${holdingsParams.length})`);
  } else if (userIdsFromTx.length > 0 && (fromStr || toStr || type)) {
    holdingsParams.push(userIdsFromTx);
    holdingsWhere.push(`p.user_id = ANY($${holdingsParams.length}::uuid[])`);
  }
  if (stockFilter) {
    holdingsParams.push(`%${stockFilter}%`);
    holdingsWhere.push(`(s.symbol ILIKE $${holdingsParams.length} OR s.name ILIKE $${holdingsParams.length})`);
  }

  const holdingsRes = await query(
    `SELECT p.user_id, p.stock_id, p.quantity, p.average_buy_price,
            s.symbol, s.name, s.current_price, s.currency,
            u.name AS user_name, b.name AS broker_name
     FROM portfolios p
     JOIN stocks s ON s.id = p.stock_id
     JOIN users u ON u.id = p.user_id
     LEFT JOIN broker_assignments ba ON ba.user_id = p.user_id
     LEFT JOIN brokers b ON b.id = ba.broker_id
     WHERE ${holdingsWhere.join(' AND ')}
     ORDER BY s.symbol ASC`,
    holdingsParams
  );

  const relevantUserIds = [...new Set([...userIdsFromTx, ...holdingsRes.rows.map((h) => h.user_id)])];
  let txPnlById = new Map();
  if (userIdsFromTx.length > 0) {
    const allUserTxRes = await query(
      `SELECT t.*, s.current_price AS stock_current_price, s.currency AS stock_currency
       FROM transactions t
       LEFT JOIN stocks s ON s.id = t.stock_id
       WHERE t.user_id = ANY($1::uuid[])
       ORDER BY t.executed_at ASC, t.id ASC`,
      [userIdsFromTx]
    );
    const stockPriceMap = new Map();
    for (const row of allUserTxRes.rows) {
      if (!stockPriceMap.has(row.stock_id) && row.stock_current_price !== null && row.stock_current_price !== undefined) {
        stockPriceMap.set(row.stock_id, {
          currentPrice: Number(row.stock_current_price),
          currency: row.stock_currency || 'INR',
        });
      }
    }
    txPnlById = computeMultiUserTxPnl(allUserTxRes.rows, stockPriceMap);
  }

  const transactions = txRes.rows.map((row) => mapTransaction(row, txPnlById.get(row.id)));

  // Assigned broker map for user summary
  const assignmentMap = new Map();
  if (relevantUserIds.length > 0) {
    const aRes = await query(
      `SELECT ba.user_id, b.name AS broker_name, u.name AS user_name
       FROM users u
       LEFT JOIN broker_assignments ba ON ba.user_id = u.id
       LEFT JOIN brokers b ON b.id = ba.broker_id
       WHERE u.id = ANY($1::uuid[])`,
      [relevantUserIds]
    );
    for (const row of aRes.rows) {
      assignmentMap.set(row.user_id, {
        userName: row.user_name,
        brokerName: row.broker_name || 'Unassigned',
      });
    }
  }

  // Aggregate per-stock and per-user P&L using the filtered transactions + matching open holdings
  const stockMap = new Map();
  const userMap = new Map();

  const ensureStock = (stockId, symbol, name, currentPrice = 0) => {
    if (!stockMap.has(stockId)) {
      stockMap.set(stockId, {
        stockId,
        symbol,
        name,
        status: 'CLOSED',
        buyCount: 0,
        sellCount: 0,
        boughtQty: 0,
        soldQty: 0,
        openQty: 0,
        currentPrice: Number(currentPrice || 0),
        totalBoughtAmount: 0,
        totalSoldAmount: 0,
        costBasisSold: 0,
        investedValue: 0,
        currentValue: 0,
        realizedPnl: 0,
        unrealizedPnl: 0,
      });
    }
    const entry = stockMap.get(stockId);
    if (!entry.currentPrice && currentPrice) entry.currentPrice = Number(currentPrice);
    return entry;
  };

  const ensureUser = (uid, fallbackName = '') => {
    if (!userMap.has(uid)) {
      const info = assignmentMap.get(uid);
      userMap.set(uid, {
        userId: uid,
        userName: info?.userName || fallbackName || 'User',
        brokerName: info?.brokerName || 'Unassigned',
        buyCount: 0,
        sellCount: 0,
        totalBoughtAmount: 0,
        totalSoldAmount: 0,
        totalCostBasisSold: 0,
        investedValue: 0,
        currentValue: 0,
        realizedPnl: 0,
        unrealizedPnl: 0,
        winningSells: 0,
        losingSells: 0,
        breakEvenSells: 0,
      });
    }
    return userMap.get(uid);
  };

  let buyCount = 0;
  let sellCount = 0;
  let totalBoughtAmount = 0;
  let totalSoldAmount = 0;
  let totalCostBasisSold = 0;
  let totalRealizedPnl = 0;
  let winningSells = 0;
  let losingSells = 0;
  let breakEvenSells = 0;

  for (const tx of transactions) {
    if (tx.status !== 'completed') continue;
    const st = ensureStock(tx.stockId, tx.stockSymbol, tx.stockName, tx.currentPrice || 0);
    const u = ensureUser(tx.userId, tx.userName);

    if (tx.type === 'BUY') {
      buyCount += 1;
      totalBoughtAmount = round2(totalBoughtAmount + tx.totalAmount);
      st.buyCount += 1;
      st.boughtQty += tx.quantity;
      st.totalBoughtAmount = round2(st.totalBoughtAmount + tx.totalAmount);
      u.buyCount += 1;
      u.totalBoughtAmount = round2(u.totalBoughtAmount + tx.totalAmount);
    } else if (tx.type === 'SELL') {
      const cost = Number(tx.costBasis || 0);
      const rPnl = Number(tx.realizedPnl || 0);
      sellCount += 1;
      totalSoldAmount = round2(totalSoldAmount + tx.totalAmount);
      totalCostBasisSold = round2(totalCostBasisSold + cost);
      totalRealizedPnl = round2(totalRealizedPnl + rPnl);

      st.sellCount += 1;
      st.soldQty += tx.quantity;
      st.totalSoldAmount = round2(st.totalSoldAmount + tx.totalAmount);
      st.costBasisSold = round2(st.costBasisSold + cost);
      st.realizedPnl = round2(st.realizedPnl + rPnl);

      u.sellCount += 1;
      u.totalSoldAmount = round2(u.totalSoldAmount + tx.totalAmount);
      u.totalCostBasisSold = round2(u.totalCostBasisSold + cost);
      u.realizedPnl = round2(u.realizedPnl + rPnl);

      if (rPnl > 0) { winningSells += 1; u.winningSells += 1; }
      else if (rPnl < 0) { losingSells += 1; u.losingSells += 1; }
      else { breakEvenSells += 1; u.breakEvenSells += 1; }
    }
  }

  let investedValue = 0;
  let currentValue = 0;
  // When explicitly filtering SELL only, open holdings aren't part of SELL filter rows unless desired; keep consistent at 0
  const includeHoldings = type !== 'SELL';
  if (includeHoldings) {
    for (const h of holdingsRes.rows) {
      const qty = Number(h.quantity || 0);
      const avg = Number(h.average_buy_price || 0);
      const cur = Number(h.current_price || 0);
      const inv = round2(qty * avg);
      const val = round2(qty * cur);
      const unrl = round2(val - inv);

      investedValue = round2(investedValue + inv);
      currentValue = round2(currentValue + val);

      const st = ensureStock(h.stock_id, h.symbol, h.name, cur);
      st.status = 'OPEN';
      st.openQty += qty;
      st.investedValue = round2(st.investedValue + inv);
      st.currentValue = round2(st.currentValue + val);
      st.unrealizedPnl = round2(st.unrealizedPnl + unrl);

      const u = ensureUser(h.user_id, h.user_name);
      u.investedValue = round2(u.investedValue + inv);
      u.currentValue = round2(u.currentValue + val);
      u.unrealizedPnl = round2(u.unrealizedPnl + unrl);
    }
  }

  const stockSummary = [...stockMap.values()]
    .map((st) => {
      const realizedPnlPercent = st.costBasisSold > 0 ? round2((st.realizedPnl / st.costBasisSold) * 100) : 0;
      const unrealizedPnlPercent = st.investedValue > 0 ? round2((st.unrealizedPnl / st.investedValue) * 100) : 0;
      const totalPnl = round2(st.realizedPnl + st.unrealizedPnl);
      const basis = round2(st.costBasisSold + st.investedValue);
      const totalPnlPercent = basis > 0 ? round2((totalPnl / basis) * 100) : 0;
      return { ...st, realizedPnlPercent, unrealizedPnlPercent, totalPnl, totalPnlPercent };
    })
    .sort((a, b) => Math.abs(b.totalPnl) - Math.abs(a.totalPnl) || a.symbol.localeCompare(b.symbol));

  const userSummary = [...userMap.values()]
    .map((u) => {
      const realizedPnlPercent = u.totalCostBasisSold > 0 ? round2((u.realizedPnl / u.totalCostBasisSold) * 100) : 0;
      const unrealizedPnlPercent = u.investedValue > 0 ? round2((u.unrealizedPnl / u.investedValue) * 100) : 0;
      const totalPnl = round2(u.realizedPnl + u.unrealizedPnl);
      const basis = round2(u.totalCostBasisSold + u.investedValue);
      const totalPnlPercent = basis > 0 ? round2((totalPnl / basis) * 100) : 0;
      const winRate = u.sellCount > 0 ? round2((u.winningSells / u.sellCount) * 100) : 0;
      return {
        ...u,
        totalTrades: u.buyCount + u.sellCount,
        realizedPnlPercent,
        unrealizedPnlPercent,
        totalPnl,
        totalPnlPercent,
        winRate,
      };
    })
    .sort((a, b) => Math.abs(b.totalPnl) - Math.abs(a.totalPnl) || a.userName.localeCompare(b.userName));

  const unrealizedPnl = round2(currentValue - investedValue);
  const unrealizedPnlPercent = investedValue > 0 ? round2((unrealizedPnl / investedValue) * 100) : 0;
  const realizedPnlPercent = totalCostBasisSold > 0 ? round2((totalRealizedPnl / totalCostBasisSold) * 100) : 0;
  const totalPnl = round2(totalRealizedPnl + unrealizedPnl);
  const totalCapitalBasis = round2(totalCostBasisSold + investedValue);
  const totalPnlPercent = totalCapitalBasis > 0 ? round2((totalPnl / totalCapitalBasis) * 100) : 0;
  const winRate = sellCount > 0 ? round2((winningSells / sellCount) * 100) : 0;

  return {
    filters: { userId, brokerId, type, stock: stockFilter, from: fromStr, to: toStr },
    summary: {
      totalTrades: buyCount + sellCount,
      buyCount,
      sellCount,
      totalBoughtAmount,
      totalSoldAmount,
      totalCostBasisSold,
      investedValue,
      currentValue,
      realizedPnl: totalRealizedPnl,
      realizedPnlPercent,
      unrealizedPnl,
      unrealizedPnlPercent,
      totalPnl,
      totalPnlPercent,
      winningSells,
      losingSells,
      breakEvenSells,
      winRate,
    },
    transactions,
    stockSummary,
    userSummary,
  };
}

export const getAdminDashboard = asyncHandler(async (_req, res) => {
  const [countsRes, recentTxRes, brokerStatsRes, recentLogsRes, schedRes] = await Promise.all([
    query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS total_users,
        (SELECT COUNT(*)::int FROM users WHERE status='active') AS active_users,
        (SELECT COUNT(*)::int FROM users WHERE status='inactive') AS suspended_users,
        (SELECT COUNT(*)::int FROM brokers) AS total_brokers,
        (SELECT COUNT(*)::int FROM brokers WHERE status='active') AS active_brokers,
        (SELECT COUNT(*)::int FROM brokers WHERE status='inactive') AS suspended_brokers,
        (SELECT COUNT(*)::int FROM stocks) AS total_stocks,
        (SELECT COUNT(*)::int FROM companies) AS total_companies,
        (SELECT COUNT(*)::int FROM transactions) AS total_trades,
        (SELECT COALESCE(SUM(total_amount),0)::double precision FROM transactions) AS total_trade_volume,
        (SELECT COUNT(*)::int FROM broker_assignments) AS assigned_users,
        (SELECT COALESCE(SUM(balance),0)::double precision FROM wallets) AS total_wallet_funds
    `),
    query(
      `SELECT t.*, b.name AS broker_name, b.email AS broker_email, u.name AS user_name, u.email AS user_email
       FROM transactions t JOIN brokers b ON b.id = t.broker_id JOIN users u ON u.id = t.user_id
       ORDER BY t.executed_at DESC LIMIT 8`
    ),
    query(`
      SELECT b.id, b.name, b.email, b.status,
             (SELECT COUNT(*)::int FROM broker_assignments ba WHERE ba.broker_id = b.id) AS assigned_count,
             (SELECT COUNT(*)::int FROM transactions t WHERE t.broker_id = b.id) AS trade_count,
             (SELECT COALESCE(SUM(t.total_amount),0)::double precision FROM transactions t WHERE t.broker_id = b.id) AS trade_volume
      FROM brokers b ORDER BY trade_count DESC, b.name ASC
    `),
    query('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT 10'),
    query("SELECT * FROM trading_schedules WHERE key = 'default' LIMIT 1"),
  ]);

  const c = countsRes.rows[0];
  res.json({
    success: true,
    data: {
      counts: {
        totalUsers: c.total_users,
        activeUsers: c.active_users,
        suspendedUsers: c.suspended_users,
        totalBrokers: c.total_brokers,
        activeBrokers: c.active_brokers,
        suspendedBrokers: c.suspended_brokers,
        totalStocks: c.total_stocks,
        totalCompanies: c.total_companies,
        totalTrades: c.total_trades,
        totalTradeVolume: Number(c.total_trade_volume || 0),
        assignedUsers: c.assigned_users,
        totalWalletFunds: Number(c.total_wallet_funds || 0),
      },
      brokerActivity: brokerStatsRes.rows.map((b) => ({
        id: b.id,
        name: b.name,
        email: b.email,
        status: b.status,
        assignedCount: b.assigned_count,
        tradeCount: b.trade_count,
        tradeVolume: Number(b.trade_volume || 0),
      })),
      recentTransactions: recentTxRes.rows.map(mapTransaction),
      recentLogs: recentLogsRes.rows.map(mapActivityLog),
      schedule: schedRes.rows[0] || null,
    },
  });
});

export const listAdminUsers = asyncHandler(async (req, res) => {
  const where = [];
  const params = [];
  if (req.query.search) {
    params.push(`%${sanitizeString(req.query.search, 100)}%`);
    where.push(`(u.name ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
  }
  if (req.query.status === 'active' || req.query.status === 'inactive') {
    params.push(req.query.status);
    where.push(`u.status = $${params.length}`);
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const r = await query(
    `SELECT u.*, COALESCE(w.balance, 1000000.00)::double precision AS wallet_balance,
            (SELECT COUNT(*)::int FROM portfolios p WHERE p.user_id = u.id AND p.quantity > 0) AS holdings_count,
            (SELECT COUNT(*)::int FROM transactions t WHERE t.user_id = u.id) AS trade_count,
            ba.broker_id, b.name AS broker_name
     FROM users u
     LEFT JOIN wallets w ON w.user_id = u.id
     LEFT JOIN broker_assignments ba ON ba.user_id = u.id
     LEFT JOIN brokers b ON b.id = ba.broker_id
     ${clause}
     ORDER BY u.created_at DESC`,
    params
  );

  const userIds = r.rows.map((row) => row.id);
  let pnlByUser = new Map();
  if (userIds.length > 0) {
    const [txRes, hRes] = await Promise.all([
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
    ]);
    pnlByUser = computeUsersPnlSummaryMap(userIds, txRes.rows, hRes.rows);
  }

  res.json({
    success: true,
    data: r.rows.map((row) => {
      const ps = pnlByUser.get(row.id) || {};
      return {
        ...mapUser(row),
        walletBalance: Number(row.wallet_balance || 0),
        holdingsCount: row.holdings_count || 0,
        tradeCount: row.trade_count || 0,
        assignedBrokerId: row.broker_id || null,
        assignedBrokerName: row.broker_name || null,
        realizedPnl: Number(ps.realizedPnl || 0),
        realizedPnlPercent: Number(ps.realizedPnlPercent || 0),
        unrealizedPnl: Number(ps.unrealizedPnl || 0),
        unrealizedPnlPercent: Number(ps.unrealizedPnlPercent || 0),
        totalPnl: Number(ps.totalPnl || 0),
        totalPnlPercent: Number(ps.totalPnlPercent || 0),
        investedValue: Number(ps.investedValue || 0),
        currentValue: Number(ps.currentValue || 0),
      };
    }),
  });
});

export const getAdminUserDetails = asyncHandler(async (req, res) => {
  const userId = req.params.id;
  if (!isValidUuid(userId)) throw new ApiError(400, 'Invalid user ID.');
  await query(`INSERT INTO wallets (user_id, balance, currency) VALUES ($1, 1000000.00, 'INR') ON CONFLICT (user_id) DO NOTHING`, [userId]);

  const [uRes, wRes, pRes, tRes] = await Promise.all([
    query('SELECT * FROM users WHERE id = $1 LIMIT 1', [userId]),
    query('SELECT * FROM wallets WHERE user_id = $1 LIMIT 1', [userId]),
    query(
      `SELECT p.*, s.symbol, s.name, s.current_price, s.currency FROM portfolios p
       JOIN stocks s ON s.id = p.stock_id WHERE p.user_id = $1 AND p.quantity > 0 ORDER BY s.symbol`,
      [userId]
    ),
    query(
      `SELECT t.*, b.name AS broker_name, b.email AS broker_email, u.name AS user_name, u.email AS user_email,
              s.current_price AS stock_current_price, s.currency AS stock_currency
       FROM transactions t
       JOIN brokers b ON b.id = t.broker_id
       JOIN users u ON u.id = t.user_id
       LEFT JOIN stocks s ON s.id = t.stock_id
       WHERE t.user_id = $1
       ORDER BY t.executed_at ASC, t.id ASC`,
      [userId]
    ),
  ]);
  if (!uRes.rows[0]) throw new ApiError(404, 'User not found.');

  const holdings = pRes.rows.map((h) => {
    const qty = Number(h.quantity);
    const avg = Number(h.average_buy_price);
    const current = Number(h.current_price);
    const investedValue = Number((qty * avg).toFixed(2));
    const currentValue = Number((qty * current).toFixed(2));
    const pnl = Number((currentValue - investedValue).toFixed(2));
    const pnlPercent = investedValue > 0 ? Number(((pnl / investedValue) * 100).toFixed(2)) : 0;
    return {
      stockId: h.stock_id,
      symbol: h.symbol,
      name: h.name,
      currency: h.currency || 'INR',
      quantity: qty,
      averageBuyPrice: avg,
      currentPrice: current,
      investedValue,
      currentValue,
      pnl,
      pnlPercent,
    };
  });

  const stockPriceMap = new Map();
  for (const h of holdings) {
    stockPriceMap.set(h.stockId, { currentPrice: h.currentPrice, currency: h.currency });
  }
  for (const row of tRes.rows) {
    if (!stockPriceMap.has(row.stock_id) && row.stock_current_price !== null && row.stock_current_price !== undefined) {
      stockPriceMap.set(row.stock_id, {
        currentPrice: Number(row.stock_current_price),
        currency: row.stock_currency || 'INR',
      });
    }
  }

  const { txPnlById, stockPnl, summary } = computeUserPnl({
    transactionsAsc: tRes.rows,
    holdings,
    stockPriceMap,
  });

  const transactions = [...tRes.rows]
    .reverse()
    .slice(0, 100)
    .map((row) => mapTransaction(row, txPnlById.get(row.id)));

  res.json({
    success: true,
    data: {
      user: mapUser(uRes.rows[0]),
      wallet: { balance: Number(wRes.rows[0]?.balance || 0), currency: 'INR' },
      portfolio: holdings,
      stockPnl,
      summary,
      transactions,
    },
  });
});

export const toggleAdminUserStatus = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM users WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'User not found.');
  const u = existing.rows[0];
  const nextStatus = req.body?.status === 'active' || req.body?.status === 'inactive'
    ? req.body.status
    : u.status === 'active' ? 'inactive' : 'active';

  // Increment token_version to immediately revoke all active sessions
  const r = await query(
    'UPDATE users SET status = $1, token_version = token_version + 1, updated_at = NOW() WHERE id = $2 RETURNING *',
    [nextStatus, u.id]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'STATUS_CHANGE',
    entityType: 'user',
    entityId: u.id,
    description: `Admin ${nextStatus === 'inactive' ? 'suspended' : 'reactivated'} user ${u.email} and revoked active sessions.`,
  });

  res.json({
    success: true,
    message: `User ${nextStatus === 'active' ? 'reactivated' : 'suspended (active sessions revoked)'}.`,
    data: mapUser(r.rows[0]),
  });
});

export const adjustUserWallet = asyncHandler(async (req, res) => {
  const userId = req.params.id;
  const amount = Number(req.body?.amount);
  const mode = req.body?.mode === 'debit' ? 'debit' : 'credit';
  const reason = sanitizeString(req.body?.reason || '', 250);

  if (!isValidUuid(userId)) throw new ApiError(400, 'Invalid user ID.');
  if (!Number.isFinite(amount) || amount <= 0) throw new ApiError(400, 'Adjustment amount must be greater than zero.');
  if (reason.length < 4) throw new ApiError(400, 'A reason (min 4 characters) is required for audit logging.');

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const uRes = await client.query('SELECT id, email, name FROM users WHERE id = $1 LIMIT 1', [userId]);
    if (!uRes.rows[0]) throw new ApiError(404, 'User not found.');
    await client.query(`INSERT INTO wallets (user_id, balance, currency) VALUES ($1, 1000000.00, 'INR') ON CONFLICT (user_id) DO NOTHING`, [userId]);
    const wRes = await client.query('SELECT * FROM wallets WHERE user_id = $1 FOR UPDATE', [userId]);
    const prevBal = Number(wRes.rows[0].balance);
    const nextBal = mode === 'debit' ? Number((prevBal - amount).toFixed(2)) : Number((prevBal + amount).toFixed(2));
    if (nextBal < 0) throw new ApiError(400, 'Debit would make wallet balance negative.');

    await client.query('UPDATE wallets SET balance = $1, updated_at = NOW() WHERE user_id = $2', [nextBal, userId]);
    await client.query(
      `INSERT INTO activity_logs (broker_name, broker_email, action, entity_type, entity_id, description, metadata)
       VALUES ($1,$2,'UPDATE','wallet',$3,$4,$5::jsonb)`,
      [
        req.user.name,
        req.user.email,
        userId,
        `Admin ${mode}ed ₹${amount} ${mode === 'debit' ? 'from' : 'to'} ${uRes.rows[0].email}. Reason: ${reason}`,
        JSON.stringify({ mode, amount, prevBal, nextBal, reason }),
      ]
    );
    await client.query('COMMIT');
    res.json({ success: true, message: `Wallet updated to ₹${nextBal.toLocaleString('en-IN')}.`, balance: nextBal });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

export const listAdminBrokers = asyncHandler(async (_req, res) => {
  const r = await query(`
    SELECT b.*,
           (SELECT COUNT(*)::int FROM broker_assignments ba WHERE ba.broker_id = b.id) AS assigned_count,
           (SELECT COUNT(*)::int FROM transactions t WHERE t.broker_id = b.id) AS trade_count,
           (SELECT COALESCE(SUM(t.total_amount),0)::double precision FROM transactions t WHERE t.broker_id = b.id) AS trade_volume
    FROM brokers b ORDER BY b.is_primary DESC, b.created_at DESC
  `);
  res.json({
    success: true,
    data: r.rows.map((b) => ({
      ...mapBroker(b),
      assignedCount: b.assigned_count || 0,
      tradeCount: b.trade_count || 0,
      tradeVolume: Number(b.trade_volume || 0),
    })),
    availablePermissions: BROKER_PERMISSIONS,
    totalBrokers: r.rows.length,
    maxBrokers: MAX_BROKERS,
  });
});

export const createAdminBroker = asyncHandler(async (req, res) => {
  const name = sanitizeString(req.body?.name, 100);
  const email = sanitizeEmail(req.body?.email);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (name.length < 2) throw new ApiError(400, 'Broker name is required.');
  if (!validateEmail(email)) throw new ApiError(400, 'Valid email is required.');
  if (password.length < 8) throw new ApiError(400, 'Password must be at least 8 characters.');

  const countRes = await query('SELECT COUNT(*)::int AS cnt FROM brokers');
  if (countRes.rows[0].cnt >= MAX_BROKERS) {
    throw new ApiError(400, `Maximum broker limit reached. Only ${MAX_BROKERS} brokers are allowed.`);
  }

  const [b, u, a] = await Promise.all([
    query('SELECT id FROM brokers WHERE email = $1 LIMIT 1', [email]),
    query('SELECT id FROM users WHERE email = $1 LIMIT 1', [email]),
    query('SELECT id FROM admins WHERE email = $1 LIMIT 1', [email]),
  ]);
  if (b.rows.length || u.rows.length || a.rows.length) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const hash = await bcrypt.hash(password, 12);
  const r = await query(
    `INSERT INTO brokers (name, email, password_hash, license_number, department, phone, permissions, role, status, is_primary)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,'broker','active',FALSE) RETURNING *`,
    [
      name, email, hash,
      sanitizeString(req.body?.licenseNumber || '', 60),
      sanitizeString(req.body?.department || 'Trading Desk', 80),
      sanitizeString(req.body?.phone || '', 25),
      JSON.stringify(BROKER_PERMISSIONS),
    ]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'CREATE',
    entityType: 'broker',
    entityId: r.rows[0].id,
    description: `Admin created broker account ${email}.`,
  });

  res.status(201).json({ success: true, message: 'Broker account created.', data: mapBroker(r.rows[0]) });
});

export const toggleAdminBrokerStatus = asyncHandler(async (req, res) => {
  const existing = await query('SELECT * FROM brokers WHERE id = $1 LIMIT 1', [req.params.id]);
  if (!existing.rows[0]) throw new ApiError(404, 'Broker not found.');
  const b = existing.rows[0];
  const nextStatus = req.body?.status === 'active' || req.body?.status === 'inactive'
    ? req.body.status
    : b.status === 'active' ? 'inactive' : 'active';

  const r = await query(
    'UPDATE brokers SET status = $1, token_version = token_version + 1, updated_at = NOW() WHERE id = $2 RETURNING *',
    [nextStatus, b.id]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'STATUS_CHANGE',
    entityType: 'broker',
    entityId: b.id,
    description: `Admin ${nextStatus === 'inactive' ? 'suspended' : 'reactivated'} broker ${b.email} and revoked active sessions.`,
  });

  res.json({ success: true, message: `Broker ${nextStatus === 'active' ? 'reactivated' : 'suspended'}.`, data: mapBroker(r.rows[0]) });
});

export const listAssignments = asyncHandler(async (_req, res) => {
  const r = await query(`
    SELECT u.id AS user_id, u.name AS user_name, u.email AS user_email, u.status AS user_status,
           ba.broker_id, b.name AS broker_name, b.email AS broker_email, ba.notes, ba.updated_at
    FROM users u
    LEFT JOIN broker_assignments ba ON ba.user_id = u.id
    LEFT JOIN brokers b ON b.id = ba.broker_id
    ORDER BY u.name ASC
  `);
  res.json({ success: true, data: r.rows });
});

export const assignUserToBroker = asyncHandler(async (req, res) => {
  const userId = String(req.body?.userId || '');
  const brokerId = String(req.body?.brokerId || '');
  const notes = sanitizeString(req.body?.notes || '', 250);
  if (!isValidUuid(userId) || !isValidUuid(brokerId)) {
    throw new ApiError(400, 'Valid userId and brokerId are required.');
  }

  const [uRes, bRes] = await Promise.all([
    query('SELECT id, email FROM users WHERE id = $1 LIMIT 1', [userId]),
    query('SELECT id, email, name FROM brokers WHERE id = $1 LIMIT 1', [brokerId]),
  ]);
  if (!uRes.rows[0]) throw new ApiError(404, 'User not found.');
  if (!bRes.rows[0]) throw new ApiError(404, 'Broker not found.');

  await query(
    `INSERT INTO broker_assignments (user_id, broker_id, assigned_by, notes, assigned_at, updated_at)
     VALUES ($1,$2,$3,$4,NOW(),NOW())
     ON CONFLICT (user_id) DO UPDATE SET broker_id=$2, assigned_by=$3, notes=$4, updated_at=NOW()`,
    [userId, brokerId, req.user.id, notes]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'broker_assignment',
    entityId: userId,
    description: `Admin assigned user ${uRes.rows[0].email} to broker ${bRes.rows[0].name} (${bRes.rows[0].email}).`,
  });

  res.json({ success: true, message: `Assigned ${uRes.rows[0].email} to ${bRes.rows[0].name}.` });
});

export const listAdminTransactions = asyncHandler(async (req, res) => {
  const where = [];
  const params = [];

  if (req.query.userId && isValidUuid(String(req.query.userId))) { params.push(req.query.userId); where.push(`t.user_id = $${params.length}`); }
  if (req.query.brokerId && isValidUuid(String(req.query.brokerId))) { params.push(req.query.brokerId); where.push(`t.broker_id = $${params.length}`); }
  if (req.query.type === 'BUY' || req.query.type === 'SELL') { params.push(req.query.type); where.push(`t.type = $${params.length}`); }
  if (req.query.stock) { params.push(`%${sanitizeString(req.query.stock, 40)}%`); where.push(`(t.stock_symbol ILIKE $${params.length} OR t.stock_name ILIKE $${params.length})`); }
  if (req.query.from) { params.push(new Date(req.query.from)); where.push(`t.executed_at >= $${params.length}`); }
  if (req.query.to) {
    const end = new Date(req.query.to);
    end.setHours(23, 59, 59, 999);
    params.push(end);
    where.push(`t.executed_at <= $${params.length}`);
  }

  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const r = await query(
    `SELECT t.*, b.name AS broker_name, b.email AS broker_email, u.name AS user_name, u.email AS user_email,
            s.current_price AS stock_current_price, s.currency AS stock_currency
     FROM transactions t
     JOIN brokers b ON b.id = t.broker_id
     JOIN users u ON u.id = t.user_id
     LEFT JOIN stocks s ON s.id = t.stock_id
     ${clause}
     ORDER BY t.executed_at DESC, t.id DESC
     LIMIT 250`,
    params
  );

  const userIds = [...new Set(r.rows.map((row) => row.user_id))];
  let txPnlById = new Map();
  if (userIds.length > 0) {
    const allRes = await query(
      `SELECT t.*, s.current_price AS stock_current_price, s.currency AS stock_currency
       FROM transactions t
       LEFT JOIN stocks s ON s.id = t.stock_id
       WHERE t.user_id = ANY($1::uuid[])
       ORDER BY t.executed_at ASC, t.id ASC`,
      [userIds]
    );
    const stockPriceMap = new Map();
    for (const row of allRes.rows) {
      if (!stockPriceMap.has(row.stock_id) && row.stock_current_price !== null && row.stock_current_price !== undefined) {
        stockPriceMap.set(row.stock_id, {
          currentPrice: Number(row.stock_current_price),
          currency: row.stock_currency || 'INR',
        });
      }
    }
    txPnlById = computeMultiUserTxPnl(allRes.rows, stockPriceMap);
  }

  res.json({ success: true, data: r.rows.map((row) => mapTransaction(row, txPnlById.get(row.id))) });
});

export const getAdminPnlReport = asyncHandler(async (req, res) => {
  const report = await buildAdminPnlReport(req.query);
  res.json({ success: true, data: report });
});

export const exportAdminPnlReport = asyncHandler(async (req, res) => {
  const format = String(req.query.format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
  const section = ['transactions', 'stocks', 'users'].includes(String(req.query.section || '').toLowerCase())
    ? String(req.query.section).toLowerCase()
    : 'transactions';

  const report = await buildAdminPnlReport(req.query);
  const dateTag = new Date().toISOString().slice(0, 10);

  let brokerLabel = 'All Brokers';
  let userLabel = 'All Users';
  if (report.filters.brokerId) {
    const bRes = await query('SELECT name FROM brokers WHERE id = $1 LIMIT 1', [report.filters.brokerId]);
    if (bRes.rows[0]?.name) brokerLabel = bRes.rows[0].name;
  }
  if (report.filters.userId) {
    const uRes = await query('SELECT name FROM users WHERE id = $1 LIMIT 1', [report.filters.userId]);
    if (uRes.rows[0]?.name) userLabel = uRes.rows[0].name;
  }

  await logBrokerActivity({
    broker: req.user,
    action: 'EXPORT',
    entityType: 'pnl_report',
    entityId: `${format}:${section}`,
    description: `Admin exported ${section} Profit & Loss report as ${format.toUpperCase()} (${report.transactions.length} trade rows).`,
  });

  if (format === 'csv') {
    const csv = buildPnlCsv(report, section);
    const filename = `arthx-pnl-${section}-${dateTag}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(`\uFEFF${csv}`);
    return;
  }

  const buffer = await buildPnlWorkbookBuffer(report, {
    adminName: req.user?.name || req.user?.email || 'Admin',
    filters: {
      ...report.filters,
      brokerLabel,
      userLabel,
    },
  });
  const filename = `arthx-pnl-report-${dateTag}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(Buffer.from(buffer));
});

export const getTradingSchedule = asyncHandler(async (_req, res) => {
  const r = await query("SELECT * FROM trading_schedules WHERE key = 'default' LIMIT 1");
  const s = r.rows[0] || {
    trading_enabled: true,
    enforce_hours: true,
    open_time: '09:15',
    close_time: '15:30',
    trading_days: [1, 2, 3, 4, 5],
    timezone: 'Asia/Kolkata',
  };
  res.json({
    success: true,
    data: {
      tradingEnabled: Boolean(s.trading_enabled),
      enforceHours: Boolean(s.enforce_hours),
      openTime: s.open_time,
      closeTime: s.close_time,
      tradingDays: Array.isArray(s.trading_days) ? s.trading_days : [1, 2, 3, 4, 5],
      timezone: s.timezone || 'Asia/Kolkata',
      updatedAt: s.updated_at || null,
    },
  });
});

export const updateTradingSchedule = asyncHandler(async (req, res) => {
  const tradingEnabled = Boolean(req.body?.tradingEnabled);
  const enforceHours = Boolean(req.body?.enforceHours);
  const openTime = /^\d{2}:\d{2}$/.test(req.body?.openTime || '') ? req.body.openTime : '09:15';
  const closeTime = /^\d{2}:\d{2}$/.test(req.body?.closeTime || '') ? req.body.closeTime : '15:30';
  const tradingDays = Array.isArray(req.body?.tradingDays)
    ? req.body.tradingDays.map(Number).filter((d) => d >= 0 && d <= 6)
    : [1, 2, 3, 4, 5];
  const timezone = sanitizeString(req.body?.timezone || 'Asia/Kolkata', 60) || 'Asia/Kolkata';

  const r = await query(
    `INSERT INTO trading_schedules (key, trading_enabled, enforce_hours, open_time, close_time, trading_days, timezone, updated_by, updated_at)
     VALUES ('default',$1,$2,$3,$4,$5::jsonb,$6,$7,NOW())
     ON CONFLICT (key) DO UPDATE SET trading_enabled=$1, enforce_hours=$2, open_time=$3, close_time=$4,
     trading_days=$5::jsonb, timezone=$6, updated_by=$7, updated_at=NOW()
     RETURNING *`,
    [tradingEnabled, enforceHours, openTime, closeTime, JSON.stringify(tradingDays), timezone, req.user.id]
  );

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'trading_schedule',
    entityId: 'default',
    description: `Admin updated trading schedule: enabled=${tradingEnabled}, ${openTime}-${closeTime} (${timezone}).`,
  });

  const s = r.rows[0];
  res.json({
    success: true,
    message: 'Trading schedule updated successfully.',
    data: {
      tradingEnabled: s.trading_enabled,
      enforceHours: s.enforce_hours,
      openTime: s.open_time,
      closeTime: s.close_time,
      tradingDays: s.trading_days,
      timezone: s.timezone,
      updatedAt: s.updated_at,
    },
  });
});

export const getAdminAuditLogs = asyncHandler(async (req, res) => {
  const r = await query('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT 200');
  res.json({ success: true, data: r.rows.map(mapActivityLog) });
});

export const getFluctuationControl = asyncHandler(async (_req, res) => {
  const settings = await getFluctuationSettings({ forceRefresh: true });
  res.json({ success: true, data: settings });
});

export const updateFluctuationControl = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const enabled = typeof body.enabled === 'boolean' ? body.enabled : Boolean(body.enabled);
  const rawInterval = Number(body.tickIntervalSec);
  const rawStep = Number(body.maxStepPercent);
  const rawBand = Number(body.maxBandPercent);

  if (!Number.isFinite(rawInterval) || rawInterval < 2 || rawInterval > 300) {
    throw new ApiError(400, 'Fluctuation interval must be between 2 and 300 seconds.');
  }
  if (!Number.isFinite(rawStep) || rawStep < 0.01 || rawStep > 10) {
    throw new ApiError(400, 'Max change per tick must be between 0.01% and 10%.');
  }
  if (!Number.isFinite(rawBand) || rawBand < 0.1 || rawBand > 50) {
    throw new ApiError(400, 'Max effect range must be between 0.1% and 50%.');
  }
  if (rawBand < rawStep) {
    throw new ApiError(400, 'Max effect range (%) must be greater than or equal to max change per tick (%).');
  }

  const nextSettings = normalizeFluctuationSettings({
    enabled,
    tickIntervalSec: rawInterval,
    maxStepPercent: rawStep,
    maxBandPercent: rawBand,
    updatedAt: new Date().toISOString(),
    updatedByName: req.user.name || req.user.email || 'Admin',
  });

  const existing = await query("SELECT platform_settings FROM market_configs WHERE key = 'default' LIMIT 1");
  const currentPlatform = existing.rows[0]?.platform_settings && typeof existing.rows[0].platform_settings === 'object'
    ? { ...existing.rows[0].platform_settings }
    : {};
  currentPlatform.fluctuation = nextSettings;

  if (existing.rows[0]) {
    await query(
      `UPDATE market_configs SET platform_settings = $1::jsonb, updated_at = NOW() WHERE key = 'default'`,
      [JSON.stringify(currentPlatform)]
    );
  } else {
    await query(
      `INSERT INTO market_configs (key, market_status, active_data_mode, default_currency, platform_settings)
       VALUES ('default', 'open', 'live', 'INR', $1::jsonb)`,
      [JSON.stringify(currentPlatform)]
    );
  }

  applyFluctuationSettings(nextSettings);

  await logBrokerActivity({
    broker: req.user,
    action: 'UPDATE',
    entityType: 'price_fluctuation',
    entityId: 'default',
    description: `Admin updated price fluctuation: enabled=${nextSettings.enabled}, every ${nextSettings.tickIntervalSec}s, maxStep=±${nextSettings.maxStepPercent}%, maxBand=±${nextSettings.maxBandPercent}%.`,
    metadata: nextSettings,
  });

  res.json({
    success: true,
    message: nextSettings.enabled
      ? `Price fluctuation updated: every ${nextSettings.tickIntervalSec}s, ±${nextSettings.maxStepPercent}% per tick, ±${nextSettings.maxBandPercent}% max range.`
      : 'Live price fluctuation paused.',
    data: nextSettings,
  });
});
