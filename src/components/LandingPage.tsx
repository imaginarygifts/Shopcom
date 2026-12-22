import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  Film,
  Globe,
  Play,
  Search,
  XCircle,
} from 'lucide-react';
import type {
  CatalogProduct,
  Offer,
  Plan,
  PlatformSettings,
  SessionState,
  SubdomainCheck,
} from '../types';
import { apiFetch, formatInr } from '../lib/api';

interface LandingPageProps {
  products: CatalogProduct[];
  plans: Plan[];
  offers: Offer[];
  settings: PlatformSettings | null;
  session: SessionState | null;
  onStartLaunch: (opts: { planId?: string; mode?: 'trial' | 'paid'; subdomain?: string; label?: string }) => void;
  onPreviewTemplate: (slug: string) => void;
  onGoCustomerLogin: () => void;
  onGoAdminLogin: () => void;
  onGoPortal: () => void;
  onGoAdmin: () => void;
}

function getYouTubeEmbedId(raw: string): string | null {
  try {
    const trimmed = raw.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const u = new URL(trimmed);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
    if (u.pathname.includes('/shorts/')) return u.pathname.split('/shorts/')[1].split('/')[0] || null;
    if (u.pathname.includes('/embed/')) return u.pathname.split('/embed/')[1].split('/')[0] || null;
    return u.searchParams.get('v');
  } catch {
    return null;
  }
}

export const LandingPage: React.FC<LandingPageProps> = ({
  products,
  plans,
  offers,
  settings,
  session,
  onStartLaunch,
  onPreviewTemplate,
  onGoCustomerLogin,
  onGoAdminLogin,
  onGoPortal,
  onGoAdmin,
}) => {
  const [subInput, setSubInput] = useState('');
  const [checkingSub, setCheckingSub] = useState(false);
  const [subResult, setSubResult] = useState<SubdomainCheck | null>(null);

  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqMessage, setEnqMessage] = useState('');
  const [enqStatus, setEnqStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [enqError, setEnqError] = useState('');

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
          subject: 'ShopCom Contact Enquiry',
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
      setEnqError(err instanceof Error ? err.message : 'Unable to send message.');
    }
  };

  const firstPlanId = plans[0]?.id;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-6">
          <a href="#top" className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ShopCom
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#products" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Products &amp; Plans</a>
            <a href="#subdomain" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Check Domain</a>
            <a href="#contact" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">Contact</a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {session?.role === 'customer' || session?.role === 'client' ? (
              <button
                type="button"
                onClick={onGoPortal}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dashboard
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

      {/* Clean Hero + Subdomain Availability Checker */}
      <section id="top" className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-14 lg:py-20">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-semibold text-blue-700">shopcom.in · Launch your live website today</p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-slate-900"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08, textWrap: 'balance' }}
              >
                Build and launch your business website on your own subdomain.
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                Choose a website product, claim your free <span className="font-mono text-slate-900">yourbrand.shopcom.in</span> address, and manage everything from your own admin panel. Connect your custom domain anytime via DNS settings.
              </p>

              {/* Subdomain Checker */}
              <div id="subdomain" className="mt-7 max-w-xl rounded-xl border border-slate-200 bg-slate-50 p-4">
                <label htmlFor="hero-subdomain" className="block text-xs font-semibold text-slate-800">
                  Check your shopcom.in subdomain availability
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
                      placeholder="sellfix"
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
                    {subResult.available && firstPlanId && (
                      <button
                        type="button"
                        onClick={() =>
                          onStartLaunch({
                            planId: firstPlanId,
                            mode: 'trial',
                            subdomain: subResult.subdomain,
                            label: `${subResult.subdomain}.shopcom.in — Start Free Trial`,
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
                <a
                  href="#products"
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 transition-colors"
                >
                  Explore Products &amp; Plans
                  <ArrowRight className="h-4 w-4" />
                </a>
                <a
                  href="#contact"
                  className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors"
                >
                  Contact Us
                </a>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 aspect-[4/3]">
                <img
                  src="/src/assets/images/hero_shopcom_studio_1797465201171.jpg"
                  alt="ShopCom website platform"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Products Showcase: Name -> Images -> Features -> Vertical Videos -> Plans */}
      <section id="products" className="mx-auto max-w-7xl px-6 py-16 space-y-16">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-blue-700">Our Website Products</p>
            <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-900">
              Explore every product, demo &amp; plan
            </h2>
          </div>
          {offers.length > 0 && (
            <p className="text-xs text-slate-600">
              Active offers:{' '}
              {offers.map((o, i) => (
                <span key={o.id}>
                  {i > 0 ? ' · ' : ''}
                  <span className="font-mono font-bold text-blue-700">{o.code}</span> ({o.title})
                </span>
              ))}
            </p>
          )}
        </div>

        {products.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Products will appear here once published from the ShopCom Admin Console.
          </div>
        ) : (
          products.map((product, idx) => {
            const productPlans = plans.filter((p) => (p.productId || p.productType) === product.id);
            return (
              <article
                key={product.id}
                className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 space-y-8 shadow-xs"
              >
                {/* 1. Product Name & Overview */}
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between border-b border-slate-100 pb-6">
                  <div className="max-w-2xl">
                    <p className="font-mono text-xs font-semibold text-blue-700 uppercase tracking-wider">
                      Product {String(idx + 1).padStart(2, '0')} · {product.category}
                    </p>
                    <h3 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-900">
                      {product.name}
                    </h3>
                    {product.tagline && (
                      <p className="mt-2 text-base font-medium text-slate-700">{product.tagline}</p>
                    )}
                    {product.description && (
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">{product.description}</p>
                    )}
                  </div>
                  {product.templateSlug && (
                    <button
                      type="button"
                      onClick={() => onPreviewTemplate(product.templateSlug!)}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Eye className="h-4 w-4 text-blue-700" />
                      Preview Live Template
                    </button>
                  )}
                </div>

                {/* 2. Product Images */}
                {product.images.length > 0 && (
                  <div
                    className={`grid gap-4 ${
                      product.images.length === 1
                        ? 'grid-cols-1'
                        : product.images.length === 2
                          ? 'grid-cols-1 md:grid-cols-2'
                          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                    }`}
                  >
                    {product.images.map((imgUrl, i) => (
                      <div
                        key={i}
                        className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 aspect-[16/9]"
                      >
                        <img
                          src={imgUrl}
                          alt={`${product.name} screenshot ${i + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* 3. Product Features */}
                {product.features.length > 0 && (
                  <div>
                    <h4 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-4">
                      Key Features Included
                    </h4>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {product.features.map((feat, i) => (
                        <div
                          key={i}
                          className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm text-slate-800"
                        >
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 4. Vertical Videos (9:16) of Features & Demos */}
                {product.videos.length > 0 && (
                  <div>
                    <div className="flex items-center gap-2 mb-4">
                      <Film className="h-4 w-4 text-blue-700" />
                      <h4 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                        Feature &amp; Demo Videos
                      </h4>
                    </div>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                      {product.videos.map((vid) => {
                        const ytId = getYouTubeEmbedId(vid.url);
                        return (
                          <div
                            key={vid.id}
                            className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-white"
                          >
                            <div className="relative aspect-[9/16] w-full bg-slate-900">
                              {ytId ? (
                                <iframe
                                  title={vid.title}
                                  src={`https://www.youtube.com/embed/${ytId}`}
                                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                  allowFullScreen
                                  className="h-full w-full border-0"
                                />
                              ) : (
                                <video
                                  src={vid.url}
                                  poster={vid.thumbnailUrl || undefined}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="h-full w-full object-cover"
                                />
                              )}
                            </div>
                            <div className="flex items-center gap-2 px-3 py-2.5 text-xs font-medium">
                              <Play className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                              <span className="truncate">{vid.title}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 5. Plans for this Product */}
                {productPlans.length > 0 && (
                  <div className="border-t border-slate-100 pt-6">
                    <h4 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-4">
                      Plans &amp; Pricing for {product.name}
                    </h4>
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                      {productPlans.map((plan) => (
                        <div
                          key={plan.id}
                          className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-6"
                        >
                          <div>
                            <p className="text-xs font-medium text-slate-500">
                              {plan.audience} · {plan.trialDays}-Day Free Trial
                            </p>
                            <h5 className="mt-1 font-display text-xl font-bold text-slate-900">{plan.name}</h5>
                            <div className="mt-4 border-y border-slate-200 py-3">
                              <div className="flex items-baseline gap-1.5">
                                <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                                  {formatInr(plan.firstYearPrice)}
                                </span>
                                <span className="text-xs text-slate-500">Year 1</span>
                              </div>
                              <p className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
                                Renewal: {formatInr(plan.renewalPrice)} / year
                              </p>
                              <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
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
                              onClick={() =>
                                onStartLaunch({
                                  planId: plan.id,
                                  mode: 'trial',
                                  label: `${product.name} — ${plan.name} (${plan.trialDays}-Day Trial)`,
                                })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                            >
                              Start Trial
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onStartLaunch({
                                  planId: plan.id,
                                  mode: 'paid',
                                  label: `${product.name} — ${plan.name} (${formatInr(plan.firstYearPrice)})`,
                                })
                              }
                              className="rounded-lg bg-blue-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
                            >
                              Buy Plan
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}

        {settings && (
          <div className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-200 bg-white p-6 md:grid-cols-3 text-xs text-slate-600 tabular-nums">
            <div>
              <p className="font-semibold text-slate-900">Managed Razorpay</p>
              <p className="mt-1">
                Use ShopCom’s gateway at {settings.razorpayPlatformFeePercent}% fee or connect your own keys inside your website admin panel.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">Managed Shiprocket</p>
              <p className="mt-1">
                Generate shipping AWBs with +{settings.shiprocketMarkupPercent}% handling or plug in your own Shiprocket account.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">Custom Domain DNS</p>
              <p className="mt-1">
                Launch immediately on <span className="font-mono">yourbrand.shopcom.in</span> and link your own domain via CNAME/TXT records anytime.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Contact Form */}
      <section id="contact" className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-6 py-16 grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold text-blue-700">Contact ShopCom</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-slate-900">
              Questions about launching your website?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Send us your requirements and our team will reach out to help you choose the right product, plan, or custom domain setup.
            </p>
            <p className="mt-6 flex items-center gap-2 text-xs text-slate-600 border-t border-slate-200 pt-5">
              <Globe className="h-4 w-4 text-slate-500" /> shopcom.in
            </p>
          </div>

          <form onSubmit={handleEnquiry} className="lg:col-span-7 rounded-2xl border border-slate-200 bg-slate-50 p-6 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <input
                type="text"
                required
                value={enqName}
                onChange={(e) => setEnqName(e.target.value)}
                placeholder="Your Name"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
              />
              <input
                type="tel"
                required
                value={enqPhone}
                onChange={(e) => setEnqPhone(e.target.value)}
                placeholder="Phone / WhatsApp Number"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
            <input
              type="email"
              value={enqEmail}
              onChange={(e) => setEnqEmail(e.target.value)}
              placeholder="Email Address (optional)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
            />
            <textarea
              rows={3}
              required
              value={enqMessage}
              onChange={(e) => setEnqMessage(e.target.value)}
              placeholder="Tell us what kind of website you want to build..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-700 focus:outline-none"
            />
            {enqStatus === 'sent' && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                Thank you! Your message has been received.
              </p>
            )}
            {enqStatus === 'error' && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{enqError}</p>
            )}
            <button
              type="submit"
              disabled={enqStatus === 'sending'}
              className="rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              {enqStatus === 'sending' ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-6 py-8 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p className="font-medium text-slate-700">ShopCom · shopcom.in</p>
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
