import React, { useState } from 'react';
import { ArrowRight, Check, Globe, Layers, ShieldCheck, Wallet } from 'lucide-react';
import type { Offer, Plan, PlatformSettings, ProductCategory } from '../types';
import { apiFetch, formatInr } from '../lib/api';

interface LandingPageProps {
  plans: Plan[];
  offers: Offer[];
  settings: PlatformSettings | null;
  onSelectPlan: (planId: string, mode: 'trial' | 'paid') => void;
  onOpenAuth: (mode: 'client' | 'owner') => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All 5 Website Types',
  ecommerce_catalogue: 'Simple Catalogue',
  ecommerce_full: 'Full E-Commerce',
  booking: 'Appointment Booking',
  portfolio: 'Portfolio Sites',
  restaurant: 'Restaurant Ordering',
};

export const LandingPage: React.FC<LandingPageProps> = ({
  plans,
  offers,
  settings,
  onSelectPlan,
  onOpenAuth,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [enquiryName, setEnquiryName] = useState('');
  const [enquiryPhone, setEnquiryPhone] = useState('');
  const [enquiryEmail, setEnquiryEmail] = useState('');
  const [enquirySubject, setEnquirySubject] = useState('Website & Pricing Inquiry');
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquiryState, setEnquiryState] = useState<'idle' | 'submitting' | 'sent' | 'error'>('idle');
  const [enquiryError, setEnquiryError] = useState('');

  const filteredPlans =
    selectedCategory === 'all' ? plans : plans.filter((p) => p.category === selectedCategory);

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnquiryState('submitting');
    setEnquiryError('');
    try {
      await apiFetch('/api/public/enquiry', {
        method: 'POST',
        body: JSON.stringify({
          name: enquiryName,
          phone: enquiryPhone,
          email: enquiryEmail,
          subject: enquirySubject,
          message: enquiryMessage,
        }),
      });
      setEnquiryState('sent');
      setEnquiryName('');
      setEnquiryPhone('');
      setEnquiryEmail('');
      setEnquiryMessage('');
    } catch (err) {
      setEnquiryState('error');
      setEnquiryError(err instanceof Error ? err.message : 'Unable to send enquiry.');
    }
  };

  const categorySummary = (cat: ProductCategory) => {
    if (cat === 'ecommerce_catalogue') return 'Simple Catalogue';
    if (cat === 'ecommerce_full') return 'Full E-Commerce';
    if (cat === 'booking') return 'Appointment Booking';
    if (cat === 'portfolio') return 'Portfolio Site';
    if (cat === 'restaurant') return 'Restaurant Ordering';
    return 'Website Suite';
  };

  return (
    <div className="bg-slate-50 text-slate-900">
      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-16 lg:py-20">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-between lg:col-span-6">
              <div>
                <p className="text-xs font-medium tracking-wide text-slate-500">
                  shopcom.in · Single-Server Commerce & Business Websites
                </p>
                <h1
                  className="mt-4 font-display font-bold tracking-tight text-slate-900"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08, textWrap: 'balance' }}
                >
                  Launch your business website, billing ledger, and shipping stack from one server.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                  ShopCom builds 5 dedicated website systems: simple catalogue stores, full-featured shopping cart websites, appointment booking sites, portfolio sites, and restaurant order management. Start with a 10-day free trial, connect your subdomain or custom domain, and manage debtors, creditors, Razorpay, Shiprocket, and WhatsApp inside one dashboard.
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onSelectPlan(plans[0]?.id || 'plan_cat_basic', 'trial')}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Start 10-Day Free Trial
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('client')}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    WhatsApp OTP Login
                  </button>
                </div>
              </div>

              <div className="mt-10 border-t border-slate-200 pt-6 text-xs text-slate-500 flex flex-wrap items-center gap-x-4 gap-y-2">
                <span>Plans from ₹5,000 Year 1</span>
                <span aria-hidden="true">·</span>
                <span>₹500/yr Hosting Renewal</span>
                <span aria-hidden="true">·</span>
                <span>No Separate Repos or Workers Needed</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <img
                  src="/src/assets/images/hero_shopcom_studio_1797465201171.jpg"
                  alt="ShopCom web development and e-commerce platform studio"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* 4-column metric/capability strip below hero split */}
          <div className="mt-12 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
            <div className="bg-white p-6">
              <Globe className="h-5 w-5 text-blue-700" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">Single-Server Multi-Tenant</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Instant <span className="font-mono">*.shopcom.in</span> subdomain or custom domain with managed storage and traffic quotas.
              </p>
            </div>
            <div className="bg-white p-6">
              <Wallet className="h-5 w-5 text-blue-700" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">Managed API Wallet</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Use your own Razorpay, Shiprocket & WhatsApp keys or toggle ShopCom managed APIs with automated wallet settlements.
              </p>
            </div>
            <div className="bg-white p-6">
              <Layers className="h-5 w-5 text-blue-700" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">Full Billing & Accounting</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Built-in GST invoicing, debtors receivable, creditors payable, and bank payout tracking per business.
              </p>
            </div>
            <div className="bg-white p-6">
              <ShieldCheck className="h-5 w-5 text-blue-700" />
              <h3 className="mt-3 text-sm font-semibold text-slate-900">Owner Feature Governance</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                ShopCom centrally enables or revokes managed APIs, storage tiers, offers, and project milestones.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Products & Architecture Showcase */}
      <section id="products" className="mx-auto max-w-7xl px-6 py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-blue-700">Website Products & Business Systems</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900" style={{ textWrap: 'balance' }}>
            Built for Indian retail, wholesale, clinics, and service studios
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Every client receives a dedicated admin workspace, homepage section builder, and milestone tracker hosted directly on ShopCom’s single server.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 flex flex-col justify-between">
            <div>
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[16/9]">
                <img
                  src="/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg"
                  alt="ShopCom e-commerce storefront and packaging"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">01. Simple Catalogue Websites</h3>
                  <p className="mt-1.5 text-sm text-slate-600">
                    Clean product grids, SKU management, SEO meta tags, and direct WhatsApp enquiry routing starting at ₹5,000 first year.
                  </p>
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900">02. Full-Featured E-Commerce</h3>
                  <p className="mt-1.5 text-sm text-slate-600">
                    Shopping cart, Razorpay online payments, Shiprocket AWB dispatch, and automated wallet disbursements at ₹15,000 first year.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 flex flex-col justify-between">
            <div>
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[4/3]">
                <img
                  src="/src/assets/images/showcase_accounting_workspace_1797465201767.jpg"
                  alt="ShopCom client billing and accounting dashboard"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <h3 className="mt-6 text-base font-semibold text-slate-900">03–05. Booking, Portfolio & Restaurant Systems</h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Every website type includes full GST billing, debtors receivable, creditors payable, and bank withdrawal tracking in your client dashboard.
              </p>
              <div className="mt-5 border-t border-slate-200 pt-4 text-xs text-slate-600 space-y-1.5">
                <p>03. Appointment Booking Sites — calendar slots & clinic/salon scheduling</p>
                <p>04. Portfolio Showcase Sites — editorial galleries & client enquiry capture</p>
                <p>05. Restaurant Order Management — menu, table/delivery orders & live kitchen flow</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Transparent Pricing & Plans */}
      <section id="pricing" className="border-t border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-medium text-blue-700">Transparent First-Year & Annual Renewal Pricing</p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
                Select a website plan or start a 10-day free trial
              </h2>
              {offers.length > 0 && (
                <p className="mt-2 text-xs text-slate-600">
                  Active offers:{' '}
                  {offers.map((o, idx) => (
                    <span key={o.id}>
                      {idx > 0 ? ' · ' : ''}
                      <span className="font-mono font-semibold text-blue-700">{o.code}</span> ({o.title})
                    </span>
                  ))}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedCategory(key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedCategory === key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredPlans.map((plan) => (
              <div
                key={plan.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{categorySummary(plan.category)}</span>
                    <span>{plan.trialDays}-Day Free Trial</span>
                  </div>
                  <h3 className="mt-2 font-display text-xl font-bold text-slate-900">{plan.name}</h3>
                  <p className="mt-1 text-xs font-medium text-slate-500">{plan.audience}</p>
                  <p className="mt-2.5 text-sm text-slate-600">{plan.tagline}</p>

                  <div className="mt-5 border-t border-b border-slate-100 py-4">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                        {formatInr(plan.firstYearPrice)}
                      </span>
                      <span className="text-xs text-slate-500">first year setup & hosting</span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-600 tabular-nums">
                      Then {formatInr(plan.renewalPrice)} / year maintenance & traffic
                    </p>
                    <p className="mt-2 font-mono text-xs text-slate-500 tabular-nums">
                      Quota: {(plan.storageLimitMb / 1024).toFixed(0)} GB storage · {plan.trafficLimitGb} GB traffic/yr
                    </p>
                  </div>

                  <ul className="mt-4 space-y-2">
                    {plan.features.map((feat, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-slate-700">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-700" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onSelectPlan(plan.id, 'trial')}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    10-Day Trial
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectPlan(plan.id, 'paid')}
                    className="rounded-lg bg-blue-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Buy Plan
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Transparent API Wallet Rates */}
          {settings && (
            <div className="mt-10 rounded-xl border border-slate-200 bg-slate-50 p-6">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">ShopCom Managed Razorpay</h4>
                  <p className="mt-1 text-xs text-slate-600 tabular-nums">
                    {settings.razorpayPlatformFeePercent}% gateway & disbursement charge when using ShopCom’s Razorpay. Funds credit directly to your ShopCom Wallet for bank withdrawal. Zero fee if using your own keys.
                  </p>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">ShopCom Managed Shiprocket</h4>
                  <p className="mt-1 text-xs text-slate-600 tabular-nums">
                    Enter your pickup address and ship immediately using ShopCom’s Shiprocket (+{settings.shiprocketMarkupPercent}% carrier handling). Shipping charges deduct automatically from your Wallet.
                  </p>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">ShopCom Managed WhatsApp API</h4>
                  <p className="mt-1 text-xs text-slate-600 tabular-nums">
                    ₹{settings.whatsappMessageRateInr.toFixed(2)} per customer order or OTP notification deducted from Wallet—or connect your own Meta WhatsApp Cloud API with zero wallet recharge needed.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Enquiry / Lead Capture */}
      <section id="enquiry" className="mx-auto max-w-7xl px-6 py-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium text-blue-700">Talk to ShopCom</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
              Need custom migration or bulk website templates?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Send your business requirements. Our team tracks every enquiry inside the ShopCom Owner Console and provisions custom storage or traffic tiers on demand.
            </p>
            <div className="mt-6 space-y-2 text-xs text-slate-600 border-t border-slate-200 pt-6">
              <p>Portal Domain: shopcom.in</p>
              <p>Demo Client WhatsApp Login: 9876543210 (Active) or 9811122233 (10-Day Trial)</p>
              <p>Temporary Test OTP (until WhatsApp Cloud API keys are added): 123456</p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleEnquirySubmit}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Full Name</label>
                  <input
                    type="text"
                    required
                    value={enquiryName}
                    onChange={(e) => setEnquiryName(e.target.value)}
                    placeholder="Rajesh Sharma"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">WhatsApp Phone</label>
                  <input
                    type="tel"
                    required
                    value={enquiryPhone}
                    onChange={(e) => setEnquiryPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Business Email</label>
                  <input
                    type="email"
                    value={enquiryEmail}
                    onChange={(e) => setEnquiryEmail(e.target.value)}
                    placeholder="owner@company.in"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Subject</label>
                  <input
                    type="text"
                    required
                    value={enquirySubject}
                    onChange={(e) => setEnquirySubject(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Project Requirements</label>
                <textarea
                  rows={3}
                  required
                  value={enquiryMessage}
                  onChange={(e) => setEnquiryMessage(e.target.value)}
                  placeholder="Tell us about your products, expected traffic, or custom domain..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>

              {enquiryState === 'sent' && (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  Enquiry submitted. You can inspect it in the Owner Admin console.
                </p>
              )}
              {enquiryState === 'error' && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                  {enquiryError}
                </p>
              )}

              <button
                type="submit"
                disabled={enquiryState === 'submitting'}
                className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {enquiryState === 'submitting' ? 'Submitting...' : 'Submit Enquiry'}
              </button>
            </form>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p className="font-medium text-slate-700">ShopCom · shopcom.in — Multi-Tenant Website & Commerce Infrastructure</p>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => onOpenAuth('client')} className="hover:text-slate-900 cursor-pointer">
              Client Login
            </button>
            <button type="button" onClick={() => onOpenAuth('owner')} className="hover:text-slate-900 cursor-pointer">
              Owner Backend
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
