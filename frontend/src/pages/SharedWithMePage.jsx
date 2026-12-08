import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiChevronLeft, FiChevronRight, FiDownload, FiEye, FiFileText, FiLock, FiSearch } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatBytes, formatDateTime } from '../utils/formatters.js';

export default function SharedWithMePage() {
  const captionId = useId();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [fileType, setFileType] = useState('ALL');
  const [permission, setPermission] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const loadShared = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/documents/shared-with-me', {
        params: {
          page,
          limit: 10,
          search: search.trim() || undefined,
          type: fileType !== 'ALL' ? fileType : undefined,
          permission: permission !== 'ALL' ? permission : undefined
        }
      });
      setItems(res.data.documents || []);
      setPagination(res.data.pagination || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load shared documents.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, fileType, permission]);

  useEffect(() => {
    loadShared();
  }, [loadShared]);

  const handleDownload = async (doc) => {
    try {
      const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded "${doc.originalName}"`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Download denied by server policy.'));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Shared With Me</h1>
        <p className="mt-1 text-sm text-slate-600">
          Documents explicitly shared with your account. Permissions are verified live on every
          request.
        </p>
      </div>

      <search>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadShared();
          }}
          className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div className="sm:col-span-2">
            <label htmlFor="shared-me-search" className="block text-xs font-medium text-slate-600">
              Search document or owner email
            </label>
            <div className="relative mt-1">
              <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="shared-me-search"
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
            <label htmlFor="shared-me-type" className="block text-xs font-medium text-slate-600">
              File Type
            </label>
            <select
              id="shared-me-type"
              value={fileType}
              onChange={(e) => {
                setFileType(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">All Types</option>
              <option value="pdf">PDF</option>
              <option value="doc">DOC</option>
              <option value="docx">DOCX</option>
              <option value="txt">TXT</option>
              <option value="png">PNG</option>
              <option value="jpg">JPG</option>
            </select>
          </div>

          <div>
            <label htmlFor="shared-me-perm" className="block text-xs font-medium text-slate-600">
              Permission
            </label>
            <select
              id="shared-me-perm"
              value={permission}
              onChange={(e) => {
                setPermission(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ALL">All Permissions</option>
              <option value="VIEW">VIEW Only</option>
              <option value="DOWNLOAD">DOWNLOAD</option>
            </select>
          </div>
        </form>
      </search>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <FiFileText className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">No shared documents</h2>
          <p className="mt-1 text-sm text-slate-500">
            Documents shared with your email address will appear here automatically.
          </p>
        </div>
      ) : (
        <>
          <div tabIndex={0} role="region" aria-labelledby={captionId} className="tv-table-wrapper">
            <table className="tv-table">
              <caption id={captionId} className="visually-hidden">
                Documents shared with the current user
              </caption>
              <thead>
                <tr>
                  <th scope="col">Document Name</th>
                  <th scope="col">Owner</th>
                  <th scope="col">Size</th>
                  <th scope="col">Permission</th>
                  <th scope="col">Shared Date</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.shareId}>
                    <th scope="row" className="max-w-xs truncate">
                      {item.document.originalName}
                    </th>
                    <td data-label="Owner">
                      <div className="text-xs">
                        <p className="font-semibold text-slate-800">{item.owner?.name}</p>
                        <p className="text-slate-500">{item.owner?.email}</p>
                      </div>
                    </td>
                    <td data-label="Size" className="text-slate-600 whitespace-nowrap">
                      {formatBytes(item.document.size)}
                    </td>
                    <td data-label="Permission">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          item.permission === 'DOWNLOAD'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {item.permission}
                      </span>
                    </td>
                    <td data-label="Shared Date" className="text-slate-600 whitespace-nowrap">
                      {formatDateTime(item.sharedAt)}
                    </td>
                    <td data-label="Actions">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/documents/${item.document.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <FiEye className="h-3.5 w-3.5" /> View
                        </Link>
                        {item.permission === 'DOWNLOAD' ? (
                          <button
                            type="button"
                            onClick={() => handleDownload(item.document)}
                            className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                          >
                            <FiDownload className="h-3.5 w-3.5" /> Download
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                            <FiLock className="h-3.5 w-3.5" /> View-only
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} shared items)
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
    </div>
  );
}
