import { useCallback, useEffect, useId, useState } from 'react';
import {
  FiActivity,
  FiAlertTriangle,
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiFileText,
  FiSearch,
  FiShield,
  FiUsers
} from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatBytes, formatDateTime, getActionBadgeStyle } from '../utils/formatters.js';

const ACTIONS = [
  'ALL',
  'LOGIN',
  'LOGOUT',
  'PROFILE_UPDATE',
  'UPLOAD',
  'SHARE',
  'PERMISSION_UPDATE',
  'REVOKE',
  'VIEW',
  'DOWNLOAD',
  'DELETE',
  'FAILED_ACCESS_ATTEMPT'
];

export default function AdminDashboardPage() {
  const usersCaptionId = useId();
  const auditCaptionId = useId();

  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('audit');

  const [auditSearch, setAuditSearch] = useState('');
  const [auditAction, setAuditAction] = useState('ALL');
  const [auditPage, setAuditPage] = useState(1);
  const [auditPagination, setAuditPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const loadStaticOverview = useCallback(async () => {
    try {
      const [ovRes, usrRes, docRes] = await Promise.all([
        api.get('/admin/overview'),
        api.get('/admin/users'),
        api.get('/admin/documents')
      ]);
      setOverview(ovRes.data.overview);
      setUsers(usrRes.data.users || []);
      setDocuments(docRes.data.documents || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load admin console.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    try {
      const res = await api.get('/admin/audit-logs', {
        params: {
          page: auditPage,
          limit: 20,
          action: auditAction,
          search: auditSearch.trim() || undefined
        }
      });
      setAuditLogs(res.data.logs || []);
      setAuditPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load admin audit logs.'));
    }
  }, [auditPage, auditAction, auditSearch]);

  useEffect(() => {
    loadStaticOverview();
  }, [loadStaticOverview]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  if (loading) {
    return <div className="h-72 animate-pulse rounded-2xl bg-slate-200" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Admin Security Console</h1>
        <p className="mt-1 text-sm text-slate-600">
          System-wide telemetry, user governance, and global SHA-256 hash-chain audit verification.
        </p>
      </div>

      {overview && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase">Total Users</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">{overview.totalUsers}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase">Documents</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-900">
                {overview.totalDocuments}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase">Active Shares</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-700">
                {overview.activeShares}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase">Revoked Shares</p>
              <p className="mt-1 text-2xl font-extrabold text-slate-700">
                {overview.revokedShares}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase">Blocked Attempts</p>
              <p className="mt-1 text-2xl font-extrabold text-red-700">
                {overview.failedAccessAttempts}
              </p>
            </div>
          </div>

          <div
            className={`flex items-center gap-3 rounded-xl border px-5 py-3.5 ${
              overview.auditIntegrity?.valid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-300 bg-red-50 text-red-900'
            }`}
          >
            {overview.auditIntegrity?.valid ? (
              <FiCheckCircle className="h-5 w-5 text-emerald-600" />
            ) : (
              <FiAlertTriangle className="h-5 w-5 text-red-600" />
            )}
            <div className="text-sm">
              <strong>
                Global Audit Ledger:{' '}
                {overview.auditIntegrity?.valid ? 'Verified Intact' : 'Integrity Violation'}
              </strong>{' '}
              ({overview.auditIntegrity?.totalEntriesChecked || 0} chained events checked)
            </div>
          </div>
        </>
      )}

      <div className="flex gap-2 border-b border-slate-200 overflow-x-auto">
        {[
          { id: 'audit', label: 'System Audit Logs', icon: FiActivity },
          { id: 'users', label: `Users (${users.length})`, icon: FiUsers },
          { id: 'docs', label: `Documents Metadata (${documents.length})`, icon: FiFileText }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                tab === t.id
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'audit' && (
        <div className="space-y-4">
          <search>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAuditPage(1);
                loadAuditLogs();
              }}
              className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
            >
              <div className="sm:col-span-2">
                <label htmlFor="admin-audit-search" className="block text-xs font-medium text-slate-600">
                  Search system audit events
                </label>
                <div className="relative mt-1">
                  <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-audit-search"
                    type="search"
                    value={auditSearch}
                    onChange={(e) => {
                      setAuditSearch(e.target.value);
                      setAuditPage(1);
                    }}
                    placeholder="Filename, document ID, recipient..."
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-audit-action" className="block text-xs font-medium text-slate-600">
                  Action
                </label>
                <select
                  id="admin-audit-action"
                  value={auditAction}
                  onChange={(e) => {
                    setAuditAction(e.target.value);
                    setAuditPage(1);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {ACTIONS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </form>
          </search>

          <div tabIndex={0} role="region" aria-labelledby={auditCaptionId} className="tv-table-wrapper">
            <table className="tv-table">
              <caption id={auditCaptionId} className="visually-hidden">
                System-wide audit logs
              </caption>
              <thead>
                <tr>
                  <th scope="col">Seq</th>
                  <th scope="col">Action</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Document</th>
                  <th scope="col">Timestamp</th>
                  <th scope="col">Integrity</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.auditId}>
                    <th scope="row" className="font-mono text-xs">
                      #{log.sequence}
                    </th>
                    <td data-label="Action">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[11px] font-semibold ${getActionBadgeStyle(
                          log.action
                        )}`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td data-label="Actor" className="text-xs">
                      {log.actor?.email || log.metadata?.attemptedEmail || 'Anonymous'}
                    </td>
                    <td data-label="Document" className="text-xs truncate max-w-[180px]">
                      {log.document?.originalName || '—'}
                    </td>
                    <td data-label="Timestamp" className="text-xs whitespace-nowrap">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td data-label="Integrity" className="text-xs font-semibold">
                      {log.verification?.entryValid ? (
                        <span className="text-emerald-700">Valid</span>
                      ) : (
                        <span className="text-red-700">Tampered</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {auditPagination.page} of {auditPagination.totalPages} ({auditPagination.total} logs)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={auditPage <= 1}
                onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                <FiChevronLeft className="h-4 w-4" /> Prev
              </button>
              <button
                type="button"
                disabled={auditPage >= auditPagination.totalPages}
                onClick={() => setAuditPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Next <FiChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div tabIndex={0} role="region" aria-labelledby={usersCaptionId} className="tv-table-wrapper">
          <table className="tv-table">
            <caption id={usersCaptionId} className="visually-hidden">
              Registered users
            </caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Joined</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <th scope="row">{u.name}</th>
                  <td data-label="Email">{u.email}</td>
                  <td data-label="Role">
                    <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold">
                      <FiShield className="h-3 w-3" /> {u.role}
                    </span>
                  </td>
                  <td data-label="Joined" className="text-xs text-slate-600">
                    {formatDateTime(u.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'docs' && (
        <div className="tv-table-wrapper">
          <table className="tv-table">
            <thead>
              <tr>
                <th scope="col">Document Name</th>
                <th scope="col">Owner</th>
                <th scope="col">Size</th>
                <th scope="col">Uploaded</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((d) => (
                <tr key={d.id}>
                  <th scope="row">{d.originalName}</th>
                  <td data-label="Owner" className="text-xs">
                    {d.owner?.email}
                  </td>
                  <td data-label="Size" className="text-xs">
                    {formatBytes(d.size)}
                  </td>
                  <td data-label="Uploaded" className="text-xs">
                    {formatDateTime(d.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
