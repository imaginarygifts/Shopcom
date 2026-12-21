import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Globe, Lock, Store } from 'lucide-react';
import type { SessionState } from '../types';
import { apiFetch } from '../lib/api';

interface StoreInfoResponse {
  tenant: {
    id: string;
    businessName: string;
    subdomain: string;
    customDomain: string | null;
    billingStatus: string;
    storeTagline: string;
    supportEmail: string;
    supportPhone: string;
    logoUrl: string;
  };
}

interface StoreAdminLoginPageProps {
  subdomain: string;
  justOnboarded?: boolean;
  prefillEmail?: string;
  prefillBusinessName?: string;
  prefillLogoUrl?: string;
  onAuthenticated: (session: SessionState) => void;
  onOpenStorefront: (subdomain: string) => void;
  onBackHome: () => void;
}

export const StoreAdminLoginPage: React.FC<StoreAdminLoginPageProps> = ({
  subdomain,
  justOnboarded,
  prefillEmail,
  prefillBusinessName,
  prefillLogoUrl,
  onAuthenticated,
  onOpenStorefront,
  onBackHome,
}) => {
  const [businessName, setBusinessName] = useState(prefillBusinessName || subdomain);
  const [logoUrl, setLogoUrl] = useState(prefillLogoUrl || '');
  const [customDomain, setCustomDomain] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState(prefillEmail || '');
  const [password, setPassword] = useState('');
  const [loadingSite, setLoadingSite] = useState(true);
  const [siteError, setSiteError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoadingSite(true);
    setSiteError('');
    apiFetch<StoreInfoResponse>(`/api/sites/${encodeURIComponent(subdomain)}`)
      .then((res) => {
        setBusinessName(res.tenant.businessName);
        setLogoUrl(res.tenant.logoUrl || '');
        setCustomDomain(res.tenant.customDomain);
      })
      .catch((err) => {
        setSiteError(err instanceof Error ? err.message : 'Store not found.');
      })
      .finally(() => setLoadingSite(false));
  }, [subdomain]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const session = await apiFetch<SessionState>('/api/auth/store-admin-login', {
        method: 'POST',
        body: JSON.stringify({ subdomain, identifier, password }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid admin credentials.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 hover:text-blue-700 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            ShopCom
          </button>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-xs text-slate-500">
              <Globe className="h-3.5 w-3.5" />
              {subdomain}.shopcom.in{customDomain ? ` · ${customDomain}` : ''}
            </span>
            <button
              type="button"
              onClick={() => onOpenStorefront(subdomain)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              View Storefront
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-6 py-12">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-8">
          <div className="flex items-center gap-3">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`${businessName} logo`}
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-xl border border-slate-200 object-contain bg-white p-1 shrink-0"
              />
            ) : (
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 shrink-0">
                <Store className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-blue-700">Website Admin Login</p>
              <h1 className="truncate font-display text-xl font-bold text-slate-900">{businessName}</h1>
            </div>
          </div>

          {justOnboarded && (
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <div>
                <p className="font-semibold">Website created successfully!</p>
                <p className="mt-0.5 text-emerald-800">
                  Sign in below with your Admin Secured Key to manage your logo, settings, APIs, products, and homepage.
                </p>
              </div>
            </div>
          )}

          {loadingSite && <p className="mt-5 text-xs text-slate-500">Loading store details...</p>}

          {siteError && !loadingSite && (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {siteError}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {!siteError && (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">Business Email or WhatsApp Number</label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="owner@yourbrand.in"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">Admin Secured Key (Password)</label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your secured key"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Opening Admin Panel...' : 'Sign In to Website Admin'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
