import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCheckCircle, FiFile, FiLock, FiUploadCloud, FiX } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatBytes } from '../utils/formatters.js';

const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'txt', 'png', 'jpg', 'jpeg'];

export default function UploadDocumentPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const handleFileChange = (selected) => {
    setErrorMsg('');
    setProgress(0);
    if (!selected) {
      setFile(null);
      return;
    }
    const ext = selected.name.split('.').pop()?.toLowerCase() || '';
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setErrorMsg('Unsupported file type. Allowed: PDF, DOC, DOCX, TXT, PNG, JPG.');
      setFile(null);
      return;
    }
    if (selected.size > 10 * 1024 * 1024) {
      setErrorMsg('File exceeds the 10 MB security limit.');
      setFile(null);
      return;
    }
    setFile(selected);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploading) setDragActive(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (uploading) return;
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped) handleFileChange(dropped);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg('Please select a document to upload.');
      return;
    }

    setUploading(true);
    setProgress(0);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(99, Math.round((evt.loaded * 100) / evt.total));
            setProgress(pct);
          }
        }
      });

      setProgress(100);
      toast.success(`"${res.data.document.originalName}" uploaded privately.`);
      navigate('/my-documents');
    } catch (err) {
      setProgress(0);
      const msg = getApiErrorMessage(err, 'Document upload failed.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Upload Confidential Document</h1>
        <p className="mt-1 text-sm text-slate-600">
          Files are validated by extension, MIME type, and binary magic bytes on the server, then
          stored privately in cloud object storage.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-6"
      >
        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            {errorMsg}
          </div>
        )}

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <label
            htmlFor="document-file"
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center cursor-pointer transition ${
              dragActive
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-slate-300 bg-slate-50/70 hover:border-blue-500 hover:bg-blue-50/30'
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-600">
              <FiUploadCloud className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="mt-3 text-sm font-semibold text-slate-900">
              {dragActive ? 'Drop file to stage upload' : 'Drag & drop a file here, or click to browse'}
            </span>
            <span className="mt-1 text-xs text-slate-500">
              PDF, DOC, DOCX, TXT, PNG, JPG &bull; Maximum 10 MB
            </span>
            <input
              id="document-file"
              name="file"
              type="file"
              disabled={uploading}
              accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              className="visually-hidden"
            />
          </label>
        </div>

        {file && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <FiFile className="h-5 w-5 text-emerald-700 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-emerald-950 truncate">{file.name}</p>
                <p className="text-xs text-emerald-700">{formatBytes(file.size)}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <FiCheckCircle className="h-5 w-5 text-emerald-600" />
              {!uploading && (
                <button
                  type="button"
                  aria-label="Clear selected file"
                  onClick={() => handleFileChange(null)}
                  className="rounded-md p-1 text-emerald-800 hover:bg-emerald-100"
                >
                  <FiX className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {uploading && (
          <div className="space-y-1.5" aria-live="polite">
            <div className="flex justify-between text-xs font-semibold text-slate-700">
              <span>{progress < 99 ? 'Uploading to secure server...' : 'Finalizing private storage & audit log...'}</span>
              <span>{progress}%</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-start gap-3 text-xs text-slate-600">
          <FiLock className="h-4 w-4 text-slate-700 mt-0.5 shrink-0" />
          <span>
            <strong>Private by default:</strong> Only you can access this document after upload. No
            public URL is generated. Sharing requires explicit recipient selection and permission
            assignment.
          </span>
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={uploading}
            onClick={() => navigate('/my-documents')}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={uploading || !file}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <FiUploadCloud className="h-4 w-4" />
            <span>{uploading ? `Uploading (${progress}%)...` : 'Upload Privately'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
