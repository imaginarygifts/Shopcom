import React, { useEffect, useState } from 'react';
import { ArrowLeft, Shield } from 'lucide-react';
import type { AuthSession } from '../../types';
import { apiFetch } from '../../lib/api';

interface AdminLoginPageProps {
  onBackToSite: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({
  onBackToSite,
  onAuthenticated,
}) => {
  const [passcode, setPasscode] = useState('');
  const [needsBootstrap, setNeedsBootstrap] = useState(false);
  const [checking, setChecking] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ envConfigured: boolean; claimed: boolean; needsBootstrap: boolean }>('/api/auth/owner-status')
      .then((res) => setNeedsBootstrap(res.needsBootstrap))
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const endpoint = needsBootstrap ? '/api/auth/owner-claim' : '/api/auth/owner-login';
      const session = await apiFetch<AuthSession>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-6 py-12">
      <div className="mx-auto w-full max-w-md">
        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to shopcom.in
        </button>

        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-blue-700" />
            <h1 className="font-display text-xl font-bold text-slate-900">
              ShopCom Admin Console
            </h1>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            Dedicated administration portal for shopcom.in infrastructure, clients, disbursements, and deployments.
          </p>

          {checking ? (
            <div className="mt-6 h-24 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-700">
                {needsBootstrap ? (
                  <p>
                    <span className="font-semibold text-slate-900">First-Run Admin Setup:</span> Create your ShopCom Owner passcode (minimum 6 characters) to lock and enter the admin portal. For production GitHub/Cloudflare deployments, set <span className="font-mono">OWNER_ADMIN_PASSCODE</span> in your environment secrets.
                  </p>
                ) : (
                  <p>
                    Enter your ShopCom Owner Admin passcode to manage users, API permissions, plans, and disbursements.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {needsBootstrap ? 'Choose Owner Admin Passcode' : 'Owner Admin Passcode'}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter passcode"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>

              {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {loading
                  ? 'Signing in...'
                  : needsBootstrap
                  ? 'Claim Admin Access & Continue'
                  : 'Sign In to Admin Pages'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
