import { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Shield, User, ArrowRight, Lock } from 'lucide-react';
import Logo from '../../components/common/Logo.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const initialPortal =
    searchParams.get('portal') === 'broker' || location.state?.from?.startsWith('/broker')
      ? 'broker'
      : 'user';

  const [portal, setPortal] = useState(initialPortal);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (searchParams.get('portal') === 'broker' || location.state?.from?.startsWith('/broker')) {
      setPortal('broker');
    } else if (searchParams.get('portal') === 'user') {
      setPortal('user');
    }
  }, [searchParams, location.state]);

  const fillDemo = (targetPortal, demoEmail, demoPassword) => {
    setPortal(targetPortal);
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const account = await login({ email, password, portal });
      toast.success(`Signed in as ${account.name} (${account.role === 'admin' ? 'Admin' : account.role === 'broker' ? 'Broker' : 'User'})`);
      const redirectTo =
        account.role === 'admin'
          ? location.state?.from?.startsWith('/admin')
            ? location.state.from
            : '/admin/dashboard'
          : account.role === 'broker'
          ? location.state?.from?.startsWith('/broker')
            ? location.state.from
            : '/broker/dashboard'
          : location.state?.from?.startsWith('/user')
          ? location.state.from
          : '/user/dashboard';
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-12">
      <div className="max-w-5xl w-full grid lg:grid-cols-12 rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden shadow-2xl">
        {/* Left brand panel */}
        <div className="hidden lg:flex lg:col-span-5 flex-col justify-between p-10 bg-gradient-to-br from-[#101827] via-[#132033] to-[#0E2421] text-white relative overflow-hidden">
          <div className="pointer-events-none absolute -bottom-20 -right-20 w-72 h-72 rounded-full bg-[#16C784]/20 blur-[90px]" />
          <Logo />
          <div className="space-y-4 relative z-10">
            <h2 className="font-display text-3xl font-extrabold leading-tight">
              Smarter Insights. Better Market Visibility.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Access your personalized read-only market watchlist or manage platform equities, indices, companies, and news inside the Broker console.
            </p>
            <div className="pt-4 space-y-2.5 text-xs text-slate-300">
              <button
                type="button"
                onClick={() => fillDemo('user', 'user@arthx.market', 'User@123')}
                className="w-full text-left rounded-xl bg-white/5 border border-white/10 hover:border-[#16C784]/50 p-3 transition-colors"
              >
                <p className="font-semibold text-[#16C784] mb-1">Seeded User Account (Demo) · Click to fill</p>
                <p>Email: <span className="font-mono">user@arthx.market</span></p>
                <p>Password: <span className="font-mono">User@123</span></p>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('broker', 'broker@arthx.market', 'Broker@123')}
                className="w-full text-left rounded-xl bg-white/5 border border-white/10 hover:border-sky-400/50 p-3 transition-colors"
              >
                <p className="font-semibold text-sky-400 mb-1">Seeded Broker Account (Demo) · Click to fill</p>
                <p>Email: <span className="font-mono">broker@arthx.market</span></p>
                <p>Password: <span className="font-mono">Broker@123</span></p>
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 flex items-center gap-1.5 relative z-10">
            <Lock className="w-3.5 h-3.5 text-[#16C784]" /> Protected with JWT &amp; bcrypt hashing
          </p>
        </div>

        {/* Right sign-in form */}
        <div className="lg:col-span-7 p-6 sm:p-10 space-y-6">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)]">Sign In to ARTHX</h1>
            <p className="text-sm text-[var(--text-muted)] mt-1">Select your workspace role and enter your credentials.</p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)]">
            <button
              type="button"
              onClick={() => setPortal('user')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                portal === 'user'
                  ? 'bg-[#16C784] text-[#062116] shadow'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <User className="w-4 h-4" /> User Login
            </button>
            <button
              type="button"
              onClick={() => setPortal('broker')}
              className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                portal === 'broker'
                  ? 'bg-[#16C784] text-[#062116] shadow'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Shield className="w-4 h-4" /> Broker Login
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-[#EA3943]/40 bg-[#EA3943]/10 px-4 py-3 text-xs font-medium text-[#EA3943]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="arthx-label">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={portal === 'broker' ? 'broker@arthx.market' : 'user@arthx.market'}
                className="arthx-input"
              />
            </div>

            <div>
              <label className="arthx-label">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="arthx-input pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={submitting} className="arthx-btn-primary w-full py-3">
              {submitting ? 'Authenticating...' : `Sign In as ${portal === 'broker' ? 'Broker' : 'User'}`}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <p className="text-center text-sm text-[var(--text-muted)]">
            New to ARTHX?{' '}
            <Link to="/register" className="font-semibold text-[#16C784] hover:underline">
              Create a User account
            </Link>
          </p>

          <div className="lg:hidden grid sm:grid-cols-2 gap-2.5 pt-2 text-xs">
            <button
              type="button"
              onClick={() => fillDemo('user', 'user@arthx.market', 'User@123')}
              className="text-left rounded-xl bg-[var(--surface-elevated)] border border-[var(--border)] hover:border-[#16C784]/50 p-3 transition-colors"
            >
              <p className="font-semibold text-[#16C784] mb-0.5">Demo User · Fill</p>
              <p className="font-mono text-[var(--text-muted)] truncate">user@arthx.market</p>
              <p className="font-mono text-[var(--text-muted)]">User@123</p>
            </button>
            <button
              type="button"
              onClick={() => fillDemo('broker', 'broker@arthx.market', 'Broker@123')}
              className="text-left rounded-xl bg-[var(--surface-elevated)] border border-[var(--border)] hover:border-sky-400/50 p-3 transition-colors"
            >
              <p className="font-semibold text-sky-400 mb-0.5">Demo Broker · Fill</p>
              <p className="font-mono text-[var(--text-muted)] truncate">broker@arthx.market</p>
              <p className="font-mono text-[var(--text-muted)]">Broker@123</p>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
