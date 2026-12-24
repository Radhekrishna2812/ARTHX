import { ShieldCheck, Eye, Database, CheckCircle2, XCircle, Building2, LineChart } from 'lucide-react';
import { Link } from 'react-router-dom';

const MATRIX = [
  { feature: 'View Stock Listings, Details & Charts', user: true, broker: true },
  { feature: 'View Market Indices, Gainers & Losers', user: true, broker: true },
  { feature: 'Read Published Market News', user: true, broker: true },
  { feature: 'Manage Personal Watchlist & Profile', user: true, broker: false },
  { feature: 'Add, Edit & Delete Companies & Stocks', user: false, broker: true },
  { feature: 'Update Prices & Historical Records', user: false, broker: true },
  { feature: 'Manage Indices, Markets & Exchanges', user: false, broker: true },
  { feature: 'Manage Users, Brokers & Permissions', user: false, broker: true },
  { feature: 'Publish News & Broadcast Announcements', user: false, broker: true },
  { feature: 'View Reports, CSV Exports & Activity Logs', user: false, broker: true },
];

export default function AboutPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-16">
      <div className="max-w-3xl space-y-4">
        <p className="text-xs font-bold uppercase tracking-widest text-[#16C784]">About ARTHX</p>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-[var(--text)]">
          Smarter Insights. Better Market Visibility.
        </h1>
        <p className="text-base sm:text-lg text-[var(--text-muted)] leading-relaxed">
          ARTHX is a stock market information and management platform built to deliver structured financial visibility. Unlike real-money trading apps, ARTHX focuses strictly on transparent market intelligence, clean historical records, and accountable Broker data governance.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {[
          {
            icon: Eye,
            title: 'Read-Only Clarity for Users',
            desc: 'Users explore stock listings, indices, company fundamentals, historical charts, and news while maintaining a personal watchlist with zero risk of altering shared data.',
          },
          {
            icon: ShieldCheck,
            title: 'Full Broker Stewardship',
            desc: 'Authorized Brokers manage companies, stock listings, price entries, indices, news releases, announcements, accounts, and audited system settings.',
          },
          {
            icon: Database,
            title: 'Explicit Data Provenance',
            desc: 'Every price record carries a visible source label — Live, Delayed, Historical, Simulated, or Manual — alongside its timestamp so data is never misrepresented.',
          },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="arthx-card p-6 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-[#16C784]/12 text-[#16C784] flex items-center justify-center">
              <Icon className="w-5 h-5" />
            </div>
            <h3 className="font-display font-bold text-lg text-[var(--text)]">{title}</h3>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>

      <section className="arthx-card overflow-hidden">
        <div className="p-6 border-b border-[var(--border)]">
          <h2 className="font-display text-2xl font-bold text-[var(--text)]">Role &amp; Permission Architecture</h2>
          <p className="text-sm text-[var(--text-muted)] mt-1">
            All authorization rules are strictly enforced inside the Express backend using JWT authentication and role-based middleware.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-elevated)]/60 text-xs uppercase tracking-wider text-[var(--text-muted)]">
                <th className="text-left px-6 py-3.5 font-semibold">Platform Capability</th>
                <th className="text-center px-6 py-3.5 font-semibold">User</th>
                <th className="text-center px-6 py-3.5 font-semibold">Broker</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {MATRIX.map((row) => (
                <tr key={row.feature} className="hover:bg-[var(--surface-elevated)]/40">
                  <td className="px-6 py-3.5 font-medium text-[var(--text)]">{row.feature}</td>
                  <td className="px-6 py-3.5 text-center">
                    {row.user ? (
                      <CheckCircle2 className="w-4 h-4 text-[#16C784] mx-auto" />
                    ) : (
                      <XCircle className="w-4 h-4 text-slate-500/70 mx-auto" />
                    )}
                  </td>
                  <td className="px-6 py-3.5 text-center">
                    {row.broker ? (
                      <CheckCircle2 className="w-4 h-4 text-[#16C784] mx-auto" />
                    ) : (
                      <XCircle className="w-4 h-4 text-slate-500/70 mx-auto" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4">
        <Link to="/stocks" className="arthx-btn-primary">
          <LineChart className="w-4 h-4" /> Explore Stocks
        </Link>
        <Link to="/companies" className="arthx-btn-secondary">
          <Building2 className="w-4 h-4" /> Browse Companies
        </Link>
      </div>
    </div>
  );
}
