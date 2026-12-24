import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageLoader } from './StateFeedback.jsx';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { sessions, loading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) return <PageLoader />;

  const matchingSession = allowedRoles?.map((r) => sessions?.[r]).find(Boolean) || null;

  if (!matchingSession) {
    if (location.pathname.startsWith('/admin')) {
      return <Navigate to="/login?portal=broker" replace />;
    }
    const portal = location.pathname.startsWith('/broker') ? '?portal=broker' : '';
    return <Navigate to={`/login${portal}`} state={{ from: location.pathname }} replace />;
  }

  // Fallback role guard (should never hit when matchingSession resolves cleanly)
  const user = matchingSession;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const needsAdmin = allowedRoles.includes('admin') && !allowedRoles.includes('broker');
    const needsBroker = allowedRoles.includes('broker');
    const fallback =
      user.role === 'admin'
        ? '/admin/dashboard'
        : user.role === 'broker'
        ? '/broker/dashboard'
        : '/user/dashboard';

    const handleSwitchAccount = async () => {
      await logout();
      if (needsAdmin) {
        navigate('/admin/login', { replace: true });
        return;
      }
      const p = needsBroker ? '?portal=broker' : '?portal=user';
      navigate(`/login${p}`, {
        state: { from: location.pathname },
        replace: true,
      });
    };

    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text)] px-4 py-12">
        <div className="max-w-md w-full arthx-card p-8 text-center space-y-5 shadow-2xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EA3943]/12 border border-[#EA3943]/30 flex items-center justify-center text-[#EA3943]">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl font-extrabold">
              {needsAdmin ? 'Admin Access Required' : needsBroker ? 'Broker Access Required' : 'User Panel Only'}
            </h1>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              You are currently signed in as <span className="font-semibold text-[var(--text)]">{user.email}</span>{' '}
              ({user.role === 'admin' ? 'Admin' : user.role === 'broker' ? 'Broker' : 'User'} role).{' '}
              {needsAdmin
                ? 'Please sign in with an authorized Admin account to access the Admin Panel.'
                : needsBroker
                ? 'Please sign in with an authorized Broker account to access the Broker Console.'
                : 'This workspace is reserved for standard User accounts.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <Link to={fallback} className="arthx-btn-secondary flex-1 justify-center">
              <ArrowLeft className="w-4 h-4" />
              My Dashboard
            </Link>
            <button onClick={handleSwitchAccount} className="arthx-btn-primary flex-1 justify-center">
              <LogIn className="w-4 h-4" />
              {needsAdmin ? 'Admin Sign In' : needsBroker ? 'Broker Sign In' : 'User Sign In'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
