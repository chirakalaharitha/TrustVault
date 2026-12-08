import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiActivity, FiArrowLeft, FiDownload, FiFileText, FiLock, FiShield } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatBytes, formatDateTime } from '../utils/formatters.js';

export default function DocumentPreviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [details, setDetails] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [textContent, setTextContent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl = null;

    (async () => {
      setLoading(true);
      setErrorMsg('');
      try {
        const metaRes = await api.get(`/documents/${id}`);
        if (!active) return;
        setDetails(metaRes.data);

        const ext = metaRes.data.document.extension;
        const viewRes = await api.get(`/documents/${id}/view`, {
          responseType: 'blob'
        });

        if (!active) return;

        if (ext === 'txt') {
          const text = await viewRes.data.text();
          if (active) setTextContent(text);
        } else if (['pdf', 'png', 'jpg', 'jpeg'].includes(ext)) {
          objectUrl = URL.createObjectURL(viewRes.data);
          if (active) setPreviewUrl(objectUrl);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(getApiErrorMessage(err, 'Access denied or document unavailable.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  const handleDownload = async () => {
    try {
      const res = await api.get(`/documents/${id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = details.document.originalName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Document downloaded securely.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Download forbidden by server authorization.'));
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200" />
        <div className="h-[60vh] animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="max-w-xl mx-auto rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
        <FiLock className="mx-auto h-10 w-10 text-red-600" />
        <h1 className="mt-4 text-xl font-bold text-slate-900">Access Denied or Revoked</h1>
        <p className="mt-2 text-sm text-slate-600">{errorMsg}</p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <FiArrowLeft className="h-4 w-4" /> Go Back
        </button>
      </div>
    );
  }

  const doc = details.document;
  const access = details.access;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
          >
            <FiArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-slate-900 truncate">{doc.originalName}</h1>
            <p className="text-xs text-slate-500">
              Owner: {doc.owner?.name} ({doc.owner?.email}) &bull; {formatBytes(doc.size)} &bull;{' '}
              {formatDateTime(doc.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
            <FiShield className="h-3.5 w-3.5" /> Access: {access.permission}
          </span>

          {access.isOwner && (
            <Link
              to={`/audit-logs?documentId=${doc.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FiActivity className="h-4 w-4" /> Audit Trail
            </Link>
          )}

          {access.canDownload ? (
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <FiDownload className="h-4 w-4" /> Download File
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
              <FiLock className="h-3.5 w-3.5" /> Download Disabled (VIEW Only)
            </span>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        {doc.extension === 'pdf' && previewUrl && (
          <iframe
            title={doc.originalName}
            src={`${previewUrl}#toolbar=0`}
            className="w-full h-[72vh] border-0"
          />
        )}

        {['png', 'jpg', 'jpeg'].includes(doc.extension) && previewUrl && (
          <div className="flex justify-center bg-slate-900 p-6">
            <img
              src={previewUrl}
              alt={doc.originalName}
              className="max-h-[70vh] rounded-lg object-contain shadow-lg"
            />
          </div>
        )}

        {doc.extension === 'txt' && textContent !== null && (
          <pre className="max-h-[70vh] overflow-auto p-6 text-sm text-slate-800 font-mono whitespace-pre-wrap bg-slate-50">
            {textContent}
          </pre>
        )}

        {['doc', 'docx'].includes(doc.extension) && (
          <div className="p-12 text-center space-y-3">
            <FiFileText className="mx-auto h-12 w-12 text-blue-600" />
            <h2 className="text-lg font-semibold text-slate-900">
              Word Document Verified &amp; Streamed
            </h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Browsers do not render binary .{doc.extension.toUpperCase()} files inline. Your
              authorized VIEW access has been verified and logged.
              {access.canDownload
                ? ' Use the Download File button above to open it locally.'
                : ' Download is restricted under your current VIEW-only permission.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
