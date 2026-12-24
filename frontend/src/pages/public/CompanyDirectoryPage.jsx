import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Building2, MapPin, Globe, Users, Calendar } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import Modal from '../../components/common/Modal.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatCompact } from '../../utils/formatters.js';

export default function CompanyDirectoryPage() {
  const [companies, setCompanies] = useState([]);
  const [filters, setFilters] = useState({ sectors: [], exchanges: [] });
  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('all');
  const [exchange, setExchange] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);

  const loadCompanies = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (sector !== 'all') qs.set('sector', sector);
      if (exchange !== 'all') qs.set('exchange', exchange);
      const res = await apiRequest(`/companies?${qs.toString()}`);
      setCompanies(res.data || []);
      if (res.filters) setFilters(res.filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadCompanies, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, sector, exchange]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Corporate Profiles</p>
        <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-[var(--text)]">
          Company Directory
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Explore leadership, headquarters, market capitalization, and sector details for listed companies.
        </p>
      </div>

      <div className="arthx-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company name or symbol..."
            className="arthx-input pl-10"
          />
        </div>
        <select value={sector} onChange={(e) => setSector(e.target.value)} className="arthx-input">
          <option value="all">All Sectors</option>
          {filters.sectors.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={exchange} onChange={(e) => setExchange(e.target.value)} className="arthx-input">
          <option value="all">All Exchanges</option>
          {filters.exchanges.map((ex) => (
            <option key={ex} value={ex}>{ex}</option>
          ))}
        </select>
      </div>

      {error && <ErrorBanner message={error} onRetry={loadCompanies} />}

      {loading ? (
        <LoadingSpinner label="Loading company directory..." />
      ) : companies.length === 0 ? (
        <EmptyState icon={Building2} title="No companies found" description="Adjust your search or filter selections." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {companies.map((c) => (
            <div
              key={c._id}
              onClick={() => setSelected(c)}
              className="arthx-card arthx-card-hover p-6 cursor-pointer flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#16C784]/12 border border-[#16C784]/25 flex items-center justify-center font-display font-extrabold text-sm text-[#16C784]">
                    {c.symbol.slice(0, 3)}
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                    {c.exchange}
                  </span>
                </div>
                <h3 className="mt-4 font-display font-bold text-lg text-[var(--text)] leading-snug">
                  {c.name}
                </h3>
                <p className="text-xs font-semibold text-[#16C784] mt-0.5">{c.symbol} · {c.sector}</p>
                <p className="text-xs text-[var(--text-muted)] mt-2.5 line-clamp-3 leading-relaxed">
                  {c.description || 'Listed corporate profile managed through ARTHX.'}
                </p>
              </div>
              <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  {c.headquarters || '—'}
                </span>
                <span className="font-bold text-[var(--text)] tabular-nums">
                  {c.marketCap ? `Cap ${formatCompact(c.marketCap, '₹')}` : '—'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name || ''}
        subtitle={selected ? `${selected.symbol} · ${selected.exchange} · ${selected.sector}` : ''}
      >
        {selected && (
          <div className="space-y-5 text-sm">
            <p className="text-[var(--text-muted)] leading-relaxed">
              {selected.description || 'No description provided.'}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)] uppercase">CEO</p>
                <p className="font-semibold text-[var(--text)] mt-1">{selected.ceo || '—'}</p>
              </div>
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)] uppercase flex items-center gap-1"><Calendar className="w-3 h-3" /> Founded</p>
                <p className="font-semibold text-[var(--text)] mt-1">{selected.foundedYear || '—'}</p>
              </div>
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)] uppercase flex items-center gap-1"><Users className="w-3 h-3" /> Employees</p>
                <p className="font-semibold text-[var(--text)] mt-1 tabular-nums">{selected.employees ? selected.employees.toLocaleString('en-IN') : '—'}</p>
              </div>
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)] uppercase">Market Cap</p>
                <p className="font-semibold text-[var(--text)] mt-1 tabular-nums">{selected.marketCap ? formatCompact(selected.marketCap, '₹') : '—'}</p>
              </div>
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)] uppercase">ISIN</p>
                <p className="font-semibold text-[var(--text)] mt-1">{selected.isin || '—'}</p>
              </div>
              <div className="rounded-xl bg-[var(--surface-elevated)] p-3.5">
                <p className="text-[11px] text-[var(--text-muted)] uppercase">Headquarters</p>
                <p className="font-semibold text-[var(--text)] mt-1">{selected.headquarters || '—'}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--border)]">
              {selected.website ? (
                <a
                  href={selected.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16C784] hover:underline"
                >
                  <Globe className="w-3.5 h-3.5" /> Official Website
                </a>
              ) : <span />}
              <Link
                to={`/stocks/${selected.symbol}`}
                onClick={() => setSelected(null)}
                className="arthx-btn-primary text-xs py-2"
              >
                View Stock Quote &amp; Chart
              </Link>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
