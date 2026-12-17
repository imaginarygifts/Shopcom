import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, Globe, Lock } from 'lucide-react';
import type { AuthSession, Offer, Plan } from '../types';
import { apiFetch, formatInr } from '../lib/api';

interface OnboardingFlowProps {
  plans: Plan[];
  offers: Offer[];
  initialPlanId: string;
  initialMode: 'trial' | 'paid';
  onBack: () => void;
  onSuccess: (session: AuthSession) => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  plans,
  offers,
  initialPlanId,
  initialMode,
  onBack,
  onSuccess,
}) => {
  const [planId, setPlanId] = useState(initialPlanId || plans[0]?.id || '');
  const [mode, setMode] = useState<'trial' | 'paid'>(initialMode);
  const [subdomain, setSubdomain] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [offerCode, setOfferCode] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const selectedPlan = plans.find((p) => p.id === planId) || plans[0];

  const cleanSubPreview = (subdomain || businessName || 'yourstore')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);

  const matchedOffer = offers.find(
    (o) =>
      o.code.toUpperCase() === offerCode.trim().toUpperCase() &&
      (!o.applicablePlanId || o.applicablePlanId === planId)
  );

  let payable = selectedPlan ? selectedPlan.firstYearPrice : 0;
  if (matchedOffer && selectedPlan) {
    if (matchedOffer.discountType === 'percent') {
      payable = Math.max(0, Math.round(payable * (1 - matchedOffer.discountValue / 100)));
    } else {
      payable = Math.max(0, payable - matchedOffer.discountValue);
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const result = await apiFetch<AuthSession & { billedAmount: number }>('/api/onboarding/register', {
        method: 'POST',
        body: JSON.stringify({
          planId,
          mode,
          subdomain: cleanSubPreview,
          customDomain,
          offerCode,
          businessName,
          ownerName,
          username,
          email,
          phone,
          password,
        }),
      });
      onSuccess({
        token: result.token,
        role: 'client',
        clientId: result.clientId,
        displayName: result.displayName,
        phone: result.phone,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your website account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to ShopCom Home
      </button>

      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-6 md:p-8 space-y-8"
        >
          <div>
            <p className="text-xs font-medium text-blue-700">Direct Website Provisioning</p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              Create your ShopCom website & admin panel
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Hosted on ShopCom’s single server—choose a free 10-day trial or activate a paid plan right away.
            </p>
          </div>

          {/* Step 1: Plan & Trial vs Paid */}
          <div className="space-y-4 border-t border-slate-200 pt-6">
            <h2 className="text-sm font-semibold text-slate-900">01. Choose Website Plan & Billing Mode</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Website Product Plan</label>
                <select
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatInr(p.firstYearPrice)} Yr 1 · {formatInr(p.renewalPrice)}/yr)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Activation Mode</label>
                <div className="mt-1 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMode('trial')}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      mode === 'trial' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    10-Day Free Trial
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('paid')}
                    className={`rounded-md py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      mode === 'paid' ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Buy Plan Now
                  </button>
                </div>
              </div>
            </div>

            {mode === 'trial' && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
                <Lock className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                <div>
                  <span className="font-semibold">10-Day Trial Scope:</span> Explore the full admin panel, store settings, product catalogue, homepage builder, and billing app. Real order placement and Razorpay / Shiprocket / WhatsApp API integrations remain locked until you upgrade.
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Subdomain & Optional Domain */}
          <div className="space-y-4 border-t border-slate-200 pt-6">
            <h2 className="text-sm font-semibold text-slate-900">02. Subdomain & Custom Domain</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">ShopCom Subdomain</label>
                <div className="mt-1 flex items-center rounded-lg border border-slate-300 overflow-hidden focus-within:border-blue-700">
                  <input
                    type="text"
                    required
                    value={subdomain}
                    onChange={(e) => setSubdomain(e.target.value)}
                    placeholder="aromacraft"
                    className="w-full px-3 py-2 text-sm font-mono focus:outline-none"
                  />
                  <span className="bg-slate-100 border-l border-slate-300 px-3 py-2 text-xs font-mono text-slate-600 shrink-0">
                    .shopcom.in
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Custom Domain <span className="text-slate-400">(optional, or link later)</span>
                </label>
                <input
                  type="text"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="www.yourbrand.in"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Step 3: Admin Sign-Up Details */}
          <div className="space-y-4 border-t border-slate-200 pt-6">
            <h2 className="text-sm font-semibold text-slate-900">03. Business & Admin Login Credentials</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Business / Store Name</label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="Narmada Organics"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Owner Full Name</label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Ankit Patel"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Admin Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="narmadaadmin"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">WhatsApp Mobile (for OTP Login)</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Admin Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ankit@narmadaorganics.in"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Admin Panel Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
            </div>

            {mode === 'paid' && (
              <div className="sm:w-1/2">
                <label className="block text-xs font-medium text-slate-700">Promo / Offer Code (optional)</label>
                <input
                  type="text"
                  value={offerCode}
                  onChange={(e) => setOfferCode(e.target.value)}
                  placeholder="SHOPCOM10"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:border-blue-700 focus:outline-none"
                />
                {matchedOffer && (
                  <p className="mt-1 text-xs text-emerald-700 font-medium">
                    Applied: {matchedOffer.title}
                  </p>
                )}
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {submitting
              ? 'Provisioning Website on ShopCom Server...'
              : mode === 'trial'
              ? 'Create 10-Day Free Trial Website'
              : `Activate Website (${formatInr(payable)} First Year)`}
          </button>
        </form>

        {/* Order Summary Sidebar */}
        <aside className="lg:col-span-4 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-sm font-semibold text-slate-900">Provisioning Summary</h3>
            {selectedPlan && (
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600">Selected Plan</span>
                  <span className="font-semibold text-slate-900">{selectedPlan.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Subdomain URL</span>
                  <span className="font-mono text-xs text-blue-700">{cleanSubPreview}.shopcom.in</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Server Storage</span>
                  <span className="font-mono text-xs tabular-nums">
                    {(selectedPlan.storageLimitMb / 1024).toFixed(0)} GB SSD
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Annual Traffic</span>
                  <span className="font-mono text-xs tabular-nums">{selectedPlan.trafficLimitGb} GB/yr</span>
                </div>
                <div className="border-t border-slate-200 pt-3 flex justify-between">
                  <span className="text-slate-600">Renewal (Year 2+)</span>
                  <span className="font-mono text-xs tabular-nums">
                    {formatInr(selectedPlan.renewalPrice)} / yr
                  </span>
                </div>
                <div className="border-t border-slate-200 pt-3 flex justify-between items-baseline">
                  <span className="font-semibold text-slate-900">Due Today</span>
                  <span className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {mode === 'trial' ? '₹0 (10-Day Trial)' : formatInr(payable)}
                  </span>
                </div>
              </div>
            )}
            <div className="mt-6 border-t border-slate-200 pt-4 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Globe className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                <span>Connected to ShopCom single-server router</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-blue-700 shrink-0" />
                <span>Template slot auto-linked for future deployment</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
