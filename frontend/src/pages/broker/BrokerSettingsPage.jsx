import { useEffect, useState } from 'react';
import { Settings, UserCircle, Lock, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { apiRequest } from '../../services/api.js';

export default function BrokerSettingsPage() {
  const { user, updateUserState } = useAuth();
  const toast = useToast();

  const [site, setSite] = useState({
    siteName: 'ARTHX',
    tagline: 'Smarter Insights. Better Market Visibility.',
    supportEmail: 'support@arthx.market',
    allowUserRegistration: true,
    maintenanceMode: false,
    disclaimerText: '',
    dataRefreshIntervalSec: 60,
  });
  const [profile, setProfile] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    department: user?.department || '',
    licenseNumber: user?.licenseNumber || '',
  });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [saving, setSaving] = useState('');

  useEffect(() => {
    apiRequest('/market/config')
      .then((res) => {
        if (res.data?.platformSettings) setSite(res.data.platformSettings);
      })
      .catch(() => {});
  }, []);

  const saveWebsite = async (e) => {
    e.preventDefault();
    setSaving('site');
    try {
      const res = await apiRequest('/market/config', {
        method: 'PUT',
        body: JSON.stringify({ platformSettings: site }),
      });
      toast.success(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving('');
    }
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving('profile');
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
      setSaving('');
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    if (passwords.newPassword !== passwords.confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    setSaving('password');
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
      setSaving('');
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Settings</h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">Manage ARTHX website configuration, broker profile, and security credentials.</p>
      </div>

      {/* Website Settings */}
      <form onSubmit={saveWebsite} className="arthx-card p-6 space-y-4">
        <h2 className="font-display font-bold text-lg flex items-center gap-2">
          <Settings className="w-5 h-5 text-[#16C784]" /> Website Settings
        </h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className="arthx-label">Platform Name</label><input value={site.siteName} onChange={(e) => setSite({ ...site, siteName: e.target.value })} className="arthx-input" /></div>
          <div><label className="arthx-label">Support Email</label><input type="email" value={site.supportEmail} onChange={(e) => setSite({ ...site, supportEmail: e.target.value })} className="arthx-input" /></div>
          <div className="sm:col-span-2"><label className="arthx-label">Tagline</label><input value={site.tagline} onChange={(e) => setSite({ ...site, tagline: e.target.value })} className="arthx-input" /></div>
          <div className="sm:col-span-2"><label className="arthx-label">Platform Disclaimer</label><textarea rows={2} value={site.disclaimerText} onChange={(e) => setSite({ ...site, disclaimerText: e.target.value })} className="arthx-input resize-none" /></div>
        </div>
        <div className="flex flex-wrap gap-6 pt-1">
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={site.allowUserRegistration} onChange={(e) => setSite({ ...site, allowUserRegistration: e.target.checked })} className="accent-[#16C784] w-4 h-4" />
            Allow new user registrations
          </label>
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={site.maintenanceMode} onChange={(e) => setSite({ ...site, maintenanceMode: e.target.checked })} className="accent-[#16C784] w-4 h-4" />
            Maintenance mode banner
          </label>
        </div>
        <button type="submit" disabled={saving === 'site'} className="arthx-btn-primary">
          <Save className="w-4 h-4" /> {saving === 'site' ? 'Saving...' : 'Save Website Settings'}
        </button>
      </form>

      {/* Broker Profile */}
      <form onSubmit={saveProfile} className="arthx-card p-6 space-y-4">
        <h2 className="font-display font-bold text-lg flex items-center gap-2">
          <UserCircle className="w-5 h-5 text-[#16C784]" /> Broker Profile
        </h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className="arthx-label">Full Name</label><input required value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} className="arthx-input" /></div>
          <div><label className="arthx-label">Phone</label><input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="arthx-input" /></div>
          <div><label className="arthx-label">Department</label><input value={profile.department} onChange={(e) => setProfile({ ...profile, department: e.target.value })} className="arthx-input" /></div>
          <div><label className="arthx-label">License Number</label><input value={profile.licenseNumber} onChange={(e) => setProfile({ ...profile, licenseNumber: e.target.value })} className="arthx-input" /></div>
        </div>
        <button type="submit" disabled={saving === 'profile'} className="arthx-btn-secondary">
          <Save className="w-4 h-4" /> {saving === 'profile' ? 'Saving...' : 'Update Broker Profile'}
        </button>
      </form>

      {/* Security */}
      <form onSubmit={savePassword} className="arthx-card p-6 space-y-4">
        <h2 className="font-display font-bold text-lg flex items-center gap-2">
          <Lock className="w-5 h-5 text-[#16C784]" /> Security Settings
        </h2>
        <div className="grid sm:grid-cols-3 gap-4">
          <div><label className="arthx-label">Current Password</label><input type="password" required value={passwords.currentPassword} onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })} className="arthx-input" /></div>
          <div><label className="arthx-label">New Password</label><input type="password" required minLength={8} value={passwords.newPassword} onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })} className="arthx-input" /></div>
          <div><label className="arthx-label">Confirm Password</label><input type="password" required value={passwords.confirmPassword} onChange={(e) => setPasswords({ ...passwords, confirmPassword: e.target.value })} className="arthx-input" /></div>
        </div>
        <button type="submit" disabled={saving === 'password'} className="arthx-btn-secondary">
          <Lock className="w-4 h-4" /> {saving === 'password' ? 'Updating...' : 'Change Password'}
        </button>
      </form>
    </div>
  );
}
