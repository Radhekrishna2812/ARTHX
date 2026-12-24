import { useEffect, useState } from 'react';
import { ArrowLeftRight, Search } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import Modal from '../../components/common/Modal.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatCurrency, formatSignedCurrency, formatPercent, formatDateTime } from '../../utils/formatters.js';

export default function AdminTransactionsPage() {
  const [txs, setTxs] = useState([]);
  const [brokers, setBrokers] = useState([]);
  const [filters, setFilters] = useState({ brokerId: '', type: '', stock: '', from: '', to: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTx, setActiveTx] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (filters.brokerId) qs.set('brokerId', filters.brokerId);
      if (filters.type) qs.set('type', filters.type);
      if (filters.stock.trim()) qs.set('stock', filters.stock.trim());
      if (filters.from) qs.set('from', filters.from);
      if (filters.to) qs.set('to', filters.to);
      const [tRes, bRes] = await Promise.all([
        apiRequest(`/admin/transactions?${qs.toString()}`),
        apiRequest('/admin/brokers'),
      ]);
      setTxs(tRes.data || []);
      setBrokers(bRes.data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Transaction Management</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Inspect all BUY and SELL executions across every broker, user, stock, and date range.
        </p>
      </div>

      <div className="arthx-card p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={filters.stock}
            onChange={(e) => setFilters({ ...filters, stock: e.target.value })}
            placeholder="Stock symbol..."
            className="arthx-input pl-10"
          />
        </div>
        <select value={filters.brokerId} onChange={(e) => setFilters({ ...filters, brokerId: e.target.value })} className="arthx-input">
          <option value="">All Brokers</option>
          {brokers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <select value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })} className="arthx-input">
          <option value="">BUY &amp; SELL</option>
          <option value="BUY">BUY Only</option>
          <option value="SELL">SELL Only</option>
        </select>
        <input type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} className="arthx-input" />
        <input type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} className="arthx-input" />
      </div>

      {error && <ErrorBanner message={error} onRetry={load} />}
      {loading ? (
        <LoadingSpinner />
      ) : txs.length === 0 ? (
        <EmptyState icon={ArrowLeftRight} title="No transactions found" description="Executed broker trades will appear here." />
      ) : (
        <div className="arthx-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="text-left px-5 py-3">TX Code</th>
                  <th className="text-left px-4 py-3">User</th>
                  <th className="text-left px-4 py-3">Broker</th>
                  <th className="text-left px-4 py-3">Stock</th>
                  <th className="text-center px-4 py-3">Type</th>
                  <th className="text-right px-4 py-3">Qty</th>
                  <th className="text-right px-4 py-3">Total</th>
                  <th className="text-right px-4 py-3">Profit / Loss</th>
                  <th className="text-right px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] tabular-nums">
                {txs.map((tx) => {
                  const hasRealized = tx.type === 'SELL' && tx.realizedPnl !== null && tx.realizedPnl !== undefined;
                  const hasUnrealized = tx.type === 'BUY' && tx.unrealizedPnl !== null && tx.unrealizedPnl !== undefined;
                  return (
                    <tr key={tx.id} onClick={() => setActiveTx(tx)} className="cursor-pointer hover:bg-[var(--surface-elevated)]/45">
                      <td className="px-5 py-3.5 font-mono text-xs">{tx.transactionCode}</td>
                      <td className="px-4 py-3.5 text-xs font-semibold">{tx.userName}</td>
                      <td className="px-4 py-3.5 text-xs">{tx.brokerName}</td>
                      <td className="px-4 py-3.5 font-bold">{tx.stockSymbol}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tx.type === 'BUY' ? 'bg-[#16C784]/15 text-[#16C784]' : 'bg-[#EA3943]/15 text-[#EA3943]'}`}>
                          {tx.type}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">{tx.quantity}</td>
                      <td className="px-4 py-3.5 text-right font-bold">{formatCurrency(tx.totalAmount, 'INR')}</td>
                      <td className="px-4 py-3.5 text-right text-xs">
                        {hasRealized ? (
                          <span className={`font-bold ${tx.realizedPnl >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                            {formatSignedCurrency(tx.realizedPnl, 'INR')}
                          </span>
                        ) : hasUnrealized ? (
                          <span className={`font-medium ${tx.unrealizedPnl >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}`}>
                            {formatSignedCurrency(tx.unrealizedPnl, 'INR')}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right text-xs text-[var(--text-muted)] whitespace-nowrap">{formatDateTime(tx.executedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal isOpen={Boolean(activeTx)} onClose={() => setActiveTx(null)} title={`Transaction ${activeTx?.transactionCode || ''}`} size="sm">
        {activeTx && (
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between"><span className="text-[var(--text-muted)]">User</span><strong>{activeTx.userName} ({activeTx.userEmail})</strong></div>
            <div className="flex justify-between"><span className="text-[var(--text-muted)]">Broker</span><strong>{activeTx.brokerName}</strong></div>
            <div className="flex justify-between"><span className="text-[var(--text-muted)]">Stock</span><strong>{activeTx.stockSymbol} — {activeTx.stockName}</strong></div>
            <div className="flex justify-between"><span className="text-[var(--text-muted)]">Type</span><strong className={activeTx.type === 'BUY' ? 'text-[#16C784]' : 'text-[#EA3943]'}>{activeTx.type}</strong></div>
            <div className="flex justify-between"><span className="text-[var(--text-muted)]">Quantity</span><strong>{activeTx.quantity}</strong></div>
            <div className="flex justify-between"><span className="text-[var(--text-muted)]">Execution Price</span><strong>{formatCurrency(activeTx.executionPrice, 'INR')}</strong></div>
            <div className="flex justify-between"><span className="text-[var(--text-muted)]">Total Amount</span><strong>{formatCurrency(activeTx.totalAmount, 'INR')}</strong></div>
            {activeTx.type === 'SELL' && activeTx.realizedPnl !== null && activeTx.realizedPnl !== undefined && (
              <>
                <div className="flex justify-between"><span className="text-[var(--text-muted)]">Avg Buy Price</span><strong>{formatCurrency(activeTx.averageBuyPrice, 'INR')}</strong></div>
                <div className="flex justify-between"><span className="text-[var(--text-muted)]">Cost Basis</span><strong>{formatCurrency(activeTx.costBasis, 'INR')}</strong></div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Realized {activeTx.realizedPnl >= 0 ? 'Profit' : 'Loss'}</span>
                  <strong className={activeTx.realizedPnl >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}>
                    {formatSignedCurrency(activeTx.realizedPnl, 'INR')} ({formatPercent(activeTx.realizedPnlPercent)})
                  </strong>
                </div>
              </>
            )}
            {activeTx.type === 'BUY' && activeTx.unrealizedPnl !== null && activeTx.unrealizedPnl !== undefined && (
              <div className="flex justify-between">
                <span className="text-[var(--text-muted)]">vs Current Price</span>
                <strong className={activeTx.unrealizedPnl >= 0 ? 'text-[#16C784]' : 'text-[#EA3943]'}>
                  {formatSignedCurrency(activeTx.unrealizedPnl, 'INR')} ({formatPercent(activeTx.unrealizedPnlPercent)})
                </strong>
              </div>
            )}
            <div className="flex justify-between"><span className="text-[var(--text-muted)]">Date &amp; Time</span><span>{formatDateTime(activeTx.executedAt)}</span></div>
            {activeTx.note && <div className="pt-2 border-t border-[var(--border)] text-xs text-[var(--text-muted)]">Note: {activeTx.note}</div>}
          </div>
        )}
      </Modal>
    </div>
  );
}
