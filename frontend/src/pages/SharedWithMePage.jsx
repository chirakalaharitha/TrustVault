import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiDownload, FiEye, FiFileText, FiLock } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatBytes, formatDateTime } from '../utils/formatters.js';

export default function SharedWithMePage() {
  const captionId = useId();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.get('/documents/shared-with-me');
        if (active) setItems(res.data.documents || []);
      } catch (err) {
        toast.error(getApiErrorMessage(err, 'Failed to load shared documents.'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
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
      )}
    </div>
  );
}
