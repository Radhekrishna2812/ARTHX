import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, ShieldCheck, User, Shield } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import Logo from '../../components/common/Logo.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [accountType, setAccountType] = useState(
    searchParams.get('portal') === 'broker' ? 'broker' : 'user'
  );
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    country: 'India',
    department: 'Market Operations',
    licenseNumber: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        accountType,
        ...(accountType === 'broker'
          ? { department: form.department, licenseNumber: form.licenseNumber }
          : { country: form.country }),
      };
      const account = await register(payload);
      toast.success(
        `Welcome to ARTHX, ${account.name}! (${account.role === 'broker' ? 'Broker' : 'User'})`
      );
      navigate(account.role === 'broker' ? '/broker/dashboard' : '/user/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const isBroker = accountType === 'broker';

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-12">
      <div className="max-w-xl w-full arthx-card p-6 sm:p-10 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <Logo />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)] mt-1">
            {isBroker ? 'Create Your Broker Account' : 'Create Your User Account'}
          </h1>
          <p className="text-sm text-[var(--text-muted)] max-w-md">
            {isBroker
              ? 'Get full management access to stocks, companies, indices, prices, news, users, and platform analytics.'
              : 'Get read-only access to all market listings, indices, historical charts, news, and a personal watchlist.'}
          </p>
        </div>

        {/* Account Type Selector */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)]">
          <button
            type="button"
            onClick={() => setAccountType('user')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all ${
              !isBroker
                ? 'bg-[#16C784] text-[#062116] shadow'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <User className="w-4 h-4" /> User
          </button>
          <button
            type="button"
            onClick={() => setAccountType('broker')}
            className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition-all ${
              isBroker
                ? 'bg-[#16C784] text-[#062116] shadow'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <Shield className="w-4 h-4" /> Broker
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-[#EA3943]/40 bg-[#EA3943]/10 px-4 py-3 text-xs font-medium text-[#EA3943]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="arthx-label">Full Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={isBroker ? 'Arjun Mehta' : 'Riya Patel'}
              className="arthx-input"
            />
          </div>

          <div>
            <label className="arthx-label">Email Address</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder={isBroker ? 'broker@example.com' : 'riya@example.com'}
              className="arthx-input"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="arthx-label">Phone (Optional)</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98200 12345"
                className="arthx-input"
              />
            </div>
            {isBroker ? (
              <div>
                <label className="arthx-label">Department (Optional)</label>
                <input
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="Market Operations"
                  className="arthx-input"
                />
              </div>
            ) : (
              <div>
                <label className="arthx-label">Country</label>
                <input
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  placeholder="India"
                  className="arthx-input"
                />
              </div>
            )}
          </div>

          {isBroker && (
            <div>
              <label className="arthx-label">License Number (Optional)</label>
              <input
                value={form.licenseNumber}
                onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
                placeholder="e.g. ARTHX-BRK-101"
                className="arthx-input"
              />
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="arthx-label">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Min. 8 characters"
                  className="arthx-input pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div>
              <label className="arthx-label">Confirm Password</label>
              <input
                type="password"
                required
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                placeholder="Re-enter password"
                className="arthx-input"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#16C784]/10 border border-[#16C784]/25 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[var(--text-muted)]">
            <ShieldCheck className="w-4 h-4 text-[#16C784] shrink-0" />
            <span>
              {isBroker
                ? 'This account will be registered with Broker Console access (non-primary).'
                : 'This account will receive standard read-only User access and a personal watchlist.'}
            </span>
          </div>

          <button type="submit" disabled={submitting} className="arthx-btn-primary w-full py-3">
            {submitting
              ? 'Creating Account...'
              : isBroker
              ? 'Create Broker Account'
              : 'Create User Account'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <p className="text-center text-sm text-[var(--text-muted)]">
          Already have an account?{' '}
          <Link
            to={isBroker ? '/login?portal=broker' : '/login'}
            className="font-semibold text-[#16C784] hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
