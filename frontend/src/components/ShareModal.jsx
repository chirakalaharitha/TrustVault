import { useEffect, useId, useRef, useState } from 'react';
import { FiSearch, FiShare2, FiShield, FiTrash2, FiUserCheck, FiX } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { api, getApiErrorMessage } from '../services/api.js';

export default function ShareModal({ open, documentItem, onClose, onUpdated }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const searchInputId = useId();

  const [emailQuery, setEmailQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [permission, setPermission] = useState('VIEW');
  const [submitting, setSubmitting] = useState(false);
  const [busyShareId, setBusyShareId] = useState(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      setEmailQuery('');
      setSearchResults([]);
      setSelectedUser(null);
      setPermission('VIEW');
    }
  }, [open]);

  useEffect(() => {
    const q = emailQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get('/users/search', { params: { email: q } });
        setSearchResults(res.data.users || []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [emailQuery]);

  const handleClose = () => {
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
    onClose();
  };

  const handleCreateShare = async (e) => {
    e.preventDefault();
    if (!selectedUser || !documentItem) {
      toast.error('Please search and select a registered recipient first.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/shares', {
        documentId: documentItem.id,
        recipientId: selectedUser.id,
        permission
      });
      toast.success(`Shared with ${selectedUser.email} (${permission})`);
      setSelectedUser(null);
      setEmailQuery('');
      setSearchResults([]);
      onUpdated?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to share document.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdatePermission = async (shareId, nextPermission) => {
    setBusyShareId(shareId);
    try {
      await api.patch(`/shares/${shareId}`, { permission: nextPermission });
      toast.success(`Permission updated to ${nextPermission}`);
      onUpdated?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update permission.'));
    } finally {
      setBusyShareId(null);
    }
  };

  const handleRevoke = async (shareId, recipientEmail) => {
    setBusyShareId(shareId);
    try {
      await api.delete(`/shares/${shareId}`);
      toast.success(`Access immediately revoked for ${recipientEmail}`);
      onUpdated?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to revoke access.'));
    } finally {
      setBusyShareId(null);
    }
  };

  const activeShares = documentItem?.activeShares || [];

  return (
    <dialog
      ref={dialogRef}
      className="tv-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
    >
      <div className="border-b border-slate-200 bg-[#0b1628] px-6 py-4 text-white">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <FiShare2 className="h-5 w-5 text-blue-400" aria-hidden="true" />
            <div>
              <h1 id={titleId} className="text-base font-semibold">
                Share Document Securely
              </h1>
              <p className="text-xs text-slate-300 truncate max-w-xs sm:max-w-sm">
                {documentItem?.originalName || ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <FiX className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="p-6 space-y-6">
        <form onSubmit={handleCreateShare} className="space-y-4">
          <div>
            <label htmlFor={searchInputId} className="block text-sm font-medium text-slate-700">
              Find recipient by registered email
            </label>
            <div className="relative mt-1.5">
              <FiSearch
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id={searchInputId}
                type="search"
                autoFocus
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                value={emailQuery}
                onChange={(e) => {
                  setEmailQuery(e.target.value);
                  setSelectedUser(null);
                }}
                placeholder="Type at least 2 characters (e.g. alice@)"
                className="tv-input w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm text-slate-900"
              />
            </div>

            {searching && <p className="mt-1.5 text-xs text-slate-500">Searching users...</p>}

            {searchResults.length > 0 && !selectedUser && (
              <ul
                aria-label="Matching users"
                className="mt-2 max-h-40 overflow-auto rounded-lg border border-slate-200 divide-y divide-slate-100 bg-white shadow-sm"
              >
                {searchResults.map((u) => (
                  <li key={u.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUser(u);
                        setEmailQuery(u.email);
                        setSearchResults([]);
                      }}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-blue-50"
                    >
                      <span className="font-medium text-slate-800">{u.name}</span>
                      <span className="text-xs text-slate-500">{u.email}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {selectedUser && (
              <div className="mt-2 flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-900">
                <span className="flex items-center gap-2">
                  <FiUserCheck className="h-4 w-4 text-blue-600" />
                  <strong>{selectedUser.name}</strong> ({selectedUser.email})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUser(null);
                    setEmailQuery('');
                  }}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  Change
                </button>
              </div>
            )}
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Permission level</legend>
            <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition ${
                  permission === 'VIEW'
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="sharePermission"
                  value="VIEW"
                  checked={permission === 'VIEW'}
                  onChange={() => setPermission('VIEW')}
                  className="mt-0.5 accent-blue-600"
                />
                <span>
                  <span className="block font-semibold text-slate-900">VIEW Only</span>
                  <span className="block text-xs text-slate-500">
                    Can preview via authenticated stream. Cannot download or re-share.
                  </span>
                </span>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition ${
                  permission === 'DOWNLOAD'
                    ? 'border-blue-600 bg-blue-50/70'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="sharePermission"
                  value="DOWNLOAD"
                  checked={permission === 'DOWNLOAD'}
                  onChange={() => setPermission('DOWNLOAD')}
                  className="mt-0.5 accent-blue-600"
                />
                <span>
                  <span className="block font-semibold text-slate-900">VIEW &amp; DOWNLOAD</span>
                  <span className="block text-xs text-slate-500">
                    Can preview and download via authenticated endpoint. Cannot re-share.
                  </span>
                </span>
              </label>
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={submitting || !selectedUser}
            className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Granting Access...' : 'Grant Access'}
          </button>
        </form>

        <div className="border-t border-slate-200 pt-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <FiShield className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Active Recipients ({activeShares.length})
          </div>

          {activeShares.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">
              Private document. No other users currently have access.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 max-h-48 overflow-auto">
              {activeShares.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">
                      {s.recipient?.name || 'User'}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{s.recipient?.email}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Permission for ${s.recipient?.email}`}
                      value={s.permission}
                      disabled={busyShareId === s.id}
                      onChange={(e) => handleUpdatePermission(s.id, e.target.value)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700"
                    >
                      <option value="VIEW">VIEW</option>
                      <option value="DOWNLOAD">DOWNLOAD</option>
                    </select>
                    <button
                      type="button"
                      disabled={busyShareId === s.id}
                      onClick={() => handleRevoke(s.id, s.recipient?.email)}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <FiTrash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Revoke
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  );
}
