import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCheckCircle, FiFile, FiLock, FiUploadCloud } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';
import { formatBytes } from '../utils/formatters.js';

const ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'txt', 'png', 'jpg', 'jpeg'];

export default function UploadDocumentPage() {
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleFileChange = (selected) => {
    setErrorMsg('');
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      setErrorMsg('Please select a document to upload.');
      return;
    }

    setUploading(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await api.post('/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      toast.success(`"${res.data.document.originalName}" uploaded privately.`);
      navigate('/my-documents');
    } catch (err) {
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

        <div>
          <label
            htmlFor="document-file"
            className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center cursor-pointer hover:border-blue-500 hover:bg-blue-50/30 transition"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-600">
              <FiUploadCloud className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="mt-3 text-sm font-semibold text-slate-900">
              Click to select a file
            </span>
            <span className="mt-1 text-xs text-slate-500">
              PDF, DOC, DOCX, TXT, PNG, JPG &bull; Maximum 10 MB
            </span>
            <input
              id="document-file"
              name="file"
              type="file"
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
            <FiCheckCircle className="h-5 w-5 text-emerald-600 shrink-0" />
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
            onClick={() => navigate('/my-documents')}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={uploading || !file}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
          >
            <FiUploadCloud className="h-4 w-4" />
            <span>{uploading ? 'Encrypting & Uploading...' : 'Upload Privately'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
