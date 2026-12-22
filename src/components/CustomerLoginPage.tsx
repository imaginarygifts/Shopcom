import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Globe,
  KeyRound,
  Mail,
  Search,
  Upload,
  XCircle,
} from 'lucide-react';
import type { Offer, OnboardedInfo, Plan, SessionState, SubdomainCheck } from '../types';
import { apiFetch, formatInr } from '../lib/api';

interface CustomerLoginPageProps {
  initialTab: 'login' | 'launch';
  initialPlanId?: string;
  initialMode?: 'trial' | 'paid';
  initialSubdomain?: string;
  session: SessionState | null;
  plans: Plan[];
  offers: Offer[];
  onAuthenticated: (session: SessionState) => void;
  onOnboarded: (info: OnboardedInfo) => void;
  onBackHome: () => void;
  onGoAdminLogin: () => void;
}

export const CustomerLoginPage: React.FC<CustomerLoginPageProps> = ({
  initialTab,
  initialPlanId,
  initialMode,
  initialSubdomain,
  session,
  plans,
  offers,
  onAuthenticated,
  onOnboarded,
  onBackHome,
  onGoAdminLogin,
}) => {
  const [tab, setTab] = useState<'login' | 'launch'>(initialTab);
  const [authSubMode, setAuthSubMode] = useState<'signin' | 'signup'>('signin');

  // Email Login / Signup state (NO OTP in live phase)
  const [fullName, setFullName] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Website Onboarding state (subdomain required; custom domain added via DNS after launch)
  const [planId, setPlanId] = useState(initialPlanId || plans[0]?.id || '');
  const [mode, setMode] = useState<'trial' | 'paid'>(initialMode || 'trial');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState(session?.displayName || '');
  const [email, setEmail] = useState(session?.email || '');
  const [phone, setPhone] = useState(session?.phone || '');
  const [password, setPassword] = useState('');
  const [subdomain, setSubdomain] = useState(initialSubdomain || '');
  const [offerCode, setOfferCode] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoDataUrl, setLogoDataUrl] = useState('');
  const [subCheck, setSubCheck] = useState<SubdomainCheck | null>(null);
  const [checkingSub, setCheckingSub] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialPlanId) setPlanId(initialPlanId);
    else if (!planId && plans[0]?.id) setPlanId(plans[0].id);
    if (initialMode) setMode(initialMode);
    if (initialSubdomain) setSubdomain(initialSubdomain);
  }, [initialPlanId, initialMode, initialSubdomain, plans, planId]);

  useEffect(() => {
    if (session?.displayName && !ownerName) setOwnerName(session.displayName);
    if (session?.email && !email) setEmail(session.email);
    if (session?.phone && !phone) setPhone(session.phone);
  }, [session, ownerName, email, phone]);

  const selectedPlan = plans.find((p) => p.id === planId) || plans[0];

  const computeTotal = () => {
    if (!selectedPlan || mode === 'trial') return 0;
    let total = selectedPlan.firstYearPrice;
    const match = offers.find(
      (o) =>
        o.code.toUpperCase() === offerCode.trim().toUpperCase() &&
        (!o.applicablePlanId || o.applicablePlanId === selectedPlan.id)
    );
    if (match) {
      total =
        match.discountType === 'percent'
          ? Math.max(0, Math.round(total * (1 - match.discountValue / 100)))
          : Math.max(0, total - match.discountValue);
    }
    return total;
  };

  const handleCheckSub = async () => {
    if (!subdomain.trim()) return;
    setCheckingSub(true);
    try {
      const res = await apiFetch<SubdomainCheck>(
        `/api/public/check-subdomain?name=${encodeURIComponent(subdomain.trim())}`
      );
      setSubCheck(res);
      if (res.subdomain) setSubdomain(res.subdomain);
    } catch {
      setSubCheck({ subdomain, fqdn: '', available: false, reason: 'Unable to verify right now.' });
    } finally {
      setCheckingSub(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const endpoint = authSubMode === 'signin' ? '/api/auth/customer-signin' : '/api/auth/customer-signup';
      const body =
        authSubMode === 'signin'
          ? { email: loginEmail, password: loginPassword }
          : { fullName, email: loginEmail, phone: loginPhone, password: loginPassword };
      const nextSession = await apiFetch<SessionState>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      onAuthenticated(nextSession);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogoFile = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Upload a PNG, JPG, or WebP brand logo.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Brand logo must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
        setError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLaunchRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<SessionState & { subdomain: string; email: string; logoUrl?: string }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({
            businessName,
            ownerName,
            email,
            phone,
            password,
            planId,
            mode,
            subdomain: subdomain || businessName,
            offerCode,
            logoUrl,
            logoDataUrl,
          }),
        },
        session?.token
      );
      onOnboarded({
        subdomain: res.subdomain,
        businessName: res.displayName,
        email: res.email || email,
        logoUrl: res.logoUrl || logoDataUrl || logoUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your website.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 font-display text-sm font-bold text-slate-900 hover:text-blue-700 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" />
            ShopCom
          </button>
          <button
            type="button"
            onClick={onGoAdminLogin}
            className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer whitespace-nowrap"
          >
            Admin Login →
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-10">
        <div className="grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white lg:grid-cols-12">
          {/* Left Panel */}
          <div className="flex flex-col justify-between bg-slate-900 p-8 text-white lg:col-span-4">
            <div>
              <p className="text-xs font-medium text-blue-300">ShopCom · shopcom.in</p>
              <h1 className="mt-3 font-display text-2xl font-bold tracking-tight">
                {tab === 'launch' ? 'Onboard your live website.' : 'Sign in with your email.'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Launch immediately on your own <span className="font-mono text-white">yourbrand.shopcom.in</span> subdomain. Once live, you can connect a custom domain directly from your Website Admin DNS settings.
              </p>
            </div>
            <div className="mt-8 space-y-2 border-t border-slate-800 pt-5 text-xs text-slate-300">
              <p>1. Sign in or create your ShopCom email account.</p>
              <p>2. Pick your subdomain, logo, and Store Admin Secured Key.</p>
              <p>3. You&apos;ll be redirected straight to your Website Admin Login.</p>
            </div>
          </div>

          {/* Right Panel */}
          <div className="p-6 sm:p-8 lg:col-span-8">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError('');
                }}
                className={`flex-1 rounded-md py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Customer Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('launch');
                  setError('');
                }}
                className={`flex-1 rounded-md py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'launch' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Website Onboarding
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {tab === 'login' ? (
              <div className="mt-6 space-y-5">
                <div className="flex gap-4 border-b border-slate-200 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthSubMode('signin');
                      setError('');
                    }}
                    className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 cursor-pointer ${
                      authSubMode === 'signin'
                        ? 'border-blue-700 text-blue-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthSubMode('signup');
                      setError('');
                    }}
                    className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 cursor-pointer ${
                      authSubMode === 'signup'
                        ? 'border-blue-700 text-blue-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Create Account
                  </button>
                </div>

                <form onSubmit={handleEmailAuth} className="space-y-4">
                  {authSubMode === 'signup' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-slate-700">Full Name</label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Your name"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700">Phone / WhatsApp (Optional)</label>
                        <input
                          type="tel"
                          value={loginPhone}
                          onChange={(e) => setLoginPhone(e.target.value)}
                          placeholder="10-digit mobile number"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-700">Email Address</label>
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@yourbusiness.com"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                  >
                    {busy
                      ? 'Please wait...'
                      : authSubMode === 'signin'
                        ? 'Sign In to My Dashboard'
                        : 'Create Account & Continue'}
                  </button>
                </form>
              </div>
            ) : (
              <form onSubmit={handleLaunchRegister} className="mt-6 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Selected Plan</label>
                    <select
                      value={planId}
                      onChange={(e) => setPlanId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {formatInr(p.firstYearPrice)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Start Mode</label>
                    <div className="mt-1 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setMode('trial')}
                        className={`rounded py-1.5 text-xs font-semibold cursor-pointer ${
                          mode === 'trial' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Free Trial
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('paid')}
                        className={`rounded py-1.5 text-xs font-semibold cursor-pointer ${
                          mode === 'paid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Buy Plan
                      </button>
                    </div>
                  </div>
                </div>

                {/* Required Subdomain */}
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Choose your shopcom.in Subdomain <span className="text-red-600">*</span>
                  </label>
                  <div className="mt-1 flex gap-2">
                    <div className="flex flex-1 items-center rounded-lg border border-slate-300 bg-white px-3 focus-within:border-blue-700">
                      <Globe className="mr-2 h-4 w-4 text-slate-400 shrink-0" />
                      <input
                        type="text"
                        required
                        value={subdomain}
                        onChange={(e) => {
                          setSubdomain(e.target.value);
                          setSubCheck(null);
                        }}
                        placeholder="sellfix"
                        className="w-full py-2 text-sm font-mono outline-none"
                      />
                      <span className="pl-2 text-xs font-mono text-slate-500">.shopcom.in</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCheckSub}
                      disabled={checkingSub || !subdomain.trim()}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                    >
                      <Search className="h-3.5 w-3.5" />
                      {checkingSub ? 'Checking...' : 'Check'}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Your website launches at <span className="font-mono text-slate-700">{subdomain || 'yourbrand'}.shopcom.in</span>. You can connect your own domain later in Website Admin → Domain DNS Settings.
                  </p>
                  {subCheck && (
                    <p
                      className={`mt-1.5 flex items-center gap-1.5 text-xs font-medium ${
                        subCheck.available ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {subCheck.available ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {subCheck.reason}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => {
                      setBusinessName(e.target.value);
                      if (!subdomain) setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24));
                    }}
                    placeholder="Business / Brand Name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Your Full Name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Business Email Address"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit WhatsApp Number"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                  />
                  <div className="sm:col-span-2">
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create Store Admin Secured Key (password for your website's admin login)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Brand Logo Upload / URL */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer shrink-0 whitespace-nowrap">
                      <Upload className="h-3.5 w-3.5 text-blue-700" />
                      Upload Brand Logo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleLogoFile(e.target.files?.[0])}
                      />
                    </label>
                    <input
                      type="url"
                      value={logoUrl}
                      onChange={(e) => {
                        setLogoUrl(e.target.value);
                        if (e.target.value) setLogoDataUrl('');
                      }}
                      placeholder="Or paste brand logo URL (https://...)"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-blue-700 focus:outline-none"
                    />
                    {(logoDataUrl || logoUrl) && (
                      <div className="flex items-center gap-2 shrink-0">
                        <img
                          src={logoDataUrl || logoUrl}
                          alt="Logo preview"
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 rounded border border-slate-200 bg-white object-contain p-0.5"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setLogoDataUrl('');
                            setLogoUrl('');
                          }}
                          className="text-xs font-medium text-red-600 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">PNG, JPG, or WebP up to 2 MB. You can update it anytime in your Website Admin panel.</p>
                </div>

                {mode === 'paid' && (
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <input
                      type="text"
                      value={offerCode}
                      onChange={(e) => setOfferCode(e.target.value.toUpperCase())}
                      placeholder="Promo code (optional)"
                      className="w-44 rounded border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs"
                    />
                    <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                      Due Today: {formatInr(computeTotal())}
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Creating your website...' : 'Create Website & Go to Admin Login'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
