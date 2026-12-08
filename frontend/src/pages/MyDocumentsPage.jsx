import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiActivity,
  FiDownload,
  FiEye,
  FiFolder,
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

  const loadDocuments = useCallback(async () => {
    try {
      const res = await api.get('/documents/my-documents');
      const docs = res.data.documents || [];
      setDocuments(docs);
      if (shareDoc) {
        const refreshed = docs.find((d) => d.id === shareDoc.id);
        setShareDoc(refreshed || null);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load documents.'));
    } finally {
      setLoading(false);
    }
  }, [shareDoc?.id]);

  useEffect(() => {
    loadDocuments();
  }, []);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Documents</h1>
          <p className="mt-1 text-sm text-slate-600">
            Documents you own. Manage permissions, inspect audit trails, or delete permanently.
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
        >
          <FiUploadCloud className="h-4 w-4" /> Upload Document
        </Link>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
      ) : documents.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <FiFolder className="mx-auto h-10 w-10 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">Your vault is empty</h2>
          <p className="mt-1 text-sm text-slate-500">
            Upload PDF, Office, text, or image files to protect and share them securely.
          </p>
          <Link
            to="/upload"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <FiUploadCloud className="h-4 w-4" /> Upload First Document
          </Link>
        </div>
      ) : (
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
