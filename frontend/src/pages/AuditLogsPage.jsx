import { useCallback, useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiChevronLeft,
  FiChevronRight,
  FiRefreshCw,
  FiSearch,
  FiShield
} from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatDateTime, getActionBadgeStyle } from '../utils/formatters.js';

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

export default function AuditLogsPage() {
  const captionId = useId();
  const [searchParams, setSearchParams] = useSearchParams();
  const documentId = searchParams.get('documentId') || '';

  const [logs, setLogs] = useState([]);
  const [docInfo, setDocInfo] = useState(null);
  const [verification, setVerification] = useState(null);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);

  const [action, setAction] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint = documentId ? `/audit/documents/${documentId}` : '/audit/my-logs';
      const res = await api.get(endpoint, {
        params: {
          page,
          limit: 15,
          action,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          search: search.trim() || undefined
        }
      });
      setLogs(res.data.logs || []);
      setDocInfo(res.data.document || null);
      setVerification(res.data.verification || null);
      setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load audit logs.'));
    } finally {
      setLoading(false);
    }
  }, [documentId, page, action, startDate, endDate, search]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleVerifyChain = async () => {
    setVerifying(true);
    try {
      if (documentId) {
        const res = await api.get(`/audit/verify/${documentId}`);
        setVerification(res.data.verification);
        if (res.data.verification.valid) {
          toast.success('SHA-256 hash chain verified: zero tampering detected.');
        } else {
          toast.error('Hash chain verification failed! Tampering detected.');
        }
      } else {
        await fetchLogs();
        toast.info('Audit chain verification refreshed.');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Verification failed.'));
    } finally {
      setVerifying(false);
    }
  };

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    fetchLogs();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {docInfo ? `Audit History: ${docInfo.originalName}` : 'Tamper-Evident Audit Logs'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Append-only SHA-256 hash-chained ledger. Records cannot be edited or deleted via the
            application.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {documentId && (
            <button
              type="button"
              onClick={() => {
                setSearchParams({});
                setPage(1);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Show All My Logs
            </button>
          )}
          <button
            type="button"
            disabled={verifying}
            onClick={handleVerifyChain}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0b1628] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <FiRefreshCw className={`h-3.5 w-3.5 ${verifying ? 'animate-spin' : ''}`} />
            Verify Hash Chain
          </button>
        </div>
      </div>

      {/* Integrity Banner */}
      {verification && (
        <div
          className={`flex items-center justify-between gap-4 rounded-xl border px-5 py-3.5 ${
            verification.valid
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          <div className="flex items-center gap-3">
            {verification.valid ? (
              <FiCheckCircle className="h-5 w-5 text-emerald-600 shrink-0" />
            ) : (
              <FiAlertTriangle className="h-5 w-5 text-red-600 shrink-0" />
            )}
            <div className="text-sm">
              <p className="font-semibold">
                {verification.valid
                  ? 'Cryptographic Hash Chain Intact'
                  : 'Integrity Alert: Hash Chain Tampering Detected'}
              </p>
              <p className="text-xs opacity-80">
                Entries verified: {verification.documentEntriesChecked ?? verification.totalEntriesChecked ?? 0}
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white/80 px-3 py-1 text-xs font-mono font-semibold">
            <FiShield className="h-3.5 w-3.5" /> SHA-256
          </span>
        </div>
      )}

      {/* Search & Filters */}
      <search>
        <form
          onSubmit={handleFilterSubmit}
          className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
        >
          <div className="lg:col-span-2">
            <label htmlFor="audit-search" className="block text-xs font-medium text-slate-600">
              Search filename, recipient, or audit ID
            </label>
            <div className="relative mt-1">
              <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="audit-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search..."
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="audit-action" className="block text-xs font-medium text-slate-600">
              Action
            </label>
            <select
              id="audit-action"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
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

          <div>
            <label htmlFor="audit-start" className="block text-xs font-medium text-slate-600">
              From Date
            </label>
            <input
              id="audit-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="audit-end" className="block text-xs font-medium text-slate-600">
              To Date
            </label>
            <input
              id="audit-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </form>
      </search>

      {/* Audit Table */}
      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
      ) : logs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No audit records match the selected filters.
        </div>
      ) : (
        <div tabIndex={0} role="region" aria-labelledby={captionId} className="tv-table-wrapper">
          <table className="tv-table">
            <caption id={captionId} className="visually-hidden">
              Tamper-evident hash-chained security audit logs
            </caption>
            <thead>
              <tr>
                <th scope="col">Seq</th>
                <th scope="col">Action</th>
                <th scope="col">Actor</th>
                <th scope="col">Document</th>
                <th scope="col">Details</th>
                <th scope="col">Timestamp</th>
                <th scope="col">Hash Status</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.auditId}>
                  <th scope="row" className="font-mono text-xs text-slate-500">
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
                  <td data-label="Actor">
                    {log.actor ? (
                      <div className="text-xs">
                        <p className="font-semibold text-slate-800">{log.actor.name}</p>
                        <p className="text-slate-500">{log.actor.email}</p>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">
                        {log.metadata?.attemptedEmail || 'Anonymous'}
                      </span>
                    )}
                  </td>
                  <td data-label="Document" className="text-xs text-slate-700 max-w-[180px] truncate">
                    {log.document?.originalName || '—'}
                  </td>
                  <td data-label="Details" className="text-xs text-slate-600 max-w-xs">
                    {log.metadata?.reason && (
                      <span className="font-mono text-red-700">{log.metadata.reason}</span>
                    )}
                    {log.metadata?.permission && (
                      <span>Permission: {log.metadata.permission}</span>
                    )}
                    {log.metadata?.newPermission && (
                      <span>
                        {log.metadata.previousPermission} → {log.metadata.newPermission}
                      </span>
                    )}
                    {log.metadata?.accessVia && <span>Via: {log.metadata.accessVia}</span>}
                    {!log.metadata?.reason &&
                      !log.metadata?.permission &&
                      !log.metadata?.newPermission &&
                      !log.metadata?.accessVia && (
                        <span className="font-mono text-[11px] text-slate-400">
                          {log.currentHash?.slice(0, 12)}...
                        </span>
                      )}
                  </td>
                  <td data-label="Timestamp" className="text-xs text-slate-500 whitespace-nowrap">
                    {formatDateTime(log.timestamp)}
                  </td>
                  <td data-label="Hash Status">
                    {log.verification?.entryValid ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <FiCheckCircle className="h-3 w-3" /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 border border-red-300 px-2.5 py-0.5 text-[11px] font-semibold text-red-800">
                        <FiAlertTriangle className="h-3 w-3" /> Tampered
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-slate-600">
        <span>
          Page {pagination.page} of {pagination.totalPages} ({pagination.total} entries)
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
          >
            <FiChevronLeft className="h-4 w-4" /> Prev
          </button>
          <button
            type="button"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
          >
            Next <FiChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
