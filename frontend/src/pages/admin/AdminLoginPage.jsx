import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, ArrowRight, ShieldCheck } from 'lucide-react';
import Logo from '../../components/common/Logo.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

export default function AdminLoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const account = await login({ username: username.trim(), password, portal: 'admin' });
      toast.success(`Welcome, ${account.name}.`);
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text)] px-4 py-12">
      <div className="max-w-md w-full arthx-card p-8 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <Logo />
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#16C784]/35 bg-[#16C784]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#16C784]">
            <ShieldCheck className="w-3.5 h-3.5" /> Broker Verification
          </div>
          <h1 className="font-display text-2xl font-extrabold">Desk Access</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Enter your authorized desk username and password.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#EA3943]/40 bg-[#EA3943]/10 px-4 py-3 text-xs font-medium text-[#EA3943]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="arthx-label">Username</label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              className="arthx-input"
            />
          </div>

          <div>
            <label className="arthx-label">Password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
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
            <Lock className="w-4 h-4" />
            {submitting ? 'Verifying...' : 'Sign In'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
