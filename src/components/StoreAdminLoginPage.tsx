import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Globe } from 'lucide-react';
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
  const [showIdentifier, setShowIdentifier] = useState(Boolean(prefillEmail));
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
        body: JSON.stringify({
          subdomain,
          identifier: showIdentifier && identifier.trim() ? identifier.trim() : undefined,
          password,
        }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid admin password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 py-10 relative"
      style={{
        background: 'linear-gradient(135deg, #0f2027, #203a43, #2c5364)',
      }}
    >
      {/* Top minimal navigation */}
      <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-5 py-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-black/50 hover:text-white cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Store
        </button>

        <button
          type="button"
          onClick={() => onOpenStorefront(subdomain)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 text-xs font-mono text-white/80 hover:bg-black/50 hover:text-white cursor-pointer whitespace-nowrap"
        >
          <Globe className="h-3.5 w-3.5" />
          {subdomain}.shopcom.in
        </button>
      </div>

      {/* Exact imaginarygifts/website admin/login.html glass box */}
      <div
        className="w-full max-w-[390px] rounded-[14px] border border-white/[0.08] px-6 py-7"
        style={{
          background: 'rgba(0, 0, 0, 0.72)',
          boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
        }}
      >
        <div className="flex flex-col items-center text-center mb-4">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={`${businessName} logo`}
              referrerPolicy="no-referrer"
              className="mb-3 h-12 w-12 rounded-xl border border-white/15 bg-white object-contain p-1"
            />
          )}
          <h1 className="text-[22px] font-bold text-white leading-tight">
            Admin Login
          </h1>
          <p className="mt-1.5 text-[13px] leading-[1.45] text-white/70">
            Sign in to <span className="text-white font-semibold">{businessName}</span>
            {customDomain ? ` (${customDomain})` : ` (${subdomain}.shopcom.in)`} with the admin password you created.
          </p>
        </div>

        {justOnboarded && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-3 py-2.5 text-xs text-emerald-100">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <p className="font-semibold">Website created successfully!</p>
              <p className="mt-0.5 text-emerald-100/80">
                Enter your Admin Password below to open your store admin panel.
              </p>
            </div>
          </div>
        )}

        {loadingSite && (
          <p className="mb-3 text-center text-xs text-white/60">Loading store details...</p>
        )}

        {siteError && !loadingSite && (
          <p role="alert" className="mb-3 text-center text-[13.5px] text-[#ff6b6b]">
            {siteError}
          </p>
        )}

        {!siteError && (
          <form onSubmit={handleSubmit} className="space-y-3" noValidate>
            {showIdentifier && (
              <input
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Email or Username (optional)"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full rounded-lg border border-white/[0.14] bg-white/[0.96] px-3 py-[13px] text-[15px] text-[#111] outline-none focus:border-[#00c6ff]"
              />
            )}

            <input
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Admin Password"
              autoComplete="current-password"
              className="w-full rounded-lg border border-white/[0.14] bg-white/[0.96] px-3 py-[13px] text-[15px] text-[#111] outline-none focus:border-[#00c6ff]"
            />

            <button
              type="submit"
              disabled={busy || !password}
              className="w-full rounded-lg py-[13px] text-[15px] font-bold text-white cursor-pointer transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-65"
              style={{
                background: 'linear-gradient(to right, #0072ff, #00c6ff)',
              }}
            >
              {busy ? 'Signing in...' : 'Login'}
            </button>

            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => setShowIdentifier((v) => !v)}
                className="text-xs text-white/60 hover:text-white underline-offset-2 hover:underline cursor-pointer"
              >
                {showIdentifier ? 'Sign in with password only' : 'Use email or username too'}
              </button>
            </div>
          </form>
        )}

        <p
          role="alert"
          aria-live="polite"
          className="mt-3 min-h-[18px] text-center text-[13.5px] leading-[1.4] text-[#ff6b6b]"
        >
          {error}
        </p>
      </div>
    </div>
  );
};
