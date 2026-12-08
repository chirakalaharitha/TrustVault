import { useState } from 'react';
import { FiCheck, FiEye, FiEyeOff, FiKey, FiMail, FiShield, FiUser } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext.jsx';
import { api, getApiErrorMessage, setAuthToken } from '../services/api.js';
import { formatDateTime } from '../utils/formatters.js';

export default function ProfilePage() {
  const { user, updateUserState } = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.patch('/auth/profile', { name });
      updateUserState(res.data.user);
      toast.success('Profile updated successfully.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update profile.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const res = await api.post('/auth/change-password', {
        currentPassword,
        newPassword
      });
      if (res.data.token) {
        setAuthToken(res.data.token);
      }
      updateUserState(res.data.user);
      setCurrentPassword('');
      setNewPassword('');
      toast.success('Password changed. All previous sessions were invalidated.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to change password.'));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Account &amp; Security Profile</h1>
        <p className="mt-1 text-sm text-slate-600">
          Identity claims are always loaded fresh from MongoDB on every authenticated API request.
        </p>
      </div>

      {/* Account Overview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white text-xl font-bold">
            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">{user?.name}</h2>
            <p className="text-sm text-slate-500">{user?.email}</p>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
            <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
              <FiUser className="h-3.5 w-3.5" /> Account ID
            </dt>
            <dd className="mt-1 font-mono text-xs text-slate-800 break-all">{user?.id}</dd>
          </div>

          <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
            <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
              <FiShield className="h-3.5 w-3.5" /> Role (Server-Managed)
            </dt>
            <dd className="mt-1 font-semibold text-slate-900">{user?.role}</dd>
          </div>

          <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
            <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-500">
              <FiMail className="h-3.5 w-3.5" /> Verified Email
            </dt>
            <dd className="mt-1 text-slate-800">{user?.email}</dd>
          </div>

          <div className="rounded-xl bg-slate-50 p-4 border border-slate-200">
            <dt className="text-xs font-semibold uppercase text-slate-500">Member Since</dt>
            <dd className="mt-1 text-slate-800">{formatDateTime(user?.createdAt)}</dd>
          </div>
        </dl>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Basic Profile Update Form */}
        <form
          onSubmit={handleUpdateProfile}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900">Update Profile Details</h2>
          <div>
            <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700">
              Display Name
            </label>
            <input
              id="profile-name"
              name="name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              autocomplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="tv-input mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile || name.trim().length < 2}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <FiCheck className="h-4 w-4" />
            <span>{savingProfile ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </form>

        {/* Change Password Form */}
        <form
          onSubmit={handleChangePassword}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FiKey className="h-4 w-4 text-blue-600" /> Rotate Password
          </h2>

          <div>
            <label htmlFor="cur-pass" className="block text-sm font-medium text-slate-700">
              Current Password
            </label>
            <div className="relative mt-1">
              <input
                id="cur-pass"
                type={showCurrent ? 'text' : 'password'}
                required
                autocomplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="tv-input w-full rounded-lg border border-slate-300 pl-3.5 pr-10 py-2 text-slate-900"
              />
              <button
                type="button"
                aria-pressed={showCurrent}
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-700"
              >
                {showCurrent ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="new-pass" className="block text-sm font-medium text-slate-700">
              New Password
            </label>
            <span id="new-pass-rules" className="block text-xs text-slate-500">
              Min 8 chars, upper, lower, and number.
            </span>
            <div className="relative mt-1">
              <input
                id="new-pass"
                type={showNew ? 'text' : 'password'}
                required
                minLength={8}
                pattern="(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{8,}"
                autocomplete="new-password"
                aria-describedby="new-pass-rules"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="tv-input w-full rounded-lg border border-slate-300 pl-3.5 pr-10 py-2 text-slate-900"
              />
              <button
                type="button"
                aria-pressed={showNew}
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-700"
              >
                {showNew ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0b1628] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <FiKey className="h-4 w-4" />
            <span>{savingPassword ? 'Updating...' : 'Update Password'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
