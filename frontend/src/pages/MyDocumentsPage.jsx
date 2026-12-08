import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiActivity,
  FiChevronLeft,
  FiChevronRight,
  FiDownload,
  FiEye,
  FiFolder,
  FiSearch,
  FiShare2,
  FiTrash2,
  FiUploadCloud
} from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatBytes, formatDateTime } from '../utils/formatters.js';
import ShareModal from '../components/ShareModal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';

export default function MyDocumentsPage() {
  const captionId = useId();
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [shareDoc, setShareDoc] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [search, setSearch] = useState('');
  const [fileType, setFileType] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/documents/my-documents', {
        params: {
          page,
          limit: 10,
          search: search.trim() || undefined,
          type: fileType !== 'ALL' ? fileType : undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          sort
        }
      });
      const docs = res.data.documents || [];
      setDocuments(docs);
      setPagination(res.data.pagination || { page: 1, totalPages: 1, total: docs.length });
      setShareDoc((current) => {
        if (!current) return null;
        return docs.find((d) => d.id === current.id) || null;
      });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load documents.'));
    } finally {
      setLoading(false);
    }
  }, [page, search, fileType, startDate, endDate, sort]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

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
      toast.error(getApiErrorMessage(err, 'Download failed.'));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/documents/${deleteTarget.id}`);
      toast.success(`Deleted "${deleteTarget.originalName}"`);
      setDeleteTarget(null);
      loadDocuments();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete document.'));
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters = Boolean(search || fileType !== 'ALL' || startDate || endDate);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Documents</h1>
          <p className="mt-1 text-sm text-slate-600">
            Documents you own. Search, filter, manage permissions, inspect audit trails, or delete
            permanently.
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <FiUploadCloud className="h-4 w-4" /> Upload Document
        </Link>
      </div>

      {/* Search, Filter & Sort Toolbar */}
      <search>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            loadDocuments();
          }}
          className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
        >
          <div className="lg:col-span-2">
            <label htmlFor="mydoc-search" className="block text-xs font-medium text-slate-600">
              Search by filename
            </label>
            <div className="relative mt-1">
              <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="mydoc-search"
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="e.g. contract.pdf"
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mydoc-type" className="block text-xs font-medium text-slate-600">
              File Type
            </label>
            <select
              id="mydoc-type"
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
            <label htmlFor="mydoc-start" className="block text-xs font-medium text-slate-600">
              Uploaded From
            </label>
            <input
              id="mydoc-start"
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
            <label htmlFor="mydoc-end" className="block text-xs font-medium text-slate-600">
              Uploaded To
            </label>
            <input
              id="mydoc-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="mydoc-sort" className="block text-xs font-medium text-slate-600">
              Sort By
            </label>
            <select
              id="mydoc-sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="name_asc">Name (A-Z)</option>
              <option value="name_desc">Name (Z-A)</option>
              <option value="size_desc">Largest First</option>
              <option value="size_asc">Smallest First</option>
            </select>
          </div>
        </form>
      </search>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
      ) : documents.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <FiFolder className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            {hasActiveFilters ? 'No matching documents' : 'Your vault is empty'}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {hasActiveFilters
              ? 'Try clearing or adjusting your filename, type, or date filters.'
              : 'Upload PDF, Office, text, or image files to protect and share them securely.'}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFileType('ALL');
                setStartDate('');
                setEndDate('');
                setPage(1);
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          ) : (
            <Link
              to="/upload"
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <FiUploadCloud className="h-4 w-4" /> Upload First Document
            </Link>
          )}
        </div>
      ) : (
        <>
          <div tabIndex={0} role="region" aria-labelledby={captionId} className="tv-table-wrapper">
            <table className="tv-table">
              <caption id={captionId} className="visually-hidden">
                Documents owned by the current user
              </caption>
              <thead>
                <tr>
                  <th scope="col">Document Name</th>
                  <th scope="col">Type</th>
                  <th scope="col">Size</th>
                  <th scope="col">Uploaded</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <tr key={doc.id}>
                    <th scope="row" className="max-w-xs truncate">
                      {doc.originalName}
                    </th>
                    <td data-label="Type">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold uppercase text-slate-700">
                        {doc.extension}
                      </span>
                    </td>
                    <td data-label="Size" className="text-slate-600 whitespace-nowrap">
                      {formatBytes(doc.size)}
                    </td>
                    <td data-label="Uploaded" className="text-slate-600 whitespace-nowrap">
                      {formatDateTime(doc.createdAt)}
                    </td>
                    <td data-label="Status">
                      {doc.sharedCount > 0 ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          Shared ({doc.sharedCount})
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          Private
                        </span>
                      )}
                    </td>
                    <td data-label="Actions">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/documents/${doc.id}`}
                          title="Preview document"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <FiEye className="h-3.5 w-3.5" /> View
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDownload(doc)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <FiDownload className="h-3.5 w-3.5" /> Download
                        </button>
                        <button
                          type="button"
                          onClick={() => setShareDoc(doc)}
                          className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <FiShare2 className="h-3.5 w-3.5" /> Share
                        </button>
                        <Link
                          to={`/audit-logs?documentId=${doc.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <FiActivity className="h-3.5 w-3.5" /> Audit
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(doc)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <FiTrash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600">
            <span>
              Page {pagination.page} of {pagination.totalPages} ({pagination.total} documents)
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

      <ShareModal
        open={Boolean(shareDoc)}
        documentItem={shareDoc}
        onClose={() => setShareDoc(null)}
        onUpdated={loadDocuments}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Permanently delete document?"
        message={`This will permanently delete "${deleteTarget?.originalName}" from private cloud storage and immediately terminate all active shares. Audit records will remain intact.`}
        confirmLabel="Delete Permanently"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
