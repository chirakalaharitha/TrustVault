import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FiEye, FiEyeOff, FiShield, FiUserPlus } from 'react-icons/fi';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext.jsx';
import { getApiErrorMessage } from '../services/api.js';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      await register({ name, email, password });
      toast.success('Account created and authenticated.');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Registration failed.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060d1a] flex flex-col justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-flex items-center gap-2.5 text-white">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 shadow">
            <FiShield className="h-5 w-5" />
          </div>
          <span className="text-xl font-bold tracking-tight">TrustVault</span>
        </Link>
        <h1 className="mt-6 text-2xl font-bold text-white">Create your TrustVault account</h1>
        <p className="mt-2 text-sm text-slate-400">
          Passwords are salted and hashed with bcrypt before storage.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-2xl border border-slate-800 bg-white p-6 sm:p-8 shadow-2xl">
          {errorMsg && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="full-name" className="block text-sm font-medium text-slate-700">
                Full name <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <input
                id="full-name"
                name="name"
                type="text"
                required
                minLength={2}
                maxLength={100}
                autocomplete="name"
                enterKeyHint="next"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="tv-input mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-slate-900"
                placeholder="Alex Rivera"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700">
                Email address <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <span id="reg-email-hint" className="mt-0.5 block text-xs text-slate-500">
                Format: you@company.com
              </span>
              <input
                id="reg-email"
                name="email"
                type="email"
                required
                autocomplete="username"
                spellCheck={false}
                aria-describedby="reg-email-hint"
                enterKeyHint="next"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="tv-input mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-slate-900"
                placeholder="you@company.com"
              />
            </div>

            <div>
              <label htmlFor="new-password" className="block text-sm font-medium text-slate-700">
                Password <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <p id="password-rules" className="mt-0.5 text-xs text-slate-500">
                Minimum 8 characters, including uppercase, lowercase, and a number.
              </p>
              <div className="relative mt-1">
                <input
                  id="new-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  pattern="(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{8,}"
                  autocomplete="new-password"
                  aria-describedby="password-rules"
                  enterKeyHint="done"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="tv-input w-full rounded-lg border border-slate-300 pl-3.5 pr-11 py-2.5 text-slate-900"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
                >
                  {showPassword ? <FiEyeOff className="h-4 w-4" /> : <FiEye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow hover:bg-blue-700 disabled:opacity-50 transition"
            >
              <FiUserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
