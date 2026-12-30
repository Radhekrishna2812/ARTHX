import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, Search, Wallet, Briefcase, CheckCircle2, History } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import Modal from '../../components/common/Modal.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatCurrency, formatSignedCurrency, formatPercent, formatDateTime } from '../../utils/formatters.js';
import { notifyStockDataChanged, useLiveSync } from '../../utils/liveSync.js';

export default function ExecuteTradePage({ initialType }) {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const paramType = String(searchParams.get('type') || '').toUpperCase();
  const resolvedType =
    initialType === 'BUY' || initialType === 'SELL'
      ? initialType
      : paramType === 'BUY' || paramType === 'SELL'
      ? paramType
      : 'BUY';
  const paramUserId = searchParams.get('userId') || '';

  const [users, setUsers] = useState([]);
  const [stocks, setStocks] = useState([]);
  const [brokerHistory, setBrokerHistory] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(paramUserId);
  const [userDetail, setUserDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tradeType, setTradeType] = useState(resolvedType);
  const [stockId, setStockId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [executing, setExecuting] = useState(false);

  useEffect(() => {
    setTradeType(resolvedType);
    setStockId('');
  }, [resolvedType]);

  const loadBase = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const [uRes, sRes, hRes] = await Promise.all([
        apiRequest('/trading/assigned-users'),
        apiRequest('/stocks?listingStatus=active&limit=200'),
        apiRequest('/trading/broker-history'),
      ]);
      const loadedUsers = uRes.data || [];
      setUsers(loadedUsers);
      setStocks(sRes.data || []);
      setBrokerHistory(hRes.data || []);
      setSelectedUserId((prev) => {
        if (!silent && paramUserId && loadedUsers.some((u) => u.id === paramUserId)) return paramUserId;
        if (prev && loadedUsers.some((u) => u.id === prev)) return prev;
        return loadedUsers[0]?.id || '';
      });
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadBase();
  }, []);

  const loadUserDetail = async (uid, { silent = false } = {}) => {
    if (!uid) {
      setUserDetail(null);
      return;
    }
    try {
      const res = await apiRequest(`/trading/assigned-users/${uid}`);
      setUserDetail(res.data);
    } catch (err) {
      if (!silent) toast.error(err.message);
    }
  };

  useEffect(() => {
    loadUserDetail(selectedUserId);
    setStockId('');
    setQuantity(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUserId]);

  useLiveSync(
    () => Promise.all([loadBase({ silent: true }), selectedUserId ? loadUserDetail(selectedUserId, { silent: true }) : Promise.resolve()]),
    { intervalMs: 5000, enabled: !executing }
  );

  const filteredUsers = users.filter((u) =>
    u.name.toLowerCase().includes(search.toLowerCase())
  );

  const portfolioOptions = userDetail?.portfolio || [];
  const activeStock =
    tradeType === 'BUY'
      ? stocks.find((s) => s._id === stockId)
      : portfolioOptions.find((h) => h.stockId === stockId);

  const qtyNum = Math.max(0, Math.floor(Number(quantity) || 0));
  const unitPrice = Number(activeStock?.currentPrice || 0);
  const estimatedTotal = Number((unitPrice * qtyNum).toFixed(2));
  const walletBalance = Number(userDetail?.wallet?.balance || 0);
  const ownedQty = tradeType === 'SELL' ? Number(activeStock?.quantity || 0) : 0;
  const maxBuyQty = tradeType === 'BUY' && unitPrice > 0 ? Math.floor(walletBalance / unitPrice) : 0;
  const maxQty = tradeType === 'SELL' ? ownedQty : maxBuyQty;
  const handleSetMaxQty = () => {
    if (!stockId || maxQty <= 0) return;
    setQuantity(maxQty);
  };
  const sellAvgBuyPrice = tradeType === 'SELL' ? Number(activeStock?.averageBuyPrice || 0) : 0;
  const sellCostBasis = tradeType === 'SELL' ? Number((sellAvgBuyPrice * qtyNum).toFixed(2)) : 0;
  const estimatedSellPnl = tradeType === 'SELL' ? Number((estimatedTotal - sellCostBasis).toFixed(2)) : 0;
  const estimatedSellPnlPercent =
    tradeType === 'SELL' && sellCostBasis > 0
      ? Number(((estimatedSellPnl / sellCostBasis) * 100).toFixed(2))
      : 0;
  const userSummary = userDetail?.summary || {};
  const pnlColor = (v) => (Number(v) > 0 ? 'text-[#16C784]' : Number(v) < 0 ? 'text-[#EA3943]' : 'text-[var(--text-muted)]');

  const canConfirm =
    Boolean(selectedUserId && stockId && qtyNum > 0 && unitPrice > 0) &&
    (tradeType === 'BUY' ? estimatedTotal <= walletBalance : qtyNum <= ownedQty);

  const handleConfirmExecute = async () => {
    setExecuting(true);
    try {
      const idempotencyKey = `trade-${selectedUserId}-${stockId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await apiRequest('/trading/execute', {
        method: 'POST',
        body: JSON.stringify({
          userId: selectedUserId,
          stockId,
          type: tradeType,
          quantity: qtyNum,
          note,
          idempotencyKey,
        }),
      });
      notifyStockDataChanged({ trade: true, userId: selectedUserId, stockId });
      toast.success(res.message);
      setConfirmOpen(false);
      setQuantity(1);
      setNote('');
      await Promise.all([loadUserDetail(selectedUserId, { silent: true }), loadBase({ silent: true })]);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setExecuting(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading users and stocks..." />;
  if (error) return <ErrorBanner message={error} onRetry={loadBase} />;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Broker-Controlled Trading</p>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)] mt-0.5">
          {initialType === 'BUY' ? 'Buy Shares' : initialType === 'SELL' ? 'Sell Shares' : 'Execute Trade'}
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Buy or sell virtual stocks on behalf of active users. Execution prices are fetched authoritatively from the server.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Users Picker */}
        <div className="lg:col-span-4 arthx-card p-5 space-y-4">
          <h2 className="font-display font-bold text-base">Users ({users.length})</h2>
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users..."
              className="arthx-input pl-10"
            />
          </div>
          <div className="space-y-2 max-h-[380px] overflow-y-auto">
            {filteredUsers.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] text-center py-6">No users found.</p>
            ) : (
              filteredUsers.map((u) => {
                const active = selectedUserId === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => setSelectedUserId(u.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                      active
                        ? 'border-[#16C784] bg-[#16C784]/12'
                        : 'border-[var(--border)] bg-[var(--surface-elevated)]/40 hover:border-[#16C784]/40'
                    }`}
                  >
                    <p className="font-bold text-sm text-[var(--text)]">{u.name}</p>
                    <div className="flex items-center justify-between text-[11px] mt-2 tabular-nums">
                      <span className="text-[#16C784] font-semibold">{formatCurrency(u.walletBalance, 'INR')}</span>
                      <span className="text-[var(--text-muted)]">{u.holdingsCount} stock(s)</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Trade Form */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedUserId || !userDetail ? (
            <EmptyState
              icon={ArrowLeftRight}
              title="Select a user"
              description="Choose a user from the left panel to inspect their virtual wallet balance, portfolio, and execute a BUY or SELL order."
            />
          ) : (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="arthx-card p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#16C784]/12 text-[#16C784] flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">Wallet Balance</p>
                    <p className="text-lg font-display font-extrabold tabular-nums truncate">{formatCurrency(walletBalance, 'INR')}</p>
                  </div>
                </div>
                <div className="arthx-card p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/12 text-sky-400 flex items-center justify-center shrink-0">
                    <Briefcase className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">Portfolio Value</p>
                    <p className="text-lg font-display font-extrabold tabular-nums truncate">
                      {formatCurrency(userSummary.currentValue || 0, 'INR')}
                    </p>
                  </div>
                </div>
                <div className="arthx-card p-4 min-w-0">
                  <p className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">Realized P&amp;L</p>
                  <p className={`text-lg font-display font-extrabold tabular-nums truncate ${pnlColor(userSummary.realizedPnl || 0)}`}>
                    {formatSignedCurrency(userSummary.realizedPnl || 0, 'INR')}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">{userSummary.sellCount || 0} sell(s)</p>
                </div>
                <div className="arthx-card p-4 min-w-0">
                  <p className="text-[11px] uppercase font-semibold text-[var(--text-muted)]">Unrealized P&amp;L</p>
                  <p className={`text-lg font-display font-extrabold tabular-nums truncate ${pnlColor(userSummary.unrealizedPnl || 0)}`}>
                    {formatSignedCurrency(userSummary.unrealizedPnl || 0, 'INR')}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">{userSummary.holdingsCount || 0} holding(s)</p>
                </div>
              </div>

              <div className="arthx-card p-6 space-y-5">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)]">
                  <button
                    type="button"
                    onClick={() => { setTradeType('BUY'); setStockId(''); setQuantity(1); }}
                    className={`py-2.5 rounded-xl text-sm font-bold transition-all ${
                      tradeType === 'BUY' ? 'bg-[#16C784] text-[#062116]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    BUY STOCK
                  </button>
                  <button
                    type="button"
                    onClick={() => { setTradeType('SELL'); setStockId(''); setQuantity(1); }}
                    className={`py-2.5 rounded-xl text-sm font-bold transition-all ${
                      tradeType === 'SELL' ? 'bg-[#EA3943] text-white' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    SELL STOCK
                  </button>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="arthx-label">{tradeType === 'BUY' ? 'Select Available Stock' : 'Select Stock from Portfolio'}</label>
                    <select value={stockId} onChange={(e) => { setStockId(e.target.value); setQuantity(1); }} className="arthx-input">
                      <option value="">Choose stock...</option>
                      {tradeType === 'BUY'
                        ? stocks.map((s) => (
                            <option key={s._id} value={s._id}>
                              {s.symbol} — {s.name} ({formatCurrency(s.currentPrice, s.currency)})
                            </option>
                          ))
                        : portfolioOptions.map((h) => (
                            <option key={h.stockId} value={h.stockId}>
                              {h.symbol} — Owned: {h.quantity} share(s) ({formatCurrency(h.currentPrice, h.currency)})
                            </option>
                          ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="arthx-label mb-0">
                        Quantity {stockId ? `(Max: ${maxQty})` : ''}
                      </label>
                      {stockId && (
                        <span className="text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                          {tradeType === 'BUY' ? 'By wallet' : 'Owned'}: {maxQty} sh.
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        max={stockId && maxQty > 0 ? maxQty : undefined}
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="arthx-input tabular-nums flex-1"
                      />
                      <button
                        type="button"
                        onClick={handleSetMaxQty}
                        disabled={!stockId || maxQty <= 0}
                        title={
                          tradeType === 'BUY'
                            ? `Set max shares affordable from wallet (${maxBuyQty})`
                            : `Set max owned shares (${ownedQty})`
                        }
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-extrabold uppercase tracking-wider border transition-all disabled:opacity-40 disabled:cursor-not-allowed shrink-0 ${
                          tradeType === 'BUY'
                            ? 'border-[#16C784]/50 bg-[#16C784]/12 text-[#16C784] hover:bg-[#16C784] hover:text-[#062116]'
                            : 'border-[#EA3943]/50 bg-[#EA3943]/12 text-[#EA3943] hover:bg-[#EA3943] hover:text-white'
                        }`}
                      >
                        MAX
                      </button>
                    </div>
                    {stockId && tradeType === 'BUY' && unitPrice > 0 && (
                      <p className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                        Max affordable from {formatCurrency(walletBalance, 'INR')}: <strong>{maxBuyQty}</strong> share(s)
                        {maxBuyQty > 0 ? ` (${formatCurrency(maxBuyQty * unitPrice, 'INR')})` : ''}
                      </p>
                    )}
                    {stockId && tradeType === 'SELL' && (
                      <p className="mt-1 text-[11px] text-[var(--text-muted)] tabular-nums">
                        Available to sell: <strong>{ownedQty}</strong> share(s)
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="arthx-label">Latest Server Price</label>
                    <input
                      disabled
                      value={unitPrice > 0 ? formatCurrency(unitPrice, 'INR') : '—'}
                      className="arthx-input opacity-80 font-bold tabular-nums"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-4 space-y-3">
                  {tradeType === 'SELL' && activeStock && qtyNum > 0 && (
                    <div className="grid sm:grid-cols-3 gap-3 pb-3 border-b border-[var(--border)] text-xs tabular-nums">
                      <div>
                        <p className="text-[var(--text-muted)]">Avg Buy Price</p>
                        <p className="font-bold text-[var(--text)]">{formatCurrency(sellAvgBuyPrice, 'INR')}</p>
                      </div>
                      <div>
                        <p className="text-[var(--text-muted)]">Cost Basis ({qtyNum} sh.)</p>
                        <p className="font-bold text-[var(--text)]">{formatCurrency(sellCostBasis, 'INR')}</p>
                      </div>
                      <div>
                        <p className="text-[var(--text-muted)]">Estimated {estimatedSellPnl >= 0 ? 'Profit' : 'Loss'}</p>
                        <p className={`font-extrabold ${pnlColor(estimatedSellPnl)}`}>
                          {formatSignedCurrency(estimatedSellPnl, 'INR')} ({formatPercent(estimatedSellPnlPercent)})
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-[var(--text-muted)]">Total Transaction Amount</p>
                      <p className="text-2xl font-display font-extrabold tabular-nums text-[var(--text)]">
                        {formatCurrency(estimatedTotal, 'INR')}
                      </p>
                    </div>
                    {tradeType === 'BUY' && estimatedTotal > walletBalance && (
                      <span className="text-xs font-bold text-[#EA3943]">Insufficient wallet funds</span>
                    )}
                    {tradeType === 'SELL' && stockId && qtyNum > ownedQty && (
                      <span className="text-xs font-bold text-[#EA3943]">Insufficient owned shares</span>
                    )}
                    <button
                      type="button"
                      disabled={!canConfirm}
                      onClick={() => setConfirmOpen(true)}
                      className={tradeType === 'BUY' ? 'arthx-btn-primary' : 'arthx-btn-danger'}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Review &amp; Confirm {tradeType}
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Broker Trade History */}
      <div className="arthx-card overflow-hidden">
        <div className="px-6 py-4 border-b border-[var(--border)]">
          <h2 className="font-display font-bold text-lg flex items-center gap-2">
            <History className="w-5 h-5 text-[#16C784]" /> My Executed Trades
          </h2>
        </div>
        {brokerHistory.length === 0 ? (
          <p className="p-8 text-center text-xs text-[var(--text-muted)]">No trades executed yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3">TX ID</th>
                  <th className="text-left px-4 py-3">User</th>
                  <th className="text-left px-4 py-3">Stock</th>
                  <th className="text-center px-4 py-3">Type</th>
                  <th className="text-right px-4 py-3">Qty</th>
                  <th className="text-right px-4 py-3">Price</th>
                  <th className="text-right px-4 py-3">Total</th>
                  <th className="text-right px-4 py-3">Profit / Loss</th>
                  <th className="text-right px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] tabular-nums">
                {brokerHistory.map((tx) => {
                  const isSell = tx.type === 'SELL';
                  const hasRealized = isSell && tx.realizedPnl !== null && tx.realizedPnl !== undefined;
                  const hasUnrealized = !isSell && tx.unrealizedPnl !== null && tx.unrealizedPnl !== undefined;
                  return (
                    <tr key={tx.id} className="hover:bg-[var(--surface-elevated)]/40">
                      <td className="px-5 py-3 font-mono text-xs">{tx.transactionCode}</td>
                      <td className="px-4 py-3 text-xs font-semibold">{tx.userName}</td>
                      <td className="px-4 py-3 font-bold">{tx.stockSymbol}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tx.type === 'BUY' ? 'bg-[#16C784]/15 text-[#16C784]' : 'bg-[#EA3943]/15 text-[#EA3943]'}`}>
                          {tx.type}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">{tx.quantity}</td>
                      <td className="px-4 py-3 text-right">{formatCurrency(tx.executionPrice, 'INR')}</td>
                      <td className="px-4 py-3 text-right font-bold">{formatCurrency(tx.totalAmount, 'INR')}</td>
                      <td className="px-4 py-3 text-right text-xs">
                        {hasRealized ? (
                          <div className={`font-bold ${pnlColor(tx.realizedPnl)}`}>
                            <div>{formatSignedCurrency(tx.realizedPnl, 'INR')}</div>
                            <div className="text-[10px] font-semibold">Realized ({formatPercent(tx.realizedPnlPercent)})</div>
                          </div>
                        ) : hasUnrealized ? (
                          <div className={`font-semibold ${pnlColor(tx.unrealizedPnl)}`}>
                            <div>{formatSignedCurrency(tx.unrealizedPnl, 'INR')}</div>
                            <div className="text-[10px] text-[var(--text-muted)]">vs live ({formatPercent(tx.unrealizedPnlPercent)})</div>
                          </div>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right text-xs text-[var(--text-muted)] whitespace-nowrap">{formatDateTime(tx.executedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Trade Confirmation Modal */}
      <Modal isOpen={confirmOpen} onClose={() => setConfirmOpen(false)} title={`Confirm ${tradeType} Execution`} size="sm">
        <div className="space-y-3 text-sm">
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">Selected User</span><strong>{userDetail?.user?.name}</strong></div>
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">Stock</span><strong>{activeStock?.symbol} ({activeStock?.name})</strong></div>
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">Type</span><strong className={tradeType === 'BUY' ? 'text-[#16C784]' : 'text-[#EA3943]'}>{tradeType}</strong></div>
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">Quantity</span><strong className="tabular-nums">{qtyNum}</strong></div>
          <div className="flex justify-between"><span className="text-[var(--text-muted)]">Execution Price</span><strong className="tabular-nums">{formatCurrency(unitPrice, 'INR')}</strong></div>
          {tradeType === 'SELL' && (
            <>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Avg Buy Price</span><strong className="tabular-nums">{formatCurrency(sellAvgBuyPrice, 'INR')}</strong></div>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Cost Basis</span><strong className="tabular-nums">{formatCurrency(sellCostBasis, 'INR')}</strong></div>
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">Est. Realized {estimatedSellPnl >= 0 ? 'Profit' : 'Loss'}</span>
                <strong className={`tabular-nums ${pnlColor(estimatedSellPnl)}`}>
                  {formatSignedCurrency(estimatedSellPnl, 'INR')} ({formatPercent(estimatedSellPnlPercent)})
                </strong>
              </div>
            </>
          )}
          <div className="pt-3 border-t border-[var(--border)] flex justify-between text-base">
            <span className="font-semibold">Total Amount</span>
            <strong className="tabular-nums">{formatCurrency(estimatedTotal, 'INR')}</strong>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={() => setConfirmOpen(false)} className="arthx-btn-secondary" disabled={executing}>Cancel</button>
          <button type="button" onClick={handleConfirmExecute} disabled={executing} className={tradeType === 'BUY' ? 'arthx-btn-primary' : 'arthx-btn-danger'}>
            {executing ? 'Executing...' : `Confirm ${tradeType}`}
          </button>
        </div>
      </Modal>
    </div>
  );
}
