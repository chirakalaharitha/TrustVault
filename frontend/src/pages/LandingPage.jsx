import { Link } from 'react-router-dom';
import {
  FiArrowRight,
  FiCheckCircle,
  FiFileText,
  FiLock,
  FiShield,
  FiSlash
} from 'react-icons/fi';
import { useAuth } from '../context/AuthContext.jsx';

export default function LandingPage() {
  const { user } = useAuth();

  const pillars = [
    {
      icon: FiLock,
      title: 'Zero-Trust Access Gate',
      desc: 'Every view and download streams through centralized server-side authorization. No permanent public URLs are ever exposed.'
    },
    {
      icon: FiSlash,
      title: 'Immediate Revocation',
      desc: 'Revoking access updates MongoDB instantly. Previously valid document IDs and routes fail immediately on the very next request.'
    },
    {
      icon: FiCheckCircle,
      title: 'SHA-256 Hash-Chained Audit',
      desc: 'Every login, upload, share, view, download, revoke, and blocked intrusion attempt is cryptographically linked in an append-only ledger.'
    },
    {
      icon: FiFileText,
      title: 'Granular VIEW vs DOWNLOAD',
      desc: 'Distinguish inline preview from file export on the server—preventing VIEW-only recipients from hitting download endpoints.'
    }
  ];

  return (
    <div className="min-h-screen bg-[#060d1a] text-white flex flex-col">
      <header className="border-b border-white/10 bg-[#0b1628]/80 backdrop-blur sticky top-0 z-20">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-16">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600">
              <FiShield className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight">TrustVault</span>
          </div>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 transition"
              >
                Open Vault <FiArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 transition shadow"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold text-blue-300">
              <FiShield className="h-3.5 w-3.5" /> Enterprise-Grade Confidential Document Exchange
            </div>
            <h1 className="mt-6 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight">
              Share Sensitive Documents Without{' '}
              <span className="text-blue-400">Surrendering Control.</span>
            </h1>
            <p className="mt-6 text-lg text-slate-300 leading-relaxed">
              TrustVault enforces owner-only governance, real-time MongoDB permission checks on every
              byte streamed, instant revocation, and SHA-256 hash-chained tamper-evident audit logs.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 hover:bg-blue-500 transition"
              >
                {user ? 'Go to Dashboard' : 'Start Securing Documents'}
                <FiArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition"
              >
                Sign In to Existing Vault
              </Link>
            </div>
          </div>

          <div className="mt-16 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {pillars.map((p) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.title}
                  className="rounded-2xl border border-white/10 bg-[#0b1628] p-6 shadow-xl"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-4 text-base font-bold text-white">{p.title}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-400">{p.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 py-6 text-center text-xs text-slate-400">
        TrustVault &bull; Private Cloud Storage &bull; Zero-Trust Server Authorization &bull; SHA-256 Audit Chain
      </footer>
    </div>
  );
}
