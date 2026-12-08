import { Link } from 'react-router-dom';
import { FiArrowLeft, FiShield } from 'react-icons/fi';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[#060d1a] text-white flex flex-col items-center justify-center px-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600/20 text-blue-400">
        <FiShield className="h-7 w-7" />
      </div>
      <h1 className="mt-6 text-5xl font-extrabold tracking-tight">404</h1>
      <p className="mt-2 text-lg font-semibold text-slate-200">Page or Vault Route Not Found</p>
      <p className="mt-2 max-w-md text-sm text-slate-400">
        The requested resource does not exist or requires explicit authorization.
      </p>
      <Link
        to="/dashboard"
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition"
      >
        <FiArrowLeft className="h-4 w-4" /> Return to Dashboard
      </Link>
    </div>
  );
}
