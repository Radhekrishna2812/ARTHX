import crypto from 'crypto';
import { getPool, query } from '../config/db.js';
import { mapTransaction } from '../db/mappers.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';
import { isValidUuid, sanitizeString } from '../utils/sanitize.js';
import { computeUserPnl, computeMultiUserTxPnl } from '../utils/pnlCalculator.js';

function checkSchedule(schedule) {
  if (!schedule) return { allowed: true };
  if (!schedule.trading_enabled) {
    return { allowed: false, reason: 'Trading is currently disabled by the Admin.' };
  }
  if (!schedule.enforce_hours) return { allowed: true };

  const tz = schedule.timezone || 'Asia/Kolkata';
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const weekday = dayMap[parts.find((p) => p.type === 'weekday')?.value];
  const hh = parts.find((p) => p.type === 'hour')?.value || '00';
  const mm = parts.find((p) => p.type === 'minute')?.value || '00';
  const currentTime = `${hh}:${mm}`;

  const allowedDays = Array.isArray(schedule.trading_days) ? schedule.trading_days.map(Number) : [1, 2, 3, 4, 5];
  if (!allowedDays.includes(weekday)) {
    return { allowed: false, reason: 'Market is closed today according to the trading schedule.' };
  }
  if (currentTime < schedule.open_time || currentTime > schedule.close_time) {
    return {
      allowed: false,
      reason: `Trading is only allowed between ${schedule.open_time} and ${schedule.close_time} (${tz}). Current time: ${currentTime}.`,
    };
  }
  return { allowed: true };
}

async function getUserWalletAndPortfolio(userId) {
  await query(
    `INSERT INTO wallets (user_id, balance, currency) VALUES ($1, 1000000.00, 'INR')
     ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );

  const [wRes, pRes, assignRes, txRes] = await Promise.all([
    query('SELECT * FROM wallets WHERE user_id = $1 LIMIT 1', [userId]),
    query(
      `SELECT p.*, s.symbol, s.name, s.exchange, s.sector, s.currency, s.current_price, s.change_percent, s.data_source
       FROM portfolios p
       JOIN stocks s ON s.id = p.stock_id
       WHERE p.user_id = $1 AND p.quantity > 0
       ORDER BY s.symbol ASC`,
      [userId]
    ),
    query(
      `SELECT ba.broker_id, b.name AS broker_name, b.email AS broker_email, b.department AS broker_department
       FROM broker_assignments ba
       JOIN brokers b ON b.id = ba.broker_id
       WHERE ba.user_id = $1 LIMIT 1`,
      [userId]
    ),
    query(
      `SELECT t.*, s.current_price AS stock_current_price, s.currency AS stock_currency
       FROM transactions t
       LEFT JOIN stocks s ON s.id = t.stock_id
       WHERE t.user_id = $1
       ORDER BY t.executed_at ASC, t.id ASC`,
      [userId]
    ),
  ]);

  const holdings = pRes.rows.map((h) => {
    const qty = Number(h.quantity);
    const avg = Number(h.average_buy_price);
    const current = Number(h.current_price);
    const investedValue = Number((qty * avg).toFixed(2));
    const currentValue = Number((qty * current).toFixed(2));
    const pnl = Number((currentValue - investedValue).toFixed(2));
    const pnlPercent = investedValue > 0 ? Number(((pnl / investedValue) * 100).toFixed(2)) : 0;
    return {
      id: h.id,
      stockId: h.stock_id,
      symbol: h.symbol,
      name: h.name,
      exchange: h.exchange,
      sector: h.sector,
      currency: h.currency,
      quantity: qty,
      averageBuyPrice: avg,
      currentPrice: current,
      investedValue,
      currentValue,
      pnl,
      pnlPercent,
      changePercent: Number(h.change_percent || 0),
      dataSource: h.data_source,
      updatedAt: h.updated_at,
    };
  });

  const stockPriceMap = new Map();
  for (const h of holdings) {
    stockPriceMap.set(h.stockId, { currentPrice: h.currentPrice, currency: h.currency });
  }
  for (const row of txRes.rows) {
    if (!stockPriceMap.has(row.stock_id) && row.stock_current_price !== null && row.stock_current_price !== undefined) {
      stockPriceMap.set(row.stock_id, {
        currentPrice: Number(row.stock_current_price),
        currency: row.stock_currency || 'INR',
      });
    }
  }

  const { summary, stockPnl } = computeUserPnl({
    transactionsAsc: txRes.rows,
    holdings,
    stockPriceMap,
  });

  const wallet = wRes.rows[0];

  return {
    wallet: {
      balance: Number(wallet?.balance ?? 1000000),
      currency: wallet?.currency || 'INR',
      updatedAt: wallet?.updated_at,
    },
    portfolio: holdings,
    stockPnl,
    summary,
    assignedBroker: assignRes.rows[0]
      ? {
          id: assignRes.rows[0].broker_id,
          name: assignRes.rows[0].broker_name,
          email: assignRes.rows[0].broker_email,
          department: assignRes.rows[0].broker_department,
        }
      : null,
  };
}

// USER (Read-Only) endpoints
export const getMyWallet = asyncHandler(async (req, res) => {
  const snapshot = await getUserWalletAndPortfolio(req.user.id);
  res.json({ success: true, data: snapshot });
});

export const getMyPortfolio = asyncHandler(async (req, res) => {
  const snapshot = await getUserWalletAndPortfolio(req.user.id);
  res.json({
    success: true,
    data: snapshot.portfolio,
    stockPnl: snapshot.stockPnl,
    summary: snapshot.summary,
    wallet: snapshot.wallet,
  });
});

export const getMyHistory = asyncHandler(async (req, res) => {
  const [txRes, pRes] = await Promise.all([
    query(
      `SELECT t.*, b.name AS broker_name, b.email AS broker_email, u.name AS user_name, u.email AS user_email,
              s.current_price AS stock_current_price, s.currency AS stock_currency
       FROM transactions t
       JOIN brokers b ON b.id = t.broker_id
       JOIN users u ON u.id = t.user_id
       LEFT JOIN stocks s ON s.id = t.stock_id
       WHERE t.user_id = $1
       ORDER BY t.executed_at ASC, t.id ASC`,
      [req.user.id]
    ),
    query(
      `SELECT p.*, s.symbol, s.name, s.currency, s.current_price
       FROM portfolios p
       JOIN stocks s ON s.id = p.stock_id
       WHERE p.user_id = $1 AND p.quantity > 0`,
      [req.user.id]
    ),
  ]);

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
      currency: h.currency,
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
  for (const row of txRes.rows) {
    if (!stockPriceMap.has(row.stock_id) && row.stock_current_price !== null && row.stock_current_price !== undefined) {
      stockPriceMap.set(row.stock_id, {
        currentPrice: Number(row.stock_current_price),
        currency: row.stock_currency || 'INR',
      });
    }
  }

  const { txPnlById, stockPnl, summary } = computeUserPnl({
    transactionsAsc: txRes.rows,
    holdings,
    stockPriceMap,
  });

  // Return newest first, capped at 200
  const history = [...txRes.rows]
    .reverse()
    .slice(0, 200)
    .map((row) => mapTransaction(row, txPnlById.get(row.id)));

  res.json({ success: true, data: history, stockPnl, summary });
});

// BROKER endpoints (strictly scoped to assigned users)
export const getAssignedUsers = asyncHandler(async (req, res) => {
  const params = [req.user.id];
  let searchSql = '';
  if (req.query.search) {
    params.push(`%${sanitizeString(req.query.search, 100)}%`);
    searchSql = `AND (u.name ILIKE $2 OR u.email ILIKE $2)`;
  }

  const r = await query(
    `SELECT u.id, u.name, u.email, u.status, u.country, u.phone,
            COALESCE(w.balance, 1000000.00)::double precision AS wallet_balance,
            (SELECT COUNT(*)::int FROM portfolios p WHERE p.user_id = u.id AND p.quantity > 0) AS holdings_count,
            (SELECT COUNT(*)::int FROM transactions t WHERE t.user_id = u.id AND t.broker_id = $1) AS trade_count,
            ba.assigned_at
     FROM broker_assignments ba
     JOIN users u ON u.id = ba.user_id
     LEFT JOIN wallets w ON w.user_id = u.id
     WHERE ba.broker_id = $1 ${searchSql}
     ORDER BY u.name ASC`,
    params
  );

  res.json({
    success: true,
    data: r.rows.map((u) => ({
      id: u.id,
      _id: u.id,
      name: u.name,
      email: u.email,
      status: u.status,
      country: u.country,
      phone: u.phone,
      walletBalance: Number(u.wallet_balance || 0),
      holdingsCount: u.holdings_count || 0,
      tradeCount: u.trade_count || 0,
      assignedAt: u.assigned_at,
    })),
  });
});

export const getAssignedUserDetails = asyncHandler(async (req, res) => {
  const userId = req.params.userId;
  if (!isValidUuid(userId)) throw new ApiError(400, 'Invalid user identifier.');

  const assign = await query(
    'SELECT id FROM broker_assignments WHERE user_id = $1 AND broker_id = $2 LIMIT 1',
    [userId, req.user.id]
  );
  if (!assign.rows[0]) {
    throw new ApiError(403, 'Forbidden: this user is not assigned to you.');
  }

  const uRes = await query('SELECT id, name, email, status, country, phone FROM users WHERE id = $1 LIMIT 1', [userId]);
  if (!uRes.rows[0]) throw new ApiError(404, 'User not found.');

  const snapshot = await getUserWalletAndPortfolio(userId);
  res.json({ success: true, data: { user: uRes.rows[0], ...snapshot } });
});

export const getBrokerHistory = asyncHandler(async (req, res) => {
  const r = await query(
    `SELECT t.*, b.name AS broker_name, b.email AS broker_email, u.name AS user_name, u.email AS user_email,
            s.current_price AS stock_current_price, s.currency AS stock_currency
     FROM transactions t
     JOIN brokers b ON b.id = t.broker_id
     JOIN users u ON u.id = t.user_id
     LEFT JOIN stocks s ON s.id = t.stock_id
     WHERE t.broker_id = $1
     ORDER BY t.executed_at DESC, t.id DESC
     LIMIT 200`,
    [req.user.id]
  );

  // Backfill realized/unrealized P&L for any historical rows lacking stored P&L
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

  res.json({
    success: true,
    data: r.rows.map((row) => mapTransaction(row, txPnlById.get(row.id))),
  });
});

export const executeTrade = asyncHandler(async (req, res) => {
  const userId = String(req.body?.userId || '');
  const stockId = String(req.body?.stockId || '');
  const type = String(req.body?.type || '').toUpperCase();
  const quantity = Math.floor(Number(req.body?.quantity));
  const idempotencyKey = sanitizeString(req.body?.idempotencyKey || '', 100) || null;
  const note = sanitizeString(req.body?.note || '', 300);

  if (!isValidUuid(userId)) throw new ApiError(400, 'Please select a valid assigned user.');
  if (!isValidUuid(stockId)) throw new ApiError(400, 'Please select a valid stock.');
  if (type !== 'BUY' && type !== 'SELL') throw new ApiError(400, 'Transaction type must be BUY or SELL.');
  if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 1000000) {
    throw new ApiError(400, 'Quantity must be a positive whole number.');
  }

  // Enforce idempotency before opening write transaction
  if (idempotencyKey) {
    const dup = await query('SELECT id, transaction_code FROM transactions WHERE idempotency_key = $1 LIMIT 1', [idempotencyKey]);
    if (dup.rows[0]) {
      throw new ApiError(409, `Duplicate trade blocked. Already executed as ${dup.rows[0].transaction_code}.`);
    }
  }

  // Check trading schedule
  const schedRes = await query("SELECT * FROM trading_schedules WHERE key = 'default' LIMIT 1");
  const schedCheck = checkSchedule(schedRes.rows[0]);
  if (!schedCheck.allowed) {
    throw new ApiError(403, schedCheck.reason);
  }

  // Verify broker-user assignment BEFORE touching funds
  const assignRes = await query(
    'SELECT id FROM broker_assignments WHERE user_id = $1 AND broker_id = $2 LIMIT 1',
    [userId, req.user.id]
  );
  if (!assignRes.rows[0]) {
    throw new ApiError(403, 'Forbidden: you can only execute trades for users assigned to you.');
  }

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    // Lock user account and verify active
    const userRes = await client.query('SELECT id, name, email, status FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const userRow = userRes.rows[0];
    if (!userRow || userRow.status !== 'active') {
      throw new ApiError(403, 'Selected user account is suspended or unavailable.');
    }

    // Ensure & lock wallet row
    await client.query(
      `INSERT INTO wallets (user_id, balance, currency) VALUES ($1, 1000000.00, 'INR') ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );
    const walletRes = await client.query('SELECT * FROM wallets WHERE user_id = $1 FOR UPDATE', [userId]);
    const wallet = walletRes.rows[0];
    const currentBalance = Number(wallet.balance);

    // Fetch authoritative execution price STRICTLY from server stocks table
    const stockRes = await client.query('SELECT * FROM stocks WHERE id = $1 FOR UPDATE', [stockId]);
    const stock = stockRes.rows[0];
    if (!stock || stock.listing_status !== 'active') {
      throw new ApiError(400, 'Selected stock is not available for trading.');
    }

    const executionPrice = Number(stock.current_price);
    if (!Number.isFinite(executionPrice) || executionPrice <= 0) {
      throw new ApiError(400, 'Selected stock has no valid market price.');
    }
    const totalAmount = Number((executionPrice * quantity).toFixed(2));

    let nextBalance = currentBalance;
    let txAvgBuyPrice = null;
    let txCostBasis = null;
    let txRealizedPnl = null;
    let txRealizedPnlPercent = null;

    if (type === 'BUY') {
      if (currentBalance < totalAmount) {
        throw new ApiError(
          400,
          `Insufficient virtual wallet funds. Available: ₹${currentBalance.toLocaleString('en-IN')}, Required: ₹${totalAmount.toLocaleString('en-IN')}.`
        );
      }
      nextBalance = Number((currentBalance - totalAmount).toFixed(2));
      await client.query('UPDATE wallets SET balance = $1, updated_at = NOW() WHERE user_id = $2', [nextBalance, userId]);

      // Upsert portfolio with weighted average buy price
      const pRes = await client.query(
        'SELECT * FROM portfolios WHERE user_id = $1 AND stock_id = $2 FOR UPDATE',
        [userId, stockId]
      );
      if (!pRes.rows[0]) {
        txAvgBuyPrice = executionPrice;
        await client.query(
          'INSERT INTO portfolios (user_id, stock_id, quantity, average_buy_price) VALUES ($1, $2, $3, $4)',
          [userId, stockId, quantity, executionPrice]
        );
      } else {
        const oldQty = Number(pRes.rows[0].quantity);
        const oldAvg = Number(pRes.rows[0].average_buy_price);
        const newQty = oldQty + quantity;
        const newAvg = Number((((oldQty * oldAvg) + totalAmount) / newQty).toFixed(2));
        txAvgBuyPrice = newAvg;
        await client.query(
          'UPDATE portfolios SET quantity = $1, average_buy_price = $2, updated_at = NOW() WHERE id = $3',
          [newQty, newAvg, pRes.rows[0].id]
        );
      }
      txCostBasis = totalAmount;
    } else {
      // SELL — validate portfolio quantity
      const pRes = await client.query(
        'SELECT * FROM portfolios WHERE user_id = $1 AND stock_id = $2 FOR UPDATE',
        [userId, stockId]
      );
      const ownedQty = Number(pRes.rows[0]?.quantity || 0);
      if (ownedQty < quantity) {
        throw new ApiError(400, `Insufficient shares in user portfolio. Available: ${ownedQty}, Requested: ${quantity}.`);
      }

      const avgBuyPrice = Number(pRes.rows[0].average_buy_price);
      txAvgBuyPrice = avgBuyPrice;
      txCostBasis = Number((avgBuyPrice * quantity).toFixed(2));
      txRealizedPnl = Number((totalAmount - txCostBasis).toFixed(2));
      txRealizedPnlPercent = txCostBasis > 0 ? Number(((txRealizedPnl / txCostBasis) * 100).toFixed(2)) : 0;

      const remaining = ownedQty - quantity;
      if (remaining === 0) {
        await client.query('DELETE FROM portfolios WHERE id = $1', [pRes.rows[0].id]);
      } else {
        await client.query('UPDATE portfolios SET quantity = $1, updated_at = NOW() WHERE id = $2', [
          remaining,
          pRes.rows[0].id,
        ]);
      }

      nextBalance = Number((currentBalance + totalAmount).toFixed(2));
      await client.query('UPDATE wallets SET balance = $1, updated_at = NOW() WHERE user_id = $2', [nextBalance, userId]);
    }

    const txCode = `ATX-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const txRes = await client.query(
      `INSERT INTO transactions (
         transaction_code, idempotency_key, user_id, broker_id, stock_id, stock_symbol, stock_name,
         type, quantity, execution_price, total_amount,
         average_buy_price, cost_basis, realized_pnl, realized_pnl_percent,
         status, note, executed_at
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'completed',$16,NOW())
       RETURNING *`,
      [
        txCode, idempotencyKey, userId, req.user.id, stock.id, stock.symbol, stock.name,
        type, quantity, executionPrice, totalAmount,
        txAvgBuyPrice, txCostBasis, txRealizedPnl, txRealizedPnlPercent,
        note,
      ]
    );

    const pnlLogSuffix =
      type === 'SELL'
        ? ` Realized P&L: ${txRealizedPnl >= 0 ? '+' : ''}₹${txRealizedPnl} (${txRealizedPnlPercent >= 0 ? '+' : ''}${txRealizedPnlPercent}%).`
        : '';

    // Atomic audit log inside same transaction
    await client.query(
      `INSERT INTO activity_logs (broker_id, broker_name, broker_email, action, entity_type, entity_id, description, metadata)
       VALUES ($1,$2,$3,'CREATE','trade',$4,$5,$6::jsonb)`,
      [
        req.user.id,
        req.user.name,
        req.user.email,
        txRes.rows[0].id,
        `Executed ${type} ${quantity} ${stock.symbol} @ ₹${executionPrice} (₹${totalAmount}) for user ${userRow.email}.${pnlLogSuffix}`,
        JSON.stringify({
          txCode,
          type,
          symbol: stock.symbol,
          quantity,
          executionPrice,
          totalAmount,
          averageBuyPrice: txAvgBuyPrice,
          costBasis: txCostBasis,
          realizedPnl: txRealizedPnl,
          realizedPnlPercent: txRealizedPnlPercent,
          userId,
        }),
      ]
    );

    await client.query('COMMIT');

    const tx = mapTransaction({
      ...txRes.rows[0],
      broker_name: req.user.name,
      broker_email: req.user.email,
      user_name: userRow.name,
      user_email: userRow.email,
    });

    const pnlMsgSuffix =
      type === 'SELL'
        ? ` ${txRealizedPnl >= 0 ? 'Profit' : 'Loss'}: ${txRealizedPnl >= 0 ? '+' : '-'}₹${Math.abs(txRealizedPnl).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${txRealizedPnlPercent >= 0 ? '+' : ''}${txRealizedPnlPercent.toFixed(2)}%).`
        : '';

    res.status(201).json({
      success: true,
      message: `${type} executed successfully for ${userRow.name} (${txCode}).${pnlMsgSuffix}`,
      data: tx,
      walletBalance: nextBalance,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});
