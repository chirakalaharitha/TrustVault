export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function getActionBadgeStyle(action) {
  switch (action) {
    case 'LOGIN':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'LOGOUT':
      return 'bg-slate-100 text-slate-600 border-slate-300';
    case 'PROFILE_UPDATE':
      return 'bg-violet-50 text-violet-700 border-violet-200';
    case 'UPLOAD':
      return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    case 'SHARE':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'PERMISSION_UPDATE':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'REVOKE':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'VIEW':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    case 'DOWNLOAD':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'DELETE':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'FAILED_ACCESS_ATTEMPT':
      return 'bg-red-100 text-red-800 border-red-300 font-semibold';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}
