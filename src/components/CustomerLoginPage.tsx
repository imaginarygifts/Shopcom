import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Globe, KeyRound, MessageSquare, Search, Upload, XCircle } from 'lucide-react';
import type { Offer, OnboardedInfo, Plan, SessionState, SubdomainCheck } from '../types';
import { apiFetch, formatInr } from '../lib/api';

interface CustomerLoginPageProps {
  initialTab: 'login' | 'launch';
  initialPlanId?: string;
  initialMode?: 'trial' | 'paid';
  initialSubdomain?: string;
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
  plans,
  offers,
  onAuthenticated,
  onOnboarded,
  onBackHome,
  onGoAdminLogin,
}) => {
  const [tab, setTab] = useState<'login' | 'launch'>(initialTab);
  const [authMethod, setAuthMethod] = useState<'otp' | 'password'>('otp');

  // Login state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpHint, setOtpHint] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // 2-Minute Launch / Register state
  const [planId, setPlanId] = useState(initialPlanId || plans[0]?.id || 'plan_cat_basic');
  const [mode, setMode] = useState<'trial' | 'paid'>(initialMode || 'trial');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [subdomain, setSubdomain] = useState(initialSubdomain || '');
  const [customDomain, setCustomDomain] = useState('');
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
    if (initialMode) setMode(initialMode);
    if (initialSubdomain) setSubdomain(initialSubdomain);
  }, [initialPlanId, initialMode, initialSubdomain]);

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

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<{ message: string; testOtpHint?: string }>('/api/auth/whatsapp/send-otp', {
        method: 'POST',
        body: JSON.stringify({ phone: otpPhone }),
      });
      setOtpSent(true);
      setOtpHint(res.message);
      if (res.testOtpHint) setOtpCode(res.testOtpHint);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const session = await apiFetch<SessionState>('/api/auth/whatsapp/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ phone: otpPhone, otp: otpCode }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const session = await apiFetch<SessionState>('/api/auth/customer-login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password: loginPassword }),
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid login credentials.');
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
            customDomain,
            offerCode,
            logoUrl,
            logoDataUrl,
          }),
        }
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
      {/* Top Bar */}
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
          <div className="flex items-center gap-4 text-xs">
            <button
              type="button"
              onClick={onGoAdminLogin}
              className="text-slate-500 hover:text-slate-900 cursor-pointer whitespace-nowrap"
            >
              Admin Login →
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 items-center px-6 py-10">
        <div className="grid w-full grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white lg:grid-cols-12">
          {/* Left Panel */}
          <div className="flex flex-col justify-between bg-slate-900 p-8 text-white lg:col-span-4">
            <div>
              <p className="text-xs font-medium text-blue-300">Customer Portal · shopcom.in</p>
              <h1 className="mt-3 font-display text-2xl font-bold tracking-tight">
                {tab === 'launch' ? 'Create your website in 2 minutes.' : 'Sign in to your ShopCom dashboard.'}
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                Manage your Simple Catalogue or Full E-Commerce site, custom domain, billing ledger, wallet payouts, and API toggles in one place.
              </p>
            </div>
            <div className="mt-8 space-y-2 border-t border-slate-800 pt-5 text-xs text-slate-300">
              <p>Demo Active Store: <span className="font-mono text-white">9876543210</span></p>
              <p>Demo 10-Day Trial: <span className="font-mono text-white">9811122233</span></p>
              <p>Test WhatsApp OTP: <span className="font-mono text-emerald-300">123456</span></p>
              <p>Demo Password: <span className="font-mono text-white">ShopComDemo@2026</span></p>
            </div>
          </div>

          {/* Right Form Panel */}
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
                Create Website in 2 Min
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
                      setAuthMethod('otp');
                      setError('');
                    }}
                    className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 cursor-pointer ${
                      authMethod === 'otp'
                        ? 'border-blue-700 text-blue-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    WhatsApp OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMethod('password');
                      setError('');
                    }}
                    className={`inline-flex items-center gap-1.5 border-b-2 pb-2.5 cursor-pointer ${
                      authMethod === 'password'
                        ? 'border-blue-700 text-blue-700'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Email / Phone &amp; Password
                  </button>
                </div>

                {authMethod === 'otp' ? (
                  !otpSent ? (
                    <form onSubmit={handleSendOtp} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-700">Registered WhatsApp Number</label>
                        <input
                          type="tel"
                          required
                          value={otpPhone}
                          onChange={(e) => setOtpPhone(e.target.value)}
                          placeholder="9876543210"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-lg bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                      >
                        {busy ? 'Sending OTP...' : 'Send WhatsApp OTP'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-4">
                      {otpHint && (
                        <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                          {otpHint}
                        </p>
                      )}
                      <div>
                        <label className="block text-xs font-medium text-slate-700">Enter 6-digit OTP</label>
                        <input
                          type="text"
                          required
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value)}
                          placeholder="123456"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono tracking-widest focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setOtpSent(false)}
                          className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Change Number
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="flex-1 rounded-lg bg-blue-700 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                        >
                          {busy ? 'Signing in...' : 'Verify & Open Dashboard'}
                        </button>
                      </div>
                    </form>
                  )
                ) : (
                  <form onSubmit={handlePasswordLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">Email, Username, or WhatsApp Phone</label>
                      <input
                        type="text"
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="rohan@aromacraft.in"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">Password</label>
                      <input
                        type="password"
                        required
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
                      {busy ? 'Signing in...' : 'Sign In to Dashboard'}
                    </button>
                  </form>
                )}
              </div>
            ) : (
              <form onSubmit={handleLaunchRegister} className="mt-6 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Select Website Plan</label>
                    <select
                      value={planId}
                      onChange={(e) => setPlanId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.productType === 'simple_catalogue' ? 'Catalogue' : 'E-Commerce'}) — {formatInr(p.firstYearPrice)}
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
                        10-Day Free Trial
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

                {/* Live Subdomain Check */}
                <div>
                  <label className="block text-xs font-medium text-slate-700">Choose your free shopcom.in Subdomain</label>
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
                        placeholder="mybrand"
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
                    placeholder="Business / Store Name"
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
                    placeholder="Email Address"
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
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Admin Secured Key (6+ chars)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    placeholder="Own domain (optional, e.g. mybrand.in)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                  />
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
                  <p className="text-[11px] text-slate-500">PNG, JPG, or WebP up to 2 MB. You can update it anytime inside your Admin Panel.</p>
                </div>

                {mode === 'paid' && (
                  <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                    <input
                      type="text"
                      value={offerCode}
                      onChange={(e) => setOfferCode(e.target.value.toUpperCase())}
                      placeholder="Promo code (e.g. SHOPCOM10)"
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
                  {busy
                    ? 'Onboarding your website...'
                    : mode === 'trial'
                      ? 'Onboard & Open Store Admin Login'
                      : 'Onboard, Activate & Open Admin Login'}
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
