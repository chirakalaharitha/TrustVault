import { FiMail, FiShield, FiUser } from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';
import { formatDateTime } from '../utils/formatters.js';

export default function ProfilePage() {
  const { user } = useAuth();

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Account &amp; Security Profile</h1>
        <p className="mt-1 text-sm text-slate-600">
          Identity claims are always loaded fresh from MongoDB on every authenticated API request.
        </p>
      </div>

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
              <FiShield className="h-3.5 w-3.5" /> Role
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
    </div>
  );
}
