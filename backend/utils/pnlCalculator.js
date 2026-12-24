const round2 = (value) => Number((Number(value) || 0).toFixed(2));

/**
 * Computes realized P&L (weighted average cost), unrealized P&L (mark-to-market),
 * per-stock P&L breakdown, and enriched transaction records from chronological
 * transaction rows.
 *
 * Respects persisted realized_pnl / cost_basis / average_buy_price columns on
 * SELL transactions when present, and falls back to replaying prior BUY trades
 * so historical transactions created before P&L columns existed are accurate too.
 */
export function computeUserPnl({ transactionsAsc = [], holdings = [], stockPriceMap = new Map() }) {
  const states = new Map();

  const ensureState = (row) => {
    const key = row.stock_id;
    if (!states.has(key)) {
      states.set(key, {
        stockId: key,
        symbol: row.stock_symbol,
        name: row.stock_name,
        qty: 0,
        avgPrice: 0,
        boughtQty: 0,
        totalBoughtAmount: 0,
        soldQty: 0,
        totalSoldAmount: 0,
        totalCostBasisSold: 0,
        realizedPnl: 0,
        buyCount: 0,
        sellCount: 0,
        winningSells: 0,
        losingSells: 0,
        breakEvenSells: 0,
      });
    }
    return states.get(key);
  };

  const txPnlById = new Map();

  for (const row of transactionsAsc) {
    if (row.status !== 'completed') continue;

    const state = ensureState(row);
    const qty = Number(row.quantity) || 0;
    const execPrice = Number(row.execution_price) || 0;
    const totalAmount = Number(row.total_amount) || round2(execPrice * qty);
    const liveInfo = stockPriceMap.get(row.stock_id);
    const currentPrice = liveInfo ? Number(liveInfo.currentPrice) : null;
    const currency = liveInfo?.currency || 'INR';

    if (row.type === 'BUY') {
      const nextQty = state.qty + qty;
      const nextAvg = nextQty > 0 ? round2((state.qty * state.avgPrice + totalAmount) / nextQty) : 0;
      state.qty = nextQty;
      state.avgPrice = nextAvg;
      state.boughtQty += qty;
      state.totalBoughtAmount = round2(state.totalBoughtAmount + totalAmount);
      state.buyCount += 1;

      const hasStoredAvg = row.average_buy_price !== null && row.average_buy_price !== undefined;
      const liveValue = currentPrice !== null ? round2(currentPrice * qty) : null;
      const unrealizedPnl = liveValue !== null ? round2(liveValue - totalAmount) : null;
      const unrealizedPnlPercent =
        unrealizedPnl !== null && totalAmount > 0 ? round2((unrealizedPnl / totalAmount) * 100) : null;

      txPnlById.set(row.id, {
        averageBuyPrice: hasStoredAvg ? Number(row.average_buy_price) : nextAvg,
        costBasis: totalAmount,
        realizedPnl: null,
        realizedPnlPercent: null,
        currentPrice,
        currency,
        currentValue: liveValue,
        unrealizedPnl,
        unrealizedPnlPercent,
      });
    } else if (row.type === 'SELL') {
      const hasStoredAvg = row.average_buy_price !== null && row.average_buy_price !== undefined;
      const hasStoredCost = row.cost_basis !== null && row.cost_basis !== undefined;
      const hasStoredPnl = row.realized_pnl !== null && row.realized_pnl !== undefined;
      const hasStoredPct = row.realized_pnl_percent !== null && row.realized_pnl_percent !== undefined;

      const costAvg = hasStoredAvg ? Number(row.average_buy_price) : state.avgPrice;
      const costBasis = hasStoredCost ? Number(row.cost_basis) : round2(costAvg * qty);
      const realizedPnl = hasStoredPnl ? Number(row.realized_pnl) : round2(totalAmount - costBasis);
      const realizedPnlPercent = hasStoredPct
        ? Number(row.realized_pnl_percent)
        : costBasis > 0
        ? round2((realizedPnl / costBasis) * 100)
        : 0;

      state.qty = Math.max(0, state.qty - qty);
      if (state.qty === 0) state.avgPrice = 0;

      state.soldQty += qty;
      state.totalSoldAmount = round2(state.totalSoldAmount + totalAmount);
      state.totalCostBasisSold = round2(state.totalCostBasisSold + costBasis);
      state.realizedPnl = round2(state.realizedPnl + realizedPnl);
      state.sellCount += 1;

      if (realizedPnl > 0) state.winningSells += 1;
      else if (realizedPnl < 0) state.losingSells += 1;
      else state.breakEvenSells += 1;

      txPnlById.set(row.id, {
        averageBuyPrice: round2(costAvg),
        costBasis: round2(costBasis),
        realizedPnl: round2(realizedPnl),
        realizedPnlPercent: round2(realizedPnlPercent),
        currentPrice,
        currency,
        currentValue: null,
        unrealizedPnl: null,
        unrealizedPnlPercent: null,
      });
    }
  }

  // Merge per-stock realized P&L with current open holdings (unrealized P&L)
  const holdingsByStock = new Map(holdings.map((h) => [h.stockId, h]));
  const allStockIds = new Set([...states.keys(), ...holdingsByStock.keys()]);

  const stockPnl = [];
  let totalRealizedPnl = 0;
  let totalCostBasisSold = 0;
  let totalBoughtAmount = 0;
  let totalSoldAmount = 0;
  let buyCount = 0;
  let sellCount = 0;
  let winningSells = 0;
  let losingSells = 0;
  let breakEvenSells = 0;

  for (const stockId of allStockIds) {
    const st = states.get(stockId);
    const holding = holdingsByStock.get(stockId);
    const liveInfo = stockPriceMap.get(stockId);

    const currentQty = holding ? Number(holding.quantity) : 0;
    const currentPrice = holding ? Number(holding.currentPrice) : liveInfo ? Number(liveInfo.currentPrice) : 0;
    const currency = holding?.currency || liveInfo?.currency || 'INR';
    const investedValue = holding ? Number(holding.investedValue) : 0;
    const currentValue = holding ? Number(holding.currentValue) : 0;
    const unrealizedPnl = holding ? Number(holding.pnl) : 0;
    const unrealizedPnlPercent = holding ? Number(holding.pnlPercent) : 0;

    const realizedPnl = st ? st.realizedPnl : 0;
    const costBasisSold = st ? st.totalCostBasisSold : 0;
    const realizedPnlPercent = costBasisSold > 0 ? round2((realizedPnl / costBasisSold) * 100) : 0;

    const stockTotalPnl = round2(realizedPnl + unrealizedPnl);
    const stockCapitalBasis = round2(costBasisSold + investedValue);
    const stockTotalPnlPercent = stockCapitalBasis > 0 ? round2((stockTotalPnl / stockCapitalBasis) * 100) : 0;

    const avgBuyPrice = holding
      ? Number(holding.averageBuyPrice)
      : st && st.boughtQty > 0
      ? round2(st.totalBoughtAmount / st.boughtQty)
      : 0;
    const avgSellPrice = st && st.soldQty > 0 ? round2(st.totalSoldAmount / st.soldQty) : 0;

    totalRealizedPnl = round2(totalRealizedPnl + realizedPnl);
    totalCostBasisSold = round2(totalCostBasisSold + costBasisSold);
    totalBoughtAmount = round2(totalBoughtAmount + (st?.totalBoughtAmount || 0));
    totalSoldAmount = round2(totalSoldAmount + (st?.totalSoldAmount || 0));
    buyCount += st?.buyCount || 0;
    sellCount += st?.sellCount || 0;
    winningSells += st?.winningSells || 0;
    losingSells += st?.losingSells || 0;
    breakEvenSells += st?.breakEvenSells || 0;

    stockPnl.push({
      stockId,
      symbol: holding?.symbol || st?.symbol || '',
      name: holding?.name || st?.name || '',
      currency,
      status: currentQty > 0 ? 'OPEN' : 'CLOSED',
      boughtQty: st?.boughtQty || 0,
      soldQty: st?.soldQty || 0,
      currentQty,
      avgBuyPrice,
      avgSellPrice,
      currentPrice,
      totalBoughtAmount: st?.totalBoughtAmount || 0,
      totalSoldAmount: st?.totalSoldAmount || 0,
      costBasisSold,
      investedValue,
      currentValue,
      realizedPnl,
      realizedPnlPercent,
      unrealizedPnl,
      unrealizedPnlPercent,
      totalPnl: stockTotalPnl,
      totalPnlPercent: stockTotalPnlPercent,
      buyCount: st?.buyCount || 0,
      sellCount: st?.sellCount || 0,
    });
  }

  stockPnl.sort((a, b) => Math.abs(b.totalPnl) - Math.abs(a.totalPnl) || a.symbol.localeCompare(b.symbol));

  const investedTotal = round2(holdings.reduce((sum, h) => sum + h.investedValue, 0));
  const currentTotal = round2(holdings.reduce((sum, h) => sum + h.currentValue, 0));
  const unrealizedTotal = round2(currentTotal - investedTotal);
  const unrealizedPercent = investedTotal > 0 ? round2((unrealizedTotal / investedTotal) * 100) : 0;
  const realizedPercent = totalCostBasisSold > 0 ? round2((totalRealizedPnl / totalCostBasisSold) * 100) : 0;
  const netTotalPnl = round2(totalRealizedPnl + unrealizedTotal);
  const totalCapitalBasis = round2(totalCostBasisSold + investedTotal);
  const netTotalPnlPercent = totalCapitalBasis > 0 ? round2((netTotalPnl / totalCapitalBasis) * 100) : 0;
  const winRate = sellCount > 0 ? round2((winningSells / sellCount) * 100) : 0;

  return {
    txPnlById,
    stockPnl,
    summary: {
      investedValue: investedTotal,
      currentValue: currentTotal,
      unrealizedPnl: unrealizedTotal,
      unrealizedPnlPercent: unrealizedPercent,
      realizedPnl: totalRealizedPnl,
      realizedPnlPercent: realizedPercent,
      totalCostBasisSold,
      totalCapitalBasis,
      totalPnl: netTotalPnl,
      totalPnlPercent: netTotalPnlPercent,
      totalBoughtAmount,
      totalSoldAmount,
      buyCount,
      sellCount,
      totalTrades: buyCount + sellCount,
      winningSells,
      losingSells,
      breakEvenSells,
      winRate,
      holdingsCount: holdings.length,
    },
  };
}

/**
 * Enriches an array of transaction rows (possibly spanning multiple users, e.g.
 * broker or admin views) by computing missing realized P&L fields per user.
 */
export function computeMultiUserTxPnl(allUserTransactionsAsc = [], stockPriceMap = new Map()) {
  const byUser = new Map();
  for (const row of allUserTransactionsAsc) {
    if (!byUser.has(row.user_id)) byUser.set(row.user_id, []);
    byUser.get(row.user_id).push(row);
  }
  const merged = new Map();
  for (const rows of byUser.values()) {
    const { txPnlById } = computeUserPnl({ transactionsAsc: rows, holdings: [], stockPriceMap });
    for (const [id, data] of txPnlById.entries()) {
      merged.set(id, data);
    }
  }
  return merged;
}

/**
 * Computes per-user P&L summary map for user list tables (Admin / Broker views).
 * Avoids N+1 queries by accepting pre-fetched chronological transactions and
 * open portfolio rows joined with current stock prices.
 */
export function computeUsersPnlSummaryMap(userIds = [], transactionsAsc = [], holdingsRows = []) {
  const txByUser = new Map();
  for (const row of transactionsAsc) {
    if (!txByUser.has(row.user_id)) txByUser.set(row.user_id, []);
    txByUser.get(row.user_id).push(row);
  }

  const holdingsByUser = new Map();
  for (const h of holdingsRows) {
    const qty = Number(h.quantity) || 0;
    const avg = Number(h.average_buy_price) || 0;
    const current = Number(h.current_price) || 0;
    const investedValue = round2(qty * avg);
    const currentValue = round2(qty * current);
    const pnl = round2(currentValue - investedValue);
    const pnlPercent = investedValue > 0 ? round2((pnl / investedValue) * 100) : 0;
    if (!holdingsByUser.has(h.user_id)) holdingsByUser.set(h.user_id, []);
    holdingsByUser.get(h.user_id).push({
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
    });
  }

  const summaryByUser = new Map();
  for (const uid of userIds) {
    const uTx = txByUser.get(uid) || [];
    const uHoldings = holdingsByUser.get(uid) || [];
    const stockPriceMap = new Map();
    for (const h of uHoldings) {
      stockPriceMap.set(h.stockId, { currentPrice: h.currentPrice, currency: h.currency });
    }
    const { summary } = computeUserPnl({
      transactionsAsc: uTx,
      holdings: uHoldings,
      stockPriceMap,
    });
    summaryByUser.set(uid, summary);
  }

  return summaryByUser;
}
