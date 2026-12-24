import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Menu, X, ArrowRight, ShieldCheck, Globe2, Mail, LayoutDashboard } from 'lucide-react';
import Logo from '../components/common/Logo.jsx';
import ThemeToggle from '../components/common/ThemeToggle.jsx';
import TickerTape from '../components/common/TickerTape.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/market-overview', label: 'Markets' },
  { to: '/stocks', label: 'Stocks' },
  { to: '/companies', label: 'Companies' },
  { to: '/news', label: 'News' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export default function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, isAuthenticated, isBroker } = useAuth();
  const navigate = useNavigate();

  const dashboardPath = isBroker ? '/broker/dashboard' : '/user/dashboard';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <TickerTape />

      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--nav)]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0">
            <Logo size="sm" />
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#16C784]/12 text-[#16C784]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle />

            {isAuthenticated ? (
              <button
                onClick={() => navigate(dashboardPath)}
                className="hidden sm:inline-flex arthx-btn-primary py-2 px-4 text-xs"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                {isBroker ? 'Broker Console' : 'User Dashboard'}
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link to="/login" className="arthx-btn-secondary py-2 px-4 text-xs">
                  Sign In
                </Link>
                <Link to="/register" className="arthx-btn-primary py-2 px-4 text-xs">
                  Get Started
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}

            <button
              onClick={() => setMobileOpen((prev) => !prev)}
              className="lg:hidden w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-center text-[var(--text)]"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4 space-y-1 animate-fade-in">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `block px-4 py-2.5 rounded-xl text-sm font-medium ${
                    isActive
                      ? 'bg-[#16C784]/12 text-[#16C784]'
                      : 'text-[var(--text-muted)] hover:bg-[var(--surface-elevated)]'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
            <div className="pt-3 mt-3 border-t border-[var(--border)] flex flex-col gap-2">
              {isAuthenticated ? (
                <Link
                  to={dashboardPath}
                  onClick={() => setMobileOpen(false)}
                  className="arthx-btn-primary w-full"
                >
                  Open {user?.role === 'broker' ? 'Broker Console' : 'User Dashboard'}
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setMobileOpen(false)} className="arthx-btn-secondary w-full">
                    Sign In
                  </Link>
                  <Link to="/register" onClick={() => setMobileOpen(false)} className="arthx-btn-primary w-full">
                    Create Free Account
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-[var(--border)] bg-[#0C1423] text-slate-300 mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <Logo />
            <p className="text-sm text-slate-400 leading-relaxed">
              Smarter Insights. Better Market Visibility. Institutional-grade stock market information and broker-governed data management.
            </p>
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              Information Platform · Non-Transactional
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">Markets</h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li><Link to="/market-overview" className="hover:text-[#16C784] transition-colors">Market Overview</Link></li>
              <li><Link to="/stocks" className="hover:text-[#16C784] transition-colors">Stock Listings</Link></li>
              <li><Link to="/companies" className="hover:text-[#16C784] transition-colors">Company Directory</Link></li>
              <li><Link to="/news" className="hover:text-[#16C784] transition-colors">Market News</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">Platform</h4>
            <ul className="space-y-2.5 text-sm text-slate-400">
              <li><Link to="/about" className="hover:text-[#16C784] transition-colors">About ARTHX</Link></li>
              <li><Link to="/login" className="hover:text-[#16C784] transition-colors">User & Broker Sign In</Link></li>
              <li><Link to="/register" className="hover:text-[#16C784] transition-colors">Create User Account</Link></li>
              <li><Link to="/contact" className="hover:text-[#16C784] transition-colors">Contact Desk</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">Transparency</h4>
            <p className="text-xs text-slate-400 leading-relaxed mb-3">
              Every market quote explicitly identifies whether it is Live, Delayed, Historical, Simulated, or Broker-entered. ARTHX does not execute real-money stock trades.
            </p>
            <div className="space-y-1.5 text-xs text-slate-400">
              <p className="flex items-center gap-2"><Globe2 className="w-3.5 h-3.5 text-[#16C784]" /> NSE · BSE · Global Architecture</p>
              <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-[#16C784]" /> support@arthx.market</p>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-800/80 py-5">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} ARTHX Market Information Platform. All rights reserved.</p>
            <p>Smarter Insights. Better Market Visibility.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
