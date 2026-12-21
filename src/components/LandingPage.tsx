import React, { useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Globe, Search, ShoppingBag, Store, XCircle } from 'lucide-react';
import type { Offer, Plan, PlatformSettings, ProductType, SessionState, SubdomainCheck } from '../types';
import { apiFetch, formatInr } from '../lib/api';

interface LandingPageProps {
  plans: Plan[];
  offers: Offer[];
  settings: PlatformSettings | null;
  session: SessionState | null;
  onStartLaunch: (opts: { planId?: string; mode?: 'trial' | 'paid'; subdomain?: string }) => void;
  onOpenStorefront: (subdomain: string) => void;
  onGoCustomerLogin: () => void;
  onGoAdminLogin: () => void;
  onGoDashboard: () => void;
  onGoAdmin: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  plans,
  offers,
  settings,
  session,
  onStartLaunch,
  onOpenStorefront,
  onGoCustomerLogin,
  onGoAdminLogin,
  onGoDashboard,
  onGoAdmin,
}) => {
  const [productFilter, setProductFilter] = useState<'all' | ProductType>('all');
  const [subInput, setSubInput] = useState('');
  const [checkingSub, setCheckingSub] = useState(false);
  const [subResult, setSubResult] = useState<SubdomainCheck | null>(null);

  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqMessage, setEnqMessage] = useState('');
  const [enqStatus, setEnqStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [enqError, setEnqError] = useState('');

  const visiblePlans =
    productFilter === 'all' ? plans : plans.filter((p) => p.productType === productFilter);

  const handleCheckSubdomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subInput.trim()) return;
    setCheckingSub(true);
    try {
      const res = await apiFetch<SubdomainCheck>(
        `/api/public/check-subdomain?name=${encodeURIComponent(subInput.trim())}`
      );
      setSubResult(res);
    } catch {
      setSubResult({
        subdomain: subInput.trim(),
        fqdn: '',
        available: false,
        reason: 'Could not check availability right now. Try again.',
      });
    } finally {
      setCheckingSub(false);
    }
  };

  const handleEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnqStatus('sending');
    setEnqError('');
    try {
      await apiFetch('/api/public/enquiry', {
        method: 'POST',
        body: JSON.stringify({
          name: enqName,
          phone: enqPhone,
          email: enqEmail,
          subject: 'ShopCom Website Enquiry',
          message: enqMessage,
        }),
      });
      setEnqStatus('sent');
      setEnqName('');
      setEnqPhone('');
      setEnqEmail('');
      setEnqMessage('');
    } catch (err) {
      setEnqStatus('error');
      setEnqError(err instanceof Error ? err.message : 'Unable to send enquiry.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6">
          <a href="#top" className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ShopCom
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#products" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Products</a>
            <a href="#pricing" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Pricing</a>
            <a href="#subdomain" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Subdomain</a>
            <a href="#enquiry" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Contact</a>
          </nav>

          <div className="flex items-center shrink-0">
            {session?.role === 'client' ? (
              <button
                type="button"
                onClick={onGoDashboard}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Customer Dashboard
              </button>
            ) : session?.role === 'owner' ? (
              <button
                type="button"
                onClick={onGoAdmin}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Admin Console
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoCustomerLogin}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Customer Login
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero + Live Subdomain Availability Checker */}
      <section id="top" className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-14 lg:py-20">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  shopcom.in · Launch live in 2 minutes · 10-day free trial
                </p>
                <h1
                  className="mt-4 font-display font-bold tracking-tight text-slate-900"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08, textWrap: 'balance' }}
                >
                  Create your business website in 2 minutes.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                  Pick between our Simple Catalogue Website or Full E-Commerce Website, claim a free{' '}
                  <span className="font-mono text-slate-900">*.shopcom.in</span> subdomain or connect your own domain, and manage products, billing, Razorpay, Shiprocket, and WhatsApp in one dashboard.
                </p>

                {/* Live Subdomain Checker right inside Hero */}
                <div id="subdomain" className="mt-8 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <label htmlFor="hero-subdomain" className="block text-xs font-semibold text-slate-800">
                    Check your free shopcom.in subdomain availability
                  </label>
                  <form onSubmit={handleCheckSubdomain} className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <div className="flex flex-1 items-center rounded-lg border border-slate-300 bg-white px-3 focus-within:border-blue-700">
                      <input
                        id="hero-subdomain"
                        type="text"
                        value={subInput}
                        onChange={(e) => {
                          setSubInput(e.target.value);
                          setSubResult(null);
                        }}
                        placeholder="yourbrand"
                        className="w-full py-2.5 text-sm font-mono text-slate-900 outline-none"
                      />
                      <span className="pl-2 text-xs font-mono text-slate-500 whitespace-nowrap">.shopcom.in</span>
                    </div>
                    <button
                      type="submit"
                      disabled={checkingSub || !subInput.trim()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Search className="h-3.5 w-3.5" />
                      {checkingSub ? 'Checking...' : 'Check'}
                    </button>
                  </form>

                  {subResult && (
                    <div
                      className={`mt-3 flex flex-col justify-between gap-2 rounded-lg border px-3 py-2.5 text-xs sm:flex-row sm:items-center ${
                        subResult.available
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-red-200 bg-red-50 text-red-900'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        {subResult.available ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        ) : (
                          <XCircle className="h-4 w-4 shrink-0 text-red-700" />
                        )}
                        {subResult.reason}
                      </span>
                      {subResult.available && (
                        <button
                          type="button"
                          onClick={() =>
                            onStartLaunch({
                              planId: plans[0]?.id || 'plan_cat_basic',
                              mode: 'trial',
                              subdomain: subResult.subdomain,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Claim &amp; Launch
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onStartLaunch({ planId: plans[0]?.id || 'plan_cat_basic', mode: 'trial' })}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Start 10-Day Free Trial
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onGoCustomerLogin}
                    className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    WhatsApp OTP Login
                  </button>
                </div>
              </div>

              <div className="mt-8 border-t border-slate-200 pt-5 text-xs text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-2 tabular-nums">
                <span>Simple Catalogue from ₹5,000</span>
                <span aria-hidden="true">·</span>
                <span>Full E-Commerce from ₹15,000</span>
                <span aria-hidden="true">·</span>
                <span>Renewals from ₹500/yr</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <img
                  src="/src/assets/images/hero_shopcom_studio_1797465201171.jpg"
                  alt="ShopCom website builder and e-commerce storefront workspace"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 3-Step 2-Minute Launch Strip */}
          <div className="mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 md:grid-cols-3">
            <div className="bg-white p-6">
              <p className="font-mono text-xs text-blue-700">Step 01 · 30 seconds</p>
              <h3 className="mt-2 text-sm font-semibold text-slate-900">Choose your product &amp; plan</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Start with a 10-day free trial or activate Simple Catalogue / Full E-Commerce immediately.
              </p>
            </div>
            <div className="bg-white p-6">
              <p className="font-mono text-xs text-blue-700">Step 02 · 30 seconds</p>
              <h3 className="mt-2 text-sm font-semibold text-slate-900">Claim your *.shopcom.in address</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Verify subdomain availability live or connect your own custom domain now or later.
              </p>
            </div>
            <div className="bg-white p-6">
              <p className="font-mono text-xs text-blue-700">Step 03 · 60 seconds</p>
              <h3 className="mt-2 text-sm font-semibold text-slate-900">Log in, add products &amp; go live</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Manage products, debtors/creditors billing, wallet balance, Razorpay, Shiprocket, and WhatsApp.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Only 2 Products Showcase */}
      <section id="products" className="mx-auto max-w-7xl px-6 py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-blue-700">Our 2 Website Products</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
            Focused, fast websites built for Indian businesses
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between">
            <div>
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[16/9]">
                <img
                  src="/src/assets/images/showcase_accounting_workspace_1797465201767.jpg"
                  alt="Simple catalogue website and billing ledger"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="mt-5 flex items-center gap-2 text-blue-700">
                <Store className="h-5 w-5" />
                <span className="text-xs font-semibold">Product 01</span>
              </div>
              <h3 className="mt-2 font-display text-2xl font-bold text-slate-900">Simple Catalogue Website</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Ideal for wholesalers, showrooms, and local shops. Showcase products cleanly, accept direct WhatsApp enquiries, link your custom domain, and track GST billing with debtors and creditors.
              </p>
            </div>
            <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">From ₹5,000 Yr 1 · ₹500/yr renewal</span>
              <button
                type="button"
                onClick={() => onStartLaunch({ planId: 'plan_cat_basic', mode: 'trial' })}
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Free Trial →
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col justify-between">
            <div>
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[16/9]">
                <img
                  src="/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg"
                  alt="Full e-commerce shopping cart and shipping platform"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="mt-5 flex items-center gap-2 text-blue-700">
                <ShoppingBag className="h-5 w-5" />
                <span className="text-xs font-semibold">Product 02</span>
              </div>
              <h3 className="mt-2 font-display text-2xl font-bold text-slate-900">Full E-Commerce Website</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Complete shopping cart, checkout, order queue, SEO management, Razorpay payment gateway, Shiprocket AWB shipping, WhatsApp order notifications, and wallet payouts.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">From ₹15,000 Yr 1 · ₹3,000/yr renewal</span>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenStorefront('aromacraft')}
                  className="text-xs font-semibold text-slate-700 hover:text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Preview Live E-Commerce Demo →
                </button>
                <button
                  type="button"
                  onClick={() => onStartLaunch({ planId: 'plan_ecom_launch', mode: 'trial' })}
                  className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Start Free Trial →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Transparent Plans for the 2 Products */}
      <section id="pricing" className="border-t border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-medium text-blue-700">Plans &amp; Pricing</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
                Simple annual plans with 10-day free trial
              </h2>
              {offers.length > 0 && (
                <p className="mt-2 text-xs text-slate-600">
                  Active promo codes:{' '}
                  {offers.map((o, idx) => (
                    <span key={o.id}>
                      {idx > 0 ? ' · ' : ''}
                      <span className="font-mono font-semibold text-blue-700">{o.code}</span> ({o.title})
                    </span>
                  ))}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {[
                { key: 'all', label: 'All Plans' },
                { key: 'simple_catalogue', label: 'Simple Catalogue' },
                { key: 'full_ecommerce', label: 'Full E-Commerce' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setProductFilter(tab.key as 'all' | ProductType)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    productFilter === tab.key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {visiblePlans.map((plan) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {plan.productType === 'simple_catalogue' ? 'Simple Catalogue' : 'Full E-Commerce'}
                    <span aria-hidden="true"> · </span>
                    {plan.trialDays}-Day Trial
                  </p>
                  <h3 className="mt-2 font-display text-lg font-bold text-slate-900">{plan.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">{plan.audience}</p>
                  <div className="mt-4 border-t border-b border-slate-100 py-4">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {formatInr(plan.firstYearPrice)}
                      </span>
                      <span className="text-xs text-slate-500">Year 1</span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                      Then {formatInr(plan.renewalPrice)} / year
                    </p>
                    <p className="mt-1.5 font-mono text-xs text-slate-500 tabular-nums">
                      {(plan.storageLimitMb / 1024).toFixed(0)} GB storage · {plan.trafficLimitGb} GB traffic
                    </p>
                  </div>
                  <ul className="mt-4 space-y-2">
                    {plan.features.map((f, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-slate-700">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onStartLaunch({ planId: plan.id, mode: 'trial' })}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Free Trial
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartLaunch({ planId: plan.id, mode: 'paid' })}
                    className="rounded-lg bg-blue-700 px-2.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Buy Plan
                  </button>
                </div>
              </div>
            ))}
          </div>

          {settings && (
            <div className="mt-10 grid grid-cols-1 gap-6 rounded-xl border border-slate-200 bg-slate-50 p-6 md:grid-cols-3 text-xs text-slate-600 tabular-nums">
              <div>
                <p className="font-semibold text-slate-900">Managed Razorpay</p>
                <p className="mt-1">
                  Use ShopCom’s gateway at {settings.razorpayPlatformFeePercent}% fee (payouts credit to your Wallet) or connect your own keys at zero fee.
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">Managed Shiprocket</p>
                <p className="mt-1">
                  Ship straight from your pickup address (+{settings.shiprocketMarkupPercent}% handling) deducted from Wallet, or connect your own Shiprocket.
                </p>
              </div>
              <div>
                <p className="font-semibold text-slate-900">Managed WhatsApp API</p>
                <p className="mt-1">
                  ₹{settings.whatsappMessageRateInr.toFixed(2)} per order or OTP alert from Wallet, or add your own Meta Cloud API credentials.
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Enquiry Section */}
      <section id="enquiry" className="mx-auto max-w-7xl px-6 py-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-blue-700">Talk to ShopCom</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
              Need help moving your catalog online?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Send us a message and our team will respond directly inside your enquiry queue.
            </p>
            <div className="mt-6 space-y-1.5 border-t border-slate-200 pt-5 text-xs text-slate-600">
              <p className="flex items-center gap-2"><Globe className="h-3.5 w-3.5 text-slate-500" /> shopcom.in</p>
              <p>Demo Customer Login: <span className="font-mono">9876543210</span> (Active) · <span className="font-mono">9811122233</span> (Trial)</p>
              <p>Temporary Test OTP: <span className="font-mono font-semibold">123456</span></p>
            </div>
          </div>

          <form onSubmit={handleEnquiry} className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input
                type="text"
                required
                value={enqName}
                onChange={(e) => setEnqName(e.target.value)}
                placeholder="Your Name"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
              />
              <input
                type="tel"
                required
                value={enqPhone}
                onChange={(e) => setEnqPhone(e.target.value)}
                placeholder="WhatsApp Number"
                className="rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <input
              type="email"
              value={enqEmail}
              onChange={(e) => setEnqEmail(e.target.value)}
              placeholder="Business Email (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
            />
            <textarea
              rows={3}
              required
              value={enqMessage}
              onChange={(e) => setEnqMessage(e.target.value)}
              placeholder="Tell us whether you need a Simple Catalogue or Full E-Commerce site..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
            />
            {enqStatus === 'sent' && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                Enquiry submitted. You can view it in the ShopCom Admin Console.
              </p>
            )}
            {enqStatus === 'error' && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{enqError}</p>
            )}
            <button
              type="submit"
              disabled={enqStatus === 'sending'}
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {enqStatus === 'sending' ? 'Sending...' : 'Send Enquiry'}
            </button>
          </form>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p className="font-medium text-slate-700">ShopCom · shopcom.in — Create your website in 2 minutes</p>
          <div className="flex items-center gap-6">
            <button type="button" onClick={onGoCustomerLogin} className="hover:text-slate-900 cursor-pointer">
              Customer Login
            </button>
            <button type="button" onClick={onGoAdminLogin} className="hover:text-slate-900 cursor-pointer">
              Admin Login
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
