import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { IdCard, Lock } from 'lucide-react';
import api from '../../lib/api';
import { Card } from '../../components/ui/Card';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../auth/AuthContext';

export const MyProfilePage = () => {
  const { user, updateUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState({ fullName: '', email: '', role: '', department: '', phone: '', address: '' });
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '' });

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/users/profile');
      setProfile({
        fullName: data.fullName || '',
        email: data.email || '',
        role: data.role || '',
        department: data.department || '',
        phone: data.phone || '',
        address: data.address || ''
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const saveProfile = async (event) => {
    event.preventDefault();
    try {
      const { data } = await api.patch('/users/profile', {
        fullName: profile.fullName,
        phone: profile.phone,
        address: profile.address
      });
      updateUser({ ...user, fullName: data.fullName });
      toast.success('Profile updated');
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to update profile');
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    try {
      await api.patch('/users/profile/password', passwordForm);
      setPasswordForm({ currentPassword: '', newPassword: '' });
      toast.success('Password changed');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to change password');
    }
  };

  if (loading) return <LoadingState label="Loading profile..." />;

  const initials = String(profile.fullName || '')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-4">
      <Card>
        <div className="aurora-sweep rounded-2xl border border-blue-400/25 bg-[linear-gradient(135deg,#1d4ed8,#1e40af)] p-6 shadow-[0_8px_20px_rgba(37,99,235,0.24)]">
          <div className="flex items-center gap-4">
            <div className="rounded-full bg-gradient-to-br from-blue-300 to-blue-100 p-[2px]">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-900 text-lg font-bold text-white">{initials}</div>
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{profile.fullName}</p>
              <span className="ds-badge ds-badge-info mt-1 inline-block">{profile.role || 'end_user'}</span>
            </div>
          </div>
        </div>
      </Card>

      <Card title={<span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[linear-gradient(135deg,#2563eb,#60a5fa)] text-white"><IdCard className="h-4 w-4" /></span>My Profile</span>}>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={saveProfile}>
          <input
            className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
            value={profile.fullName}
            onChange={(e) => setProfile((prev) => ({ ...prev, fullName: e.target.value }))}
            placeholder="Full Name"
            required
          />
          <input className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2" value={profile.email} disabled />

          <div className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2 text-sm">
            Role: <span className="rounded bg-indigo-500/30 px-2 py-0.5 ml-1">{profile.role}</span>
          </div>
          <input className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2" value={profile.department} disabled />

          <input
            className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
            value={profile.phone}
            onChange={(e) => setProfile((prev) => ({ ...prev, phone: e.target.value }))}
            placeholder="Phone"
          />
          <input
            className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
            value={profile.address}
            onChange={(e) => setProfile((prev) => ({ ...prev, address: e.target.value }))}
            placeholder="Address"
          />

          <button className="rounded-lg bg-[linear-gradient(135deg,#2563eb,#60a5fa)] px-4 py-2 text-sm font-medium text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] md:col-span-2">Save Changes</button>
        </form>
      </Card>

      <Card title={<span className="inline-flex items-center gap-2"><span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[linear-gradient(135deg,#d97706,#f59e0b)] text-white"><Lock className="h-4 w-4" /></span>Change Password</span>}>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={changePassword}>
          <input
            type="password"
            className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
            value={passwordForm.currentPassword}
            onChange={(e) => setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
            placeholder="Current Password"
            required
          />
          <input
            type="password"
            className="rounded-lg border border-ds-border bg-slate-900 px-3 py-2"
            value={passwordForm.newPassword}
            onChange={(e) => setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))}
            placeholder="New Password"
            required
          />
          <button className="rounded-lg bg-[linear-gradient(135deg,#2563eb,#60a5fa)] px-4 py-2 text-sm font-medium text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)] md:col-span-2">Update Password</button>
        </form>
      </Card>
    </div>
  );
};
