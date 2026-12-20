import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import type { SessionState } from '../types';
import { apiFetch } from '../lib/api';

interface AdminLoginPageProps {
  onAuthenticated: (session: SessionState) => void;
  onBackHome: () => void;
  onGoCustomerLogin: () => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  onAuthenticated,
  onBackHome,
  onGoCustomerLogin,
}) => {
  const [needsBootstrap, setNeedsBootstrap] = useState<boolean | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ needsBootstrap: boolean }>('/api/auth/owner-status')
      .then((res) => setNeedsBootstrap(res.needsBootstrap))
      .catch(() => setNeedsBootstrap(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (needsBootstrap && passcode !== confirmPasscode) {
      setError('Passcodes do not match.');
      return;
    }
    setBusy(true);
    try {
      const endpoint = needsBootstrap ? '/api/auth/owner-claim' : '/api/auth/owner-login';
      const session = await apiFetch<SessionState>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="border-b border-slate-800">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 font-display text-sm font-bold text-white hover:text-blue-400 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            ShopCom
          </button>
          <button
            type="button"
            onClick={onGoCustomerLogin}
            className="text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            Customer Login →
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-6 py-12">
        <div className="w-full rounded-2xl border border-slate-800 bg-slate-900 p-8">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-white">
            {needsBootstrap ? 'Set Up ShopCom Admin Access' : 'ShopCom Admin Login'}
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            {needsBootstrap
              ? 'First-time setup: choose your master Admin passcode (6+ characters). Once claimed, only this passcode or OWNER_ADMIN_PASSCODE can open /admin.'
              : 'Dedicated administrator sign-in for managing clients, API permissions, plans, wallet payouts, and orders.'}
          </p>

          {error && (
            <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          {needsBootstrap === null ? (
            <p className="mt-6 text-xs text-slate-400">Checking admin security status...</p>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  {needsBootstrap ? 'Create Admin Passcode' : 'Admin Passcode'}
                </label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    placeholder="Enter passcode"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-3 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {needsBootstrap && (
                <div>
                  <label className="block text-xs font-medium text-slate-300">Confirm Passcode</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    placeholder="Re-enter passcode"
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? 'Verifying...'
                  : needsBootstrap
                    ? 'Save Passcode & Open Admin Console'
                    : 'Sign In to Admin Console'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
