import { Routes, Route, Navigate } from 'react-router-dom';
import PublicLayout from '../layouts/PublicLayout.jsx';
import DashboardLayout from '../layouts/DashboardLayout.jsx';
import ProtectedRoute from '../components/common/ProtectedRoute.jsx';

// Public Pages
import HomePage from '../pages/public/HomePage.jsx';
import AboutPage from '../pages/public/AboutPage.jsx';
import MarketOverviewPage from '../pages/public/MarketOverviewPage.jsx';
import StockListingsPage from '../pages/public/StockListingsPage.jsx';
import CompanyDirectoryPage from '../pages/public/CompanyDirectoryPage.jsx';
import MarketNewsPage from '../pages/public/MarketNewsPage.jsx';
import ContactPage from '../pages/public/ContactPage.jsx';
import LoginPage from '../pages/public/LoginPage.jsx';
import RegisterPage from '../pages/public/RegisterPage.jsx';

// User Panel Pages (View-only trading + personal watchlist/profile)
import UserDashboard from '../pages/user/UserDashboard.jsx';
import MyTradingHistoryPage from '../pages/user/MyTradingHistoryPage.jsx';
import StockDetailsPage from '../pages/user/StockDetailsPage.jsx';
import UserMarketIndices from '../pages/user/UserMarketIndices.jsx';
import MarketMoversPage from '../pages/user/MarketMoversPage.jsx';
import WatchlistPage from '../pages/user/WatchlistPage.jsx';
import MarketHistoryPage from '../pages/user/MarketHistoryPage.jsx';
import UserProfilePage from '../pages/user/UserProfilePage.jsx';

// Broker Panel Pages
import BrokerDashboard from '../pages/broker/BrokerDashboard.jsx';
import ExecuteTradePage from '../pages/broker/ExecuteTradePage.jsx';
import StockManagementPage from '../pages/broker/StockManagementPage.jsx';
import CompanyManagementPage from '../pages/broker/CompanyManagementPage.jsx';
import MarketManagementPage from '../pages/broker/MarketManagementPage.jsx';
import PriceManagementPage from '../pages/broker/PriceManagementPage.jsx';
import IndexManagementPage from '../pages/broker/IndexManagementPage.jsx';
import UserManagementPage from '../pages/broker/UserManagementPage.jsx';
import BrokerManagementPage from '../pages/broker/BrokerManagementPage.jsx';
import NewsManagementPage from '../pages/broker/NewsManagementPage.jsx';
import ReportsAnalyticsPage from '../pages/broker/ReportsAnalyticsPage.jsx';
import NotificationsManagementPage from '../pages/broker/NotificationsManagementPage.jsx';
import ActivityLogsPage from '../pages/broker/ActivityLogsPage.jsx';
import BrokerSettingsPage from '../pages/broker/BrokerSettingsPage.jsx';

// Admin Panel Pages
import AdminLoginPage from '../pages/admin/AdminLoginPage.jsx';
import AdminDashboard from '../pages/admin/AdminDashboard.jsx';
import AdminUsersPage from '../pages/admin/AdminUsersPage.jsx';
import AdminBrokersPage from '../pages/admin/AdminBrokersPage.jsx';
import AdminTradingSchedulePage from '../pages/admin/AdminTradingSchedulePage.jsx';
import AdminTransactionsPage from '../pages/admin/AdminTransactionsPage.jsx';

export default function AppRoutes() {
  return (
    <Routes>
      {/* Public Website */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/market-overview" element={<MarketOverviewPage />} />
        <Route path="/stocks" element={<StockListingsPage baseDetailPath="/stocks" />} />
        <Route path="/stocks/:symbol" element={<StockDetailsPage backPath="/stocks" />} />
        <Route path="/companies" element={<CompanyDirectoryPage />} />
        <Route path="/news" element={<MarketNewsPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      {/* Protected User Panel */}
      <Route
        path="/user"
        element={
          <ProtectedRoute allowedRoles={['user']}>
            <DashboardLayout mode="user" />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/user/dashboard" replace />} />
        <Route path="dashboard" element={<UserDashboard />} />
        <Route path="profit-loss" element={<MyTradingHistoryPage />} />
        <Route path="trading-history" element={<MyTradingHistoryPage />} />
        <Route
          path="stocks"
          element={
            <StockListingsPage
              baseDetailPath="/user/stocks"
              heading="Stock Market"
              subheading="Read-only complete listing with search, exchange/sector filters, and sorting."
            />
          }
        />
        <Route path="stocks/:symbol" element={<StockDetailsPage backPath="/user/stocks" />} />
        <Route path="indices" element={<UserMarketIndices />} />
        <Route path="gainers" element={<MarketMoversPage mode="gainers" />} />
        <Route path="losers" element={<MarketMoversPage mode="losers" />} />
        <Route path="news" element={<MarketNewsPage embedded />} />
        <Route path="watchlist" element={<WatchlistPage />} />
        <Route path="history" element={<MarketHistoryPage />} />
        <Route path="profile" element={<UserProfilePage />} />
      </Route>

      {/* Protected Broker Panel */}
      <Route
        path="/broker"
        element={
          <ProtectedRoute allowedRoles={['broker']}>
            <DashboardLayout mode="broker" />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/broker/dashboard" replace />} />
        <Route path="dashboard" element={<BrokerDashboard />} />
        <Route path="execute-trade" element={<ExecuteTradePage />} />
        <Route path="buy" element={<ExecuteTradePage initialType="BUY" />} />
        <Route path="sell" element={<ExecuteTradePage initialType="SELL" />} />
        <Route path="stocks" element={<StockManagementPage />} />
        <Route path="companies" element={<CompanyManagementPage />} />
        <Route path="markets" element={<MarketManagementPage />} />
        <Route path="prices" element={<PriceManagementPage />} />
        <Route path="indices" element={<IndexManagementPage />} />
        <Route path="users" element={<UserManagementPage />} />
        <Route path="brokers" element={<BrokerManagementPage />} />
        <Route path="news" element={<NewsManagementPage />} />
        <Route path="reports" element={<ReportsAnalyticsPage />} />
        <Route path="notifications" element={<NotificationsManagementPage />} />
        <Route path="activity-logs" element={<ActivityLogsPage />} />
        <Route path="settings" element={<BrokerSettingsPage />} />
      </Route>

      {/* Hidden Dedicated Admin Login (not linked on public website) */}
      <Route path="/admin/login" element={<AdminLoginPage />} />

      {/* Protected Admin Panel */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <DashboardLayout mode="admin" />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="users" element={<AdminUsersPage />} />
        <Route path="brokers" element={<AdminBrokersPage />} />
        <Route path="stocks" element={<StockManagementPage />} />
        <Route path="schedule" element={<AdminTradingSchedulePage />} />
        <Route path="transactions" element={<AdminTransactionsPage />} />
        <Route path="audit-logs" element={<ActivityLogsPage />} />
        <Route path="settings" element={<BrokerSettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
