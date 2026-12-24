import { useState } from 'react';
import { UserCircle, Lock, Save, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { apiRequest } from '../../services/api.js';
import { formatDateTime } from '../../utils/formatters.js';

export default function UserProfilePage() {
  const { user, updateUserState } = useAuth();
  const toast = useToast();

  const [profile, setProfile] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    country: user?.country || 'India',
    bio: user?.bio || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify(profile),
      });
      updateUserState(res.user);
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e) => {
    e.preventDefault();
    if (passwords.newPassword !== passwords.confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await apiRequest('/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        }),
      });
      toast.success(res.message);
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text)]">Account Profile</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          View your account details, update permitted profile fields, and manage your password.
        </p>
      </div>

      {/* Identity Card */}
      <div className="arthx-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#16C784] to-teal-600 text-[#062116] font-display font-extrabold text-xl flex items-center justify-center uppercase">
            {user?.name?.slice(0, 2) || 'US'}
          </div>
          <div>
            <h2 className="font-display text-xl font-bold">{user?.name}</h2>
            <p className="text-sm text-[var(--text-muted)]">{user?.email}</p>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">Member since {formatDateTime(user?.createdAt)}</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/12 border border-sky-400/25 px-3 py-1 text-xs font-bold uppercase text-sky-400">
          <ShieldCheck className="w-3.5 h-3.5" /> Read-Only User Role
        </span>
      </div>

      {/* Edit Profile */}
      <form onSubmit={handleProfileSave} className="arthx-card p-6 space-y-5">
        <div className="flex items-center gap-2">
          <UserCircle className="w-5 h-5 text-[#16C784]" />
          <h3 className="font-display font-bold text-lg">Personal Details</h3>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="arthx-label">Full Name</label>
            <input
              required
              value={profile.name}
              onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              className="arthx-input"
            />
          </div>
          <div>
            <label className="arthx-label">Email (Locked)</label>
            <input value={user?.email || ''} disabled className="arthx-input opacity-60 cursor-not-allowed" />
          </div>
          <div>
            <label className="arthx-label">Phone</label>
            <input
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              className="arthx-input"
            />
          </div>
          <div>
            <label className="arthx-label">Country</label>
            <input
              value={profile.country}
              onChange={(e) => setProfile({ ...profile, country: e.target.value })}
              className="arthx-input"
            />
          </div>
        </div>
        <div>
          <label className="arthx-label">Bio</label>
          <textarea
            rows={3}
            value={profile.bio}
            onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
            placeholder="Your market focus areas..."
            className="arthx-input resize-none"
          />
        </div>
        <button type="submit" disabled={savingProfile} className="arthx-btn-primary">
          <Save className="w-4 h-4" />
          {savingProfile ? 'Saving...' : 'Save Profile Changes'}
        </button>
      </form>

      {/* Change Password */}
      <form onSubmit={handlePasswordSave} className="arthx-card p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Lock className="w-5 h-5 text-[#16C784]" />
          <h3 className="font-display font-bold text-lg">Change Password</h3>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="arthx-label">Current Password</label>
            <input
              type="password"
              required
              value={passwords.currentPassword}
              onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
              className="arthx-input"
            />
          </div>
          <div>
            <label className="arthx-label">New Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={passwords.newPassword}
              onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
              className="arthx-input"
            />
          </div>
          <div>
            <label className="arthx-label">Confirm New</label>
            <input
              type="password"
              required
              value={passwords.confirmPassword}
              onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })}
              className="arthx-input"
            />
          </div>
        </div>
        <button type="submit" disabled={savingPassword} className="arthx-btn-secondary">
          <Lock className="w-4 h-4" />
          {savingPassword ? 'Updating...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
}
