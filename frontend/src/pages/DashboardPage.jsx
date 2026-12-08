import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiActivity,
  FiAlertOctagon,
  FiArrowRight,
  FiFileText,
  FiFolder,
  FiShare2,
  FiShield,
  FiUploadCloud
} from 'react-icons/fi';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatBytes, formatDateTime, getActionBadgeStyle } from '../utils/formatters.js';

export default function DashboardPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.get('/documents/dashboard/summary');
        if (active) setSummary(res.data.summary);
      } catch (err) {
        if (active) setError(getApiErrorMessage(err, 'Failed to load dashboard summary.'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">
        {error}
      </div>
    );
  }

  const stats = [
    {
      label: 'My Uploaded Documents',
      value: summary?.totalUploaded ?? 0,
      icon: FiFolder,
      accent: 'bg-blue-600/10 text-blue-600'
    },
    {
      label: 'Active Shares Granted',
      value: summary?.sharedWithOthers ?? 0,
      icon: FiShare2,
      accent: 'bg-emerald-600/10 text-emerald-600'
    },
    {
      label: 'Shared With Me',
      value: summary?.sharedWithMe ?? 0,
      icon: FiFileText,
      accent: 'bg-indigo-600/10 text-indigo-600'
    },
    {
      label: 'Blocked Access Attempts',
      value: summary?.blockedAttemptsOnMyDocs ?? 0,
      icon: FiAlertOctagon,
      accent: 'bg-rose-600/10 text-rose-600'
    }
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Security Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time overview of your encrypted vault, active permissions, and audit trail.
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition"
        >
          <FiUploadCloud className="h-4 w-4" />
          Quick Upload Document
        </Link>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div
              key={s.label}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm flex items-center justify-between"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {s.label}
                </p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900">{s.value}</p>
              </div>
              <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${s.accent}`}>
                <Icon className="h-6 w-6" aria-hidden="true" />
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Documents */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <FiFolder className="h-4 w-4 text-blue-600" /> Recent Documents
            </h2>
            <Link
              to="/my-documents"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              View all <FiArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {summary?.recentDocuments?.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No documents uploaded yet. Upload your first confidential file.
              </div>
            ) : (
              summary?.recentDocuments?.map((doc) => (
                <Link
                  key={doc.id}
                  to={`/documents/${doc.id}`}
                  className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50 transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {doc.originalName}
                    </p>
                    <p className="text-xs text-slate-500">
                      .{doc.extension.toUpperCase()} &bull; {formatBytes(doc.size)} &bull;{' '}
                      {formatDateTime(doc.createdAt)}
                    </p>
                  </div>
                  <span className="ml-3 shrink-0 rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                    Open
                  </span>
                </Link>
              ))
            )}
          </div>
        </section>

        {/* Security Activity Summary */}
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="font-semibold text-slate-900 flex items-center gap-2">
              <FiActivity className="h-4 w-4 text-emerald-600" /> Security Activity Summary
            </h2>
            <Link
              to="/audit-logs"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              Audit ledger <FiArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {summary?.recentActivity?.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                No security events recorded yet.
              </div>
            ) : (
              summary?.recentActivity?.map((item) => (
                <div key={item.auditId} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getActionBadgeStyle(
                          item.action
                        )}`}
                      >
                        {item.action}
                      </span>
                      <span className="text-xs text-slate-600 truncate">
                        {item.actor?.name || 'System'}
                      </span>
                    </div>
                    {item.document?.originalName && (
                      <p className="mt-1 text-xs text-slate-500 truncate">
                        Document: {item.document.originalName}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {formatDateTime(item.timestamp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 flex items-start gap-3">
        <FiShield className="h-5 w-5 text-blue-700 mt-0.5 shrink-0" />
        <p className="text-xs sm:text-sm text-blue-900 leading-relaxed">
          <strong>Zero-Trust Guarantee:</strong> All documents are private by default in isolated
          cloud storage. Every preview and download passes through server-side authorization and
          appends a SHA-256 hash-chained audit record.
        </p>
      </div>
    </div>
  );
}
