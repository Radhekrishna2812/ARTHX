import { useEffect, useState } from 'react';
import { Newspaper, Search, Calendar, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { apiRequest } from '../../services/api.js';
import Modal from '../../components/common/Modal.jsx';
import { LoadingSpinner, ErrorBanner, EmptyState } from '../../components/common/StateFeedback.jsx';
import { formatDateTime, formatRelativeTime } from '../../utils/formatters.js';

export default function MarketNewsPage({ embedded = false }) {
  const [articles, setArticles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeArticle, setActiveArticle] = useState(null);

  const loadNews = async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (category !== 'all') qs.set('category', category);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest(`/news?${qs.toString()}`);
      setArticles(res.data || []);
      setCategories(res.categories || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(loadNews, 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, search]);

  const sentimentBadge = (sentiment) => {
    if (sentiment === 'positive') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#16C784]/12 text-[#16C784] px-2.5 py-0.5 text-[10px] font-bold uppercase">
          <TrendingUp className="w-3 h-3" /> Positive
        </span>
      );
    }
    if (sentiment === 'negative') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#EA3943]/12 text-[#EA3943] px-2.5 py-0.5 text-[10px] font-bold uppercase">
          <TrendingDown className="w-3 h-3" /> Negative
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-500/15 text-[var(--text-muted)] px-2.5 py-0.5 text-[10px] font-bold uppercase">
        <Minus className="w-3 h-3" /> Neutral
      </span>
    );
  };

  return (
    <div className={embedded ? 'space-y-6' : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8'}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">Market Intelligence</p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-[var(--text)]">
            Market News
          </h1>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            Curated market briefings, sector trends, and exchange updates published by the ARTHX Broker desk.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search news articles..."
            className="arthx-input pl-10"
          />
        </div>
      </div>

      {/* Category chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          onClick={() => setCategory('all')}
          className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
            category === 'all'
              ? 'bg-[#16C784] text-[#062116]'
              : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
          }`}
        >
          All Categories
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              category === cat
                ? 'bg-[#16C784] text-[#062116]'
                : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} onRetry={loadNews} />}

      {loading ? (
        <LoadingSpinner label="Loading market news..." />
      ) : articles.length === 0 ? (
        <EmptyState icon={Newspaper} title="No news articles found" description="Try choosing another category or clearing your search." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {articles.map((article) => (
            <article
              key={article._id}
              onClick={() => setActiveArticle(article)}
              className="arthx-card arthx-card-hover p-6 cursor-pointer flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-sky-500/12 text-sky-400">
                    {article.category}
                  </span>
                  {sentimentBadge(article.sentiment)}
                </div>
                <h2 className="font-display font-bold text-lg text-[var(--text)] leading-snug">
                  {article.title}
                </h2>
                <p className="text-sm text-[var(--text-muted)] line-clamp-3 leading-relaxed">
                  {article.summary}
                </p>
                {article.relatedSymbols?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {article.relatedSymbols.map((sym) => (
                      <span
                        key={sym}
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[var(--surface-elevated)] text-[var(--text-muted)] border border-[var(--border)]"
                      >
                        {sym}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="pt-4 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span className="font-medium">{article.source}</span>
                <span>{formatRelativeTime(article.publishedAt)}</span>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(activeArticle)}
        onClose={() => setActiveArticle(null)}
        title={activeArticle?.title || ''}
        subtitle={
          activeArticle
            ? `${activeArticle.source} · ${activeArticle.category} · ${formatDateTime(activeArticle.publishedAt)}`
            : ''
        }
        size="lg"
      >
        {activeArticle && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {sentimentBadge(activeArticle.sentiment)}
              {activeArticle.relatedSymbols?.map((s) => (
                <span
                  key={s}
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[var(--surface-elevated)] text-[var(--text)]"
                >
                  {s}
                </span>
              ))}
            </div>
            <p className="text-sm font-medium text-[var(--text)] bg-[var(--surface-elevated)]/70 p-4 rounded-xl border border-[var(--border)]">
              {activeArticle.summary}
            </p>
            <div className="text-sm text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
              {activeArticle.body}
            </div>
            <div className="pt-4 border-t border-[var(--border)] flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <Calendar className="w-3.5 h-3.5" />
              Published on {formatDateTime(activeArticle.publishedAt)}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
