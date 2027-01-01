import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  TrendingUp,
  TrendingDown,
  LineChart,
  BarChart3,
  Newspaper,
  Bookmark,
  History,
  UserCircle,
  Building2,
  Activity,
  DollarSign,
  Users,
  Shield,
  FileBarChart2,
  Bell,
  ScrollText,
  Settings,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Check,
  Wallet,
  ArrowLeftRight,
  Clock,
} from 'lucide-react';
import Logo from '../components/common/Logo.jsx';
import ThemeToggle from '../components/common/ThemeToggle.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { apiRequest } from '../services/api.js';
import { formatRelativeTime } from '../utils/formatters.js';

const USER_NAV = [
  { to: '/user/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/user/profit-loss', label: 'Profit & Loss', icon: TrendingUp },
  { to: '/user/trading-history', label: 'My Trading History', icon: Wallet },
  { to: '/user/stocks', label: 'Stock Market', icon: LineChart },
  { to: '/user/indices', label: 'Market Indices', icon: BarChart3 },
  { to: '/user/gainers', label: 'Top Gainers', icon: TrendingUp },
  { to: '/user/losers', label: 'Top Losers', icon: TrendingDown },
  { to: '/user/news', label: 'Market News', icon: Newspaper },
  { to: '/user/watchlist', label: 'Watchlist', icon: Bookmark },
  { to: '/user/history', label: 'Market History', icon: History },
  { to: '/user/profile', label: 'Profile', icon: UserCircle },
];

const BROKER_NAV = [
  { to: '/broker/dashboard', label: 'Broker Dashboard', icon: LayoutDashboard, permission: 'view_reports' },
  { to: '/broker/buy', label: 'Buy Shares', icon: TrendingUp },
  { to: '/broker/sell', label: 'Sell Shares', icon: TrendingDown },
  { to: '/broker/execute-trade', label: 'Execute Trade', icon: ArrowLeftRight },
  { to: '/broker/stocks', label: 'Stock Management', icon: LineChart, permission: 'manage_stocks' },
  { to: '/broker/companies', label: 'Company Management', icon: Building2, permission: 'manage_companies' },
  { to: '/broker/markets', label: 'Market Management', icon: Activity, permission: 'manage_markets' },
  { to: '/broker/prices', label: 'Price Management', icon: DollarSign, permission: 'manage_prices' },
  { to: '/broker/indices', label: 'Index Management', icon: BarChart3, permission: 'manage_indices' },
  { to: '/broker/users', label: 'User Management', icon: Users, permission: 'manage_users' },
  { to: '/broker/brokers', label: 'Broker Management', icon: Shield, permission: 'manage_brokers' },
  { to: '/broker/news', label: 'News Management', icon: Newspaper, permission: 'manage_news' },
  { to: '/broker/reports', label: 'Reports & Analytics', icon: FileBarChart2, permission: 'view_reports' },
  { to: '/broker/notifications', label: 'Notifications', icon: Bell, permission: 'manage_notifications' },
  { to: '/broker/activity-logs', label: 'Activity Logs', icon: ScrollText, permission: 'view_logs' },
  { to: '/broker/settings', label: 'Settings', icon: Settings },
];

const ADMIN_NAV = [
  { to: '/admin/dashboard', label: 'Admin Dashboard', icon: LayoutDashboard },
  { to: '/admin/users', label: 'User Management', icon: Users },
  { to: '/admin/brokers', label: 'Broker & Assignments', icon: Shield },
  { to: '/admin/stocks', label: 'Stock Management', icon: LineChart },
  { to: '/admin/schedule', label: 'Trading Schedule', icon: Clock },
  { to: '/admin/transactions', label: 'Transactions & P&L', icon: ArrowLeftRight },
  { to: '/admin/audit-logs', label: 'Security & Audit Logs', icon: ScrollText },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout({ mode = 'user' }) {
  const isAdmin = mode === 'admin';
  const isBroker = mode === 'broker';
  const { user, logout, isAdmin: hasAdminSession } = useAuth();
  const navItems = isAdmin
    ? ADMIN_NAV
    : isBroker
    ? BROKER_NAV.filter(
        (item) =>
          user?.isPrimary ||
          !item.permission ||
          (Array.isArray(user?.permissions) && user.permissions.includes(item.permission))
      )
    : USER_NAV;
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [secretClicks, setSecretClicks] = useState(0);

  // Secret Admin access inside Broker Panel only: Ctrl+Shift+A or 5 quick clicks on sidebar badge
  useEffect(() => {
    if (!isBroker) return;
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        navigate(hasAdminSession ? '/admin/dashboard' : '/admin/login');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isBroker, hasAdminSession, navigate]);

  useEffect(() => {
    if (secretClicks === 0) return;
    const t = setTimeout(() => setSecretClicks(0), 2500);
    return () => clearTimeout(t);
  }, [secretClicks]);

  const handleBrokerBadgeClick = () => {
    if (!isBroker) return;
    const next = secretClicks + 1;
    if (next >= 5) {
      setSecretClicks(0);
      navigate(hasAdminSession ? '/admin/dashboard' : '/admin/login');
    } else {
      setSecretClicks(next);
    }
  };

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    apiRequest('/notifications')
      .then((res) => {
        if (active) setNotifications(res.data || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markRead = async (id) => {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await logout(mode);
    navigate(isAdmin ? '/admin/login' : isBroker ? '/login?portal=broker' : '/login');
  };

  const SidebarContent = (
    <div className="h-full flex flex-col bg-[var(--nav)] border-r border-[var(--border)]">
      <div className="h-16 px-5 flex items-center justify-between border-b border-[var(--border)] shrink-0">
        <Link to="/">
          <Logo size="sm" />
        </Link>
        <button
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text)]"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-3 border-b border-[var(--border)]">
        <div
          onClick={handleBrokerBadgeClick}
          className={`rounded-xl px-3 py-2 text-xs font-semibold flex items-center gap-2 select-none ${
            isBroker
              ? 'bg-[#16C784]/12 text-[#16C784] border border-[#16C784]/25 cursor-default'
              : 'bg-sky-500/12 text-sky-400 border border-sky-400/25'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          {isAdmin ? 'Admin Panel · Platform Control' : isBroker ? 'Broker Console · Trade Execution' : 'User Panel · View-Only Trading'}
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                isActive
                  ? 'bg-[#16C784]/14 text-[#16C784] shadow-[inset_0_0_0_1px_rgba(22,199,132,0.28)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)]'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-3 border-t border-[var(--border)] space-y-1.5 shrink-0">
        <Link
          to="/"
          className="flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface-elevated)] transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Public Website
        </Link>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-medium text-[#EA3943] hover:bg-[#EA3943]/12 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 animate-fade-in">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-[var(--border)] bg-[var(--nav)]/85 backdrop-blur-xl px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="truncate">
              <p className="text-xs uppercase tracking-widest text-[var(--text-muted)] font-semibold">
                {isAdmin ? 'Admin Workspace' : isBroker ? 'Broker Workspace' : 'Investor Workspace'}
              </p>
              <p className="text-sm font-semibold text-[var(--text)] truncate">
                {user?.name || 'ARTHX Member'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="relative">
              <button
                onClick={() => setNotifOpen((p) => !p)}
                className="relative w-9 h-9 rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-center text-[var(--text-muted)] hover:text-[#16C784] transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#EA3943] text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 z-50 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden animate-slide-up">
                    <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
                      <span className="text-sm font-semibold">Announcements</span>
                      <span className="text-[11px] text-[var(--text-muted)]">{unreadCount} unread</span>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border)]">
                      {notifications.length === 0 ? (
                        <p className="p-6 text-center text-xs text-[var(--text-muted)]">No announcements right now.</p>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <div
                            key={n._id}
                            className={`p-4 text-xs transition-colors ${
                              n.isRead ? 'opacity-70' : 'bg-[#16C784]/[0.04]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-semibold text-[var(--text)]">{n.title}</p>
                              {!n.isRead && (
                                <button
                                  onClick={() => markRead(n._id)}
                                  title="Mark as read"
                                  className="text-[#16C784] hover:opacity-80 shrink-0"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                            <p className="text-[var(--text-muted)] mt-1 leading-relaxed">{n.message}</p>
                            <p className="text-[10px] text-[var(--text-muted)] mt-2">{formatRelativeTime(n.createdAt)}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <ThemeToggle />

            <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-[var(--border)]">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#16C784] to-teal-600 text-[#062116] font-bold text-xs flex items-center justify-center uppercase">
                {user?.name?.slice(0, 2) || 'AX'}
              </div>
              <div className="leading-tight">
                <p className="text-xs font-semibold text-[var(--text)]">{user?.name?.split(' ')[0]}</p>
                <p className="text-[10px] uppercase tracking-wider font-semibold text-[#16C784]">
                  {isAdmin ? 'Admin' : isBroker ? 'Broker' : 'User'}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto animate-fade-in">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
