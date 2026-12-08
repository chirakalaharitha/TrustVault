import { useCallback, useEffect, useId, useState } from 'react';
import { FiChevronLeft, FiChevronRight, FiSearch, FiShare2, FiSlash } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatDateTime } from '../utils/formatters.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';

export default function SharedByMePage() {
  const captionId = useId();
  const [shares, setShares] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [revokeTarget, setRevokeTarget] = useState(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const loadShares = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/documents/shared-by-me', {
        params: {
          page,
          limit: 10,
          search: search.trim() || undefined,
          status: statusFilter !== 'ALL' ? statusFilter : undefined
        }
      });
      setShares(res.data.shares || []);
      setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load outgoing shares.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    loadShares();
  }, [loadShares]);

  const handlePermissionChange = async (shareId, permission) => {
    setBusyId(shareId);
    try {
      await api.patch(`/shares/${shareId}`, { permission });
      toast.success(`Permission updated to ${permission}`);
      loadShares();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update share permission.'));
    } finally {
      setBusyId(null);
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    setBusyId(revokeTarget.id);
    try {
      await api.delete(`/shares/${revokeTarget.id}`);
      toast.success(`Immediately revoked access for ${revokeTarget.recipient?.email}`);
      setRevokeTarget(null);
      loadShares();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to revoke access.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Shared By Me</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review every active and revoked permission you have granted. Revocation takes effect
          immediately across all endpoints.
        </p>
      </div>

      <search>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadShares();
          }}
          className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div className="sm:col-span-2">
            <label htmlFor="shared-by-search" className="block text-xs font-medium text-slate-600">
              Search document or recipient email
            </label>
            <div className="relative mt-1">
              <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="shared-by-search"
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
            <label htmlFor="shared-by-status" className="block text-xs font-medium text-slate-600">
              Status
            </label>
            <select
              id="shared-by-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">ACTIVE Only</option>
              <option value="REVOKED">REVOKED Only</option>
            </select>
          </div>
        </form>
      </search>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
      ) : shares.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <FiShare2 className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No sharing history</h2>
          <p className="mt-1 text-sm text-slate-500">
            Share any document from My Documents to manage recipient permissions here.
          </p>
        </div>
      ) : (
        <>
          <div tabIndex={0} role="region" aria-labelledby={captionId} className="tv-table-wrapper">
            <table className="tv-table">
              <caption id={captionId} className="visually-hidden">
                Shares created by the current user
              </caption>
              <thead>
                <tr>
                  <th scope="col">Document Name</th>
                  <th scope="col">Recipient</th>
                  <th scope="col">Permission</th>
                  <th scope="col">Status</th>
                  <th scope="col">Granted</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {shares.map((s) => (
                  <tr key={s.id}>
                    <th scope="row" className="max-w-xs truncate">
                      {s.document?.originalName}
                    </th>
                    <td data-label="Recipient">
                      <div className="text-xs">
                        <p className="font-semibold text-slate-800">{s.recipient?.name}</p>
                        <p className="text-slate-500">{s.recipient?.email}</p>
                      </div>
                    </td>
                    <td data-label="Permission">
                      {s.status === 'ACTIVE' ? (
                        <select
                          aria-label={`Permission for ${s.recipient?.email}`}
                          value={s.permission}
                          disabled={busyId === s.id}
                          onChange={(e) => handlePermissionChange(s.id, e.target.value)}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                        >
                          <option value="VIEW">VIEW</option>
                          <option value="DOWNLOAD">DOWNLOAD</option>
                        </select>
                      ) : (
                        <span className="text-xs font-medium text-slate-400">{s.permission}</span>
                      )}
                    </td>
                    <td data-label="Status">
                      {s.status === 'ACTIVE' ? (
                        <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          ACTIVE
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-500">
                          REVOKED
                        </span>
                      )}
                    </td>
                    <td data-label="Granted" className="text-slate-600 whitespace-nowrap text-xs">
                      {formatDateTime(s.createdAt)}
                    </td>
                    <td data-label="Actions">
                      {s.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          disabled={busyId === s.id}
                          onClick={() => setRevokeTarget(s)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <FiSlash className="h-3.5 w-3.5" /> Revoke Access
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Revoked {formatDateTime(s.revokedAt)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} shares)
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
        </>
      )}

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title="Revoke access immediately?"
        message={`Revoking "${revokeTarget?.document?.originalName}" for ${revokeTarget?.recipient?.email} will immediately block all subsequent view and download attempts.`}
        confirmLabel="Revoke Immediately"
        destructive
        loading={busyId === revokeTarget?.id}
        onConfirm={confirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
