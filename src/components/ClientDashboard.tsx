import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Copy,
  FolderPlus,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plug,
  RefreshCw,
  Settings,
  ShoppingCart,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AccountingEntry,
  ClientAccount,
  ClientCategory,
  ClientCoupon,
  ClientOrder,
  ClientProduct,
  ClientReview,
  FrontendTheme,
  HomepageSection,
  HomepageSectionType,
  Milestone,
  Plan,
  PlatformSettings,
  WalletTransaction,
} from '../types';
import { apiFetch, formatInr } from '../lib/api';

type TabKey = 'overview' | 'store' | 'marketing' | 'orders' | 'accounting' | 'wallet' | 'apis' | 'settings';

interface DashboardPayload {
  client: ClientAccount;
  products: ClientProduct[];
  categories?: ClientCategory[];
  sections: HomepageSection[];
  coupons?: ClientCoupon[];
  reviews?: ClientReview[];
  milestones: Milestone[];
  accounting: AccountingEntry[];
  transactions: WalletTransaction[];
  orders: ClientOrder[];
  platformSettings: PlatformSettings;
}

interface ClientDashboardProps {
  token: string;
  clientId: string;
  plans: Plan[];
  onBackToWebsite: () => void;
  onBackToPortal?: () => void;
  onOpenStorefront: (subdomain: string) => void;
  onSignOut: () => void;
}

export const ClientDashboard: React.FC<ClientDashboardProps> = ({
  token,
  clientId,
  plans,
  onBackToWebsite,
  onBackToPortal,
  onOpenStorefront,
  onSignOut,
}) => {
  const [tab, setTab] = useState<TabKey>('overview');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Products & 7-type Homepage Builder
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCompare, setProdCompare] = useState('');
  const [prodStock, setProdStock] = useState('10');
  const [prodCat, setProdCat] = useState('General');
  const [prodDesc, setProdDesc] = useState('');
  const [catName, setCatName] = useState('');
  const [catImgUrl, setCatImgUrl] = useState('');
  const [dnsBusy, setDnsBusy] = useState(false);
  const [dnsMessage, setDnsMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [prodImgUrl, setProdImgUrl] = useState('');
  const [prodImgData, setProdImgData] = useState('');

  const [secType, setSecType] = useState<HomepageSectionType>('banner');
  const [secTitle, setSecTitle] = useState('');
  const [secSubtitle, setSecSubtitle] = useState('');
  const [secCta, setSecCta] = useState('Shop Now');
  const [secBadge, setSecBadge] = useState('');
  const [secImageUrl, setSecImageUrl] = useState('');
  const [secMultiUrls, setSecMultiUrls] = useState('');
  const [secHeight, setSecHeight] = useState('48');
  const [secLimit, setSecLimit] = useState('8');

  // Coupons
  const [cpnCode, setCpnCode] = useState('');
  const [cpnTitle, setCpnTitle] = useState('');
  const [cpnType, setCpnType] = useState<'percent' | 'flat'>('percent');
  const [cpnValue, setCpnValue] = useState('10');
  const [cpnMin, setCpnMin] = useState('0');

  const [ordCust, setOrdCust] = useState('');
  const [ordPhone, setOrdPhone] = useState('');
  const [ordItems, setOrdItems] = useState('');
  const [ordTotal, setOrdTotal] = useState('');
  const [ordDispatch, setOrdDispatch] = useState(true);

  const [accType, setAccType] = useState<'invoice_debtor' | 'bill_creditor'>('invoice_debtor');
  const [accParty, setAccParty] = useState('');
  const [accAmount, setAccAmount] = useState('');
  const [accTax, setAccTax] = useState('0');
  const [accRef, setAccRef] = useState('');

  const [rechargeAmt, setRechargeAmt] = useState('1000');
  const [withdrawAmt, setWithdrawAmt] = useState('');

  const [rzpKeyId, setRzpKeyId] = useState('');
  const [rzpKeySecret, setRzpKeySecret] = useState('');
  const [srEmail, setSrEmail] = useState('');
  const [srPass, setSrPass] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');
  const [waToken, setWaToken] = useState('');

  const [businessName, setBusinessName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoDataUrl, setLogoDataUrl] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAcct, setBankAcct] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [upiId, setUpiId] = useState('');

  const [frontendTheme, setFrontendTheme] = useState<FrontendTheme>('light');
  const [announcementText, setAnnouncementText] = useState('');
  const [aboutUs, setAboutUs] = useState('');
  const [shippingPolicy, setShippingPolicy] = useState('');
  const [refundPolicy, setRefundPolicy] = useState('');
  const [privacyPolicy, setPrivacyPolicy] = useState('');
  const [termsPolicy, setTermsPolicy] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [codEnabled, setCodEnabled] = useState(true);
  const [advanceEnabled, setAdvanceEnabled] = useState(false);
  const [shippingFee, setShippingFee] = useState('0');
  const [freeShipAbove, setFreeShipAbove] = useState('999');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<DashboardPayload>(`/api/clients/${clientId}/dashboard`, {}, token);
      setData(res);
      setBusinessName(res.client.businessName || '');
      setBusinessEmail(res.client.email || '');
      setLogoUrl(res.client.logoUrl || '');
      setLogoDataUrl('');
      setFrontendTheme(res.client.frontendTheme === 'dark' ? 'dark' : 'light');
      setAnnouncementText(res.client.announcementText || '');
      setAboutUs(res.client.aboutUs || '');
      setShippingPolicy(res.client.shippingPolicy || '');
      setRefundPolicy(res.client.refundPolicy || '');
      setPrivacyPolicy(res.client.privacyPolicy || '');
      setTermsPolicy(res.client.termsPolicy || '');
      setInstagramUrl(res.client.instagramUrl || '');
      setYoutubeUrl(res.client.youtubeUrl || '');
      setFacebookUrl(res.client.facebookUrl || '');
      setCodEnabled(Boolean(res.client.codEnabled));
      setAdvanceEnabled(Boolean(res.client.advancePaymentEnabled));
      setShippingFee(String(res.client.shippingFlatFee ?? 0));
      setFreeShipAbove(String(res.client.freeShippingAbove ?? 999));
      setCustomDomain(res.client.customDomain || '');
      setPickupAddress(res.client.pickupAddress || '');
      setGstin(res.client.gstin || '');
      setBankName(res.client.bankAccountName || '');
      setBankIfsc(res.client.bankIfsc || '');
      setUpiId(res.client.upiId || '');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load dashboard.' });
    } finally {
      setLoading(false);
    }
  }, [clientId, token]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn: () => Promise<void>, okMsg: string) => {
    setNotice(null);
    try {
      await fn();
      setNotice({ type: 'ok', text: okMsg });
      await load();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600">
        Loading your ShopCom customer dashboard...
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-sm text-red-700">
        <p>{notice?.text || 'Unable to load workspace.'}</p>
        <button type="button" onClick={onBackToWebsite} className="rounded-lg bg-slate-900 px-4 py-2 text-xs text-white cursor-pointer">
          Back to Website
        </button>
      </div>
    );
  }

  const { client, products, sections, milestones, accounting, transactions, orders, platformSettings } = data;
  const categories = data.categories || [];
  const coupons = data.coupons || [];
  const reviews = data.reviews || [];
  const isTrial = client.billingStatus === 'trial';

  const copyDnsValue = (key: string, value: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const handleVerifyDns = async () => {
    setDnsBusy(true);
    setDnsMessage(null);
    try {
      const res = await apiFetch<{ verified: boolean; message: string }>(
        `/api/clients/${clientId}/domain/verify`,
        { method: 'POST' },
        token
      );
      setDnsMessage({ ok: res.verified, text: res.message });
      await load();
    } catch (err) {
      setDnsMessage({ ok: false, text: err instanceof Error ? err.message : 'DNS check failed.' });
    } finally {
      setDnsBusy(false);
    }
  };
  const debtorsDue = accounting.filter((a) => a.entryType === 'invoice_debtor' && a.status !== 'paid').reduce((s, a) => s + a.amount, 0);
  const creditorsDue = accounting.filter((a) => a.entryType === 'bill_creditor' && a.status !== 'paid').reduce((s, a) => s + a.amount, 0);

  const navItems: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: 'store', label: 'Products & Builder', icon: <Package className="h-4 w-4" /> },
    { key: 'marketing', label: 'Coupons & Reviews', icon: <Tag className="h-4 w-4" /> },
    { key: 'orders', label: 'Orders', icon: <ShoppingCart className="h-4 w-4" /> },
    { key: 'accounting', label: 'Accounting', icon: <BookOpen className="h-4 w-4" /> },
    { key: 'wallet', label: 'Wallet & Payouts', icon: <Wallet className="h-4 w-4" /> },
    { key: 'apis', label: 'API Integrations', icon: <Plug className="h-4 w-4" /> },
    { key: 'settings', label: 'Store & Theme', icon: <Settings className="h-4 w-4" /> },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="px-2 pb-4 border-b border-slate-200 flex items-center gap-2.5">
          {client.logoUrl && (
            <img
              src={client.logoUrl}
              alt={`${client.businessName} logo`}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg border border-slate-200 object-contain bg-white p-0.5 shrink-0"
            />
          )}
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-slate-900">ShopCom</p>
            <p className="mt-0.5 truncate text-xs text-slate-500">{client.businessName}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenStorefront(client.subdomain)}
          className="mt-3 flex w-full items-center gap-2.5 rounded-lg bg-gradient-to-r from-[#ea580c] via-[#db2777] to-[#7c3aed] px-3 py-2 text-xs font-semibold text-white hover:opacity-95 cursor-pointer"
        >
          <ShoppingCart className="h-4 w-4" />
          Open Live Storefront
        </button>

        {onBackToPortal && (
          <button
            type="button"
            onClick={onBackToPortal}
            className="mt-2 flex w-full items-center gap-2.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-blue-700" />
            My Websites Portal
          </button>
        )}

        <button
          type="button"
          onClick={onBackToWebsite}
          className="mt-2 flex w-full items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
        >
          <Globe className="h-4 w-4 text-blue-700" />
          ShopCom Home
        </button>

        <nav className="mt-4 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setTab(item.key);
                setMobileMenu(false);
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                tab === item.key ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>
      </div>

      <button
        type="button"
        onClick={onSignOut}
        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
      >
        <LogOut className="h-4 w-4" />
        Sign Out
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenu && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenu(false)} />
          <div className="relative z-10 w-64 bg-white shadow-xl">
            <button
              type="button"
              onClick={() => setMobileMenu(false)}
              className="absolute right-3 top-3 rounded p-1 text-slate-500 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent()}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenu(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="truncate">
              <p className="text-xs text-slate-500">Customer Dashboard / <span className="text-slate-900 font-medium capitalize">{tab}</span></p>
              <p className="font-mono text-xs text-blue-700 truncate">{client.subdomain}.shopcom.in {client.customDomain ? `· ${client.customDomain}` : ''}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden sm:inline font-mono text-xs font-semibold text-slate-700 tabular-nums">
              Wallet: {formatInr(client.walletBalance)}
            </span>
            {isTrial && (
              <button
                type="button"
                onClick={() =>
                  act(
                    () => apiFetch(`/api/clients/${clientId}/upgrade-plan`, { method: 'POST', body: JSON.stringify({ planId: client.planId }) }, token).then(() => undefined),
                    'Plan upgraded! Live orders & API integrations are now unlocked.'
                  )
                }
                className="rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
              >
                Upgrade Plan
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
          {notice && (
            <div
              className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
                notice.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {notice.text}
            </div>
          )}

          {isTrial && (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 sm:flex-row sm:items-center">
              <p>
                <span className="font-semibold">10-Day Free Trial Active</span> — You can build products, homepage sections, and view billing. Real orders and live Razorpay / Shiprocket / WhatsApp APIs unlock when you upgrade.
              </p>
              <button
                type="button"
                onClick={() =>
                  act(
                    () => apiFetch(`/api/clients/${clientId}/upgrade-plan`, { method: 'POST', body: JSON.stringify({ planId: client.planId }) }, token).then(() => undefined),
                    'Account upgraded to active paid plan!'
                  )
                }
                className="rounded-lg bg-amber-900 px-3.5 py-2 font-semibold text-white hover:bg-amber-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Activate Paid Plan
              </button>
            </div>
          )}

          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Current Plan</p>
                  <p className="mt-1 font-display text-lg font-bold text-slate-900">{client.planName || client.planId}</p>
                  <p className="mt-1 text-xs font-medium text-blue-700 capitalize">{client.billingStatus}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">ShopCom Wallet</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">{formatInr(client.walletBalance)}</p>
                  <p className="mt-1 text-xs text-slate-500">For shipping &amp; payouts</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Debtors Receivable</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">{formatInr(debtorsDue)}</p>
                  <p className="mt-1 text-xs text-slate-500">Unpaid customer invoices</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Creditors Payable</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-red-700 tabular-nums">{formatInr(creditorsDue)}</p>
                  <p className="mt-1 text-xs text-slate-500">Pending supplier bills</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                  <h2 className="font-display text-base font-bold text-slate-900">Hosting &amp; Traffic Quota</h2>
                  <div className="text-xs text-slate-600 space-y-3 tabular-nums">
                    <div>
                      <div className="flex justify-between">
                        <span>Storage Used</span>
                        <span className="font-mono">{(client.storageUsedMb / 1024).toFixed(2)} / {(client.storageLimitMb / 1024).toFixed(0)} GB</span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-blue-700" style={{ width: `${Math.min(100, (client.storageUsedMb / client.storageLimitMb) * 100)}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between">
                        <span>Annual Traffic</span>
                        <span className="font-mono">{client.trafficUsedGb} / {client.trafficLimitGb} GB</span>
                      </div>
                      <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-slate-900" style={{ width: `${Math.min(100, (client.trafficUsedGb / client.trafficLimitGb) * 100)}%` }} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                  <h2 className="font-display text-base font-bold text-slate-900">Project Milestones</h2>
                  {milestones.length === 0 ? (
                    <p className="text-xs text-slate-500">No milestones assigned yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {milestones.map((m) => (
                        <div key={m.id} className="py-2.5 flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-slate-900">{m.title}</p>
                            <p className="text-slate-500">{m.notes}</p>
                          </div>
                          <span className="font-mono text-slate-600 shrink-0 capitalize">{m.status.replace('_', ' ')}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* PRODUCTS & 7-TYPE HOMEPAGE BUILDER */}
          {tab === 'store' && (
            <div className="space-y-6">
              {/* Store Categories CRUD */}
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <FolderPlus className="h-4 w-4 text-blue-700" />
                  <h2 className="font-display text-base font-bold text-slate-900">Store Categories ({categories.length})</h2>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(
                      () =>
                        apiFetch(
                          `/api/clients/${clientId}/categories`,
                          {
                            method: 'POST',
                            body: JSON.stringify({ name: catName, imageUrl: catImgUrl }),
                          },
                          token
                        ).then(() => {
                          setCatName('');
                          setCatImgUrl('');
                        }),
                      'Category added to your store.'
                    );
                  }}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-4"
                >
                  <input
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Category name (e.g. Gift Boxes)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="url"
                    value={catImgUrl}
                    onChange={(e) => setCatImgUrl(e.target.value)}
                    placeholder="Category Image URL (optional)"
                    className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button type="submit" className="rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer">
                    Add Category
                  </button>
                </form>
                {categories.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {categories.map((cat) => (
                      <div
                        key={cat.id}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800"
                      >
                        {cat.imageUrl && (
                          <img src={cat.imageUrl} alt={cat.name} referrerPolicy="no-referrer" className="h-4 w-4 rounded object-cover" />
                        )}
                        <span>{cat.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            act(
                              () => apiFetch(`/api/clients/${clientId}/categories/${cat.id}`, { method: 'DELETE' }, token).then(() => undefined),
                              'Category removed.'
                            )
                          }
                          className="text-red-500 hover:text-red-700 cursor-pointer"
                          title="Delete category"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900">Add Product ({products.length})</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(
                      () =>
                        apiFetch(
                          `/api/clients/${clientId}/products`,
                          {
                            method: 'POST',
                            body: JSON.stringify({
                              name: prodName,
                              price: Number(prodPrice),
                              compareAtPrice: Number(prodCompare || 0),
                              stock: Number(prodStock),
                              category: prodCat,
                              description: prodDesc,
                              imageUrl: prodImgUrl,
                              imageDataUrl: prodImgData || undefined,
                            }),
                          },
                          token
                        ).then(() => {
                          setProdName('');
                          setProdPrice('');
                          setProdCompare('');
                          setProdDesc('');
                          setProdImgUrl('');
                          setProdImgData('');
                        }),
                      'Product added to your live storefront.'
                    );
                  }}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-6"
                >
                  <input required value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="Product Name" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <input list="store-categories-list" value={prodCat} onChange={(e) => setProdCat(e.target.value)} placeholder="Category" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <datalist id="store-categories-list">
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.name} />
                    ))}
                  </datalist>
                  <input required type="number" value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} placeholder="Price (₹)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  <input type="number" value={prodCompare} onChange={(e) => setProdCompare(e.target.value)} placeholder="MRP (₹)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  <input type="number" value={prodStock} onChange={(e) => setProdStock(e.target.value)} placeholder="Stock" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  <input value={prodDesc} onChange={(e) => setProdDesc(e.target.value)} placeholder="Short product description" className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <input type="url" value={prodImgUrl} onChange={(e) => setProdImgUrl(e.target.value)} placeholder="Image URL (https://...)" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <label className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-center text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                    {prodImgData ? 'Photo Ready' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') setProdImgData(reader.result);
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  <button type="submit" className="sm:col-span-6 rounded-lg bg-blue-700 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer">
                    Add Product to Storefront
                  </button>
                </form>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Product</th>
                        <th className="py-2 pr-4 font-medium">Category</th>
                        <th className="py-2 pr-4 text-right font-medium">Price / MRP</th>
                        <th className="py-2 pr-4 text-right font-medium">Stock</th>
                        <th className="py-2 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {products.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-4 font-semibold text-slate-900">
                            <div className="flex items-center gap-2.5">
                              {p.imageUrl && (
                                <img src={p.imageUrl} alt={p.name} referrerPolicy="no-referrer" className="h-9 w-9 rounded object-cover border border-slate-200 shrink-0" />
                              )}
                              <span>{p.name}</span>
                            </div>
                          </td>
                          <td className="py-2.5 pr-4 text-slate-600">{p.category}</td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                            {formatInr(p.price)}
                            {p.compareAtPrice > p.price ? <span className="ml-1 text-slate-400 line-through">{formatInr(p.compareAtPrice)}</span> : null}
                          </td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{p.stock}</td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => act(() => apiFetch(`/api/clients/${clientId}/products/${p.id}`, { method: 'DELETE' }, token).then(() => undefined), 'Product removed.')}
                              className="text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">7-Type Homepage Builder</h2>
                  <button type="button" onClick={() => onOpenStorefront(client.subdomain)} className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer">
                    Preview Storefront →
                  </button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const config: Record<string, unknown> = {};
                    if (secType === 'banner') {
                      if (secBadge.trim()) config.badge = secBadge.trim();
                      if (secImageUrl.trim()) config.imageUrl = secImageUrl.trim();
                    }
                    if (secType === 'productCarousel') config.limit = Number(secLimit || 8);
                    if (secType === 'reviewCarousel') config.limit = Number(secLimit || 6);
                    if (secType === 'spacer') config.height = Number(secHeight || 48);
                    if (secType === 'imageCarousel') {
                      config.autoPlay = true;
                      config.slides = secMultiUrls
                        .split('\n')
                        .map((line) => line.trim())
                        .filter(Boolean)
                        .map((imageUrl) => ({ imageUrl, title: secTitle, subtitle: secSubtitle }));
                    }
                    if (secType === 'youtubeCarousel') {
                      config.youtubeUrls = secMultiUrls
                        .split('\n')
                        .map((line) => line.trim())
                        .filter(Boolean);
                    }
                    if (secType === 'heading') config.align = 'center';

                    act(
                      () =>
                        apiFetch(
                          `/api/clients/${clientId}/sections`,
                          {
                            method: 'POST',
                            body: JSON.stringify({
                              sectionType: secType,
                              title: secTitle || (secType === 'spacer' ? 'Spacer' : 'New Section'),
                              subtitle: secSubtitle,
                              ctaLabel: secCta,
                              config,
                            }),
                          },
                          token
                        ).then(() => {
                          setSecTitle('');
                          setSecSubtitle('');
                          setSecBadge('');
                          setSecImageUrl('');
                          setSecMultiUrls('');
                        }),
                      'Homepage section added.'
                    );
                  }}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-4"
                >
                  <select value={secType} onChange={(e) => setSecType(e.target.value as HomepageSectionType)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium">
                    <option value="banner">Banner Hero</option>
                    <option value="heading">Heading Block</option>
                    <option value="productCarousel">Product Carousel</option>
                    <option value="imageCarousel">Image Slide Carousel</option>
                    <option value="youtubeCarousel">YouTube Video Carousel</option>
                    <option value="reviewCarousel">Customer Reviews Carousel</option>
                    <option value="spacer">Vertical Spacer</option>
                  </select>
                  <input required={secType !== 'spacer'} value={secTitle} onChange={(e) => setSecTitle(e.target.value)} placeholder="Section Title" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <input value={secSubtitle} onChange={(e) => setSecSubtitle(e.target.value)} placeholder="Subtitle" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <input value={secCta} onChange={(e) => setSecCta(e.target.value)} placeholder="Button Label" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />

                  {secType === 'banner' && (
                    <>
                      <input value={secBadge} onChange={(e) => setSecBadge(e.target.value)} placeholder="Badge (e.g. New Launch)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                      <input type="url" value={secImageUrl} onChange={(e) => setSecImageUrl(e.target.value)} placeholder="Banner Image URL (https://...)" className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                    </>
                  )}
                  {(secType === 'imageCarousel' || secType === 'youtubeCarousel') && (
                    <textarea
                      rows={3}
                      value={secMultiUrls}
                      onChange={(e) => setSecMultiUrls(e.target.value)}
                      placeholder={secType === 'youtubeCarousel' ? 'Paste YouTube URLs / Shorts (one per line)' : 'Paste image URLs (one per line)'}
                      className="sm:col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                    />
                  )}
                  {(secType === 'productCarousel' || secType === 'reviewCarousel') && (
                    <input type="number" value={secLimit} onChange={(e) => setSecLimit(e.target.value)} placeholder="Max items (e.g. 8)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono" />
                  )}
                  {secType === 'spacer' && (
                    <input type="number" value={secHeight} onChange={(e) => setSecHeight(e.target.value)} placeholder="Height px (e.g. 48)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono" />
                  )}
                  <button type="submit" className="sm:col-span-4 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer">
                    Add Section to Storefront Homepage
                  </button>
                </form>
                <div className="divide-y divide-slate-100 text-xs">
                  {sections.map((s) => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-slate-900">
                          <span className="mr-2 font-mono text-[10px] uppercase text-blue-700">{s.sectionType}</span>
                          {s.title}
                        </p>
                        <p className="text-slate-500">{s.subtitle}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            act(
                              () => apiFetch(`/api/clients/${clientId}/sections/${s.id}`, { method: 'PATCH', body: JSON.stringify({ isVisible: !s.isVisible }) }, token).then(() => undefined),
                              s.isVisible ? 'Section hidden.' : 'Section shown.'
                            )
                          }
                          className="text-slate-600 hover:underline cursor-pointer"
                        >
                          {s.isVisible ? 'Hide' : 'Show'}
                        </button>
                        <button
                          type="button"
                          onClick={() => act(() => apiFetch(`/api/clients/${clientId}/sections/${s.id}`, { method: 'DELETE' }, token).then(() => undefined), 'Section removed.')}
                          className="text-red-600 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* COUPONS & REVIEWS */}
          {tab === 'marketing' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900">Checkout Coupons ({coupons.length})</h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(
                      () =>
                        apiFetch(
                          `/api/clients/${clientId}/coupons`,
                          {
                            method: 'POST',
                            body: JSON.stringify({ code: cpnCode, title: cpnTitle || cpnCode, discountType: cpnType, discountValue: Number(cpnValue), minOrderAmount: Number(cpnMin || 0) }),
                          },
                          token
                        ).then(() => {
                          setCpnCode('');
                          setCpnTitle('');
                        }),
                      'Coupon created for checkout.'
                    );
                  }}
                  className="grid grid-cols-1 gap-3 sm:grid-cols-6"
                >
                  <input required value={cpnCode} onChange={(e) => setCpnCode(e.target.value.toUpperCase())} placeholder="SAVE10" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono uppercase" />
                  <input value={cpnTitle} onChange={(e) => setCpnTitle(e.target.value)} placeholder="Description" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <select value={cpnType} onChange={(e) => setCpnType(e.target.value as 'percent' | 'flat')} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                    <option value="percent">% Off</option>
                    <option value="flat">Flat ₹ Off</option>
                  </select>
                  <input required type="number" value={cpnValue} onChange={(e) => setCpnValue(e.target.value)} placeholder="Value" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono" />
                  <input type="number" value={cpnMin} onChange={(e) => setCpnMin(e.target.value)} placeholder="Min Order ₹" className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono" />
                  <button type="submit" className="sm:col-span-6 rounded-lg bg-blue-700 py-2 text-xs font-semibold text-white cursor-pointer">
                    Create Coupon
                  </button>
                </form>
                <div className="divide-y divide-slate-100 text-xs">
                  {coupons.map((c) => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between">
                      <span>
                        <span className="font-mono font-bold text-blue-700">{c.code}</span> · {c.title} (
                        {c.discountType === 'flat' ? formatInr(c.discountValue) : `${c.discountValue}%`} off, min {formatInr(c.minOrderAmount)})
                      </span>
                      <button type="button" onClick={() => act(() => apiFetch(`/api/clients/${clientId}/coupons/${c.id}`, { method: 'DELETE' }, token).then(() => undefined), 'Coupon deleted.')} className="text-red-600 cursor-pointer">
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900">Customer Reviews ({reviews.length})</h2>
                <div className="divide-y divide-slate-100 text-xs">
                  {reviews.map((r) => (
                    <div key={r.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{r.customerName} · {r.rating}/5 ★</p>
                        <p className="text-slate-600">{r.comment}</p>
                      </div>
                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => act(() => apiFetch(`/api/clients/${clientId}/reviews/${r.id}`, { method: 'PATCH', body: JSON.stringify({ isApproved: !r.isApproved }) }, token).then(() => undefined), r.isApproved ? 'Review hidden.' : 'Review published.')}
                          className="text-blue-700 hover:underline cursor-pointer"
                        >
                          {r.isApproved ? 'Hide' : 'Publish'}
                        </button>
                        <button type="button" onClick={() => act(() => apiFetch(`/api/clients/${clientId}/reviews/${r.id}`, { method: 'DELETE' }, token).then(() => undefined), 'Review deleted.')} className="text-red-600 cursor-pointer">
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ORDERS */}
          {tab === 'orders' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <h2 className="font-display text-base font-bold text-slate-900">Orders &amp; Dispatch ({orders.length})</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    () =>
                      apiFetch(
                        `/api/clients/${clientId}/orders`,
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            customerName: ordCust,
                            customerPhone: ordPhone,
                            itemsSummary: ordItems || 'Store Order',
                            totalAmount: Number(ordTotal),
                            dispatchNow: ordDispatch,
                          }),
                        },
                        token
                      ).then(() => {
                        setOrdCust('');
                        setOrdPhone('');
                        setOrdItems('');
                        setOrdTotal('');
                      }),
                    'Order created.'
                  );
                }}
                className="grid grid-cols-1 gap-3 border-b border-slate-200 pb-5 sm:grid-cols-5"
              >
                <input required value={ordCust} onChange={(e) => setOrdCust(e.target.value)} placeholder="Customer Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input required value={ordPhone} onChange={(e) => setOrdPhone(e.target.value)} placeholder="Phone" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                <input value={ordItems} onChange={(e) => setOrdItems(e.target.value)} placeholder="Items" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input required type="number" value={ordTotal} onChange={(e) => setOrdTotal(e.target.value)} placeholder="Total (₹)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                <button type="submit" disabled={isTrial} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer">
                  {isTrial ? 'Locked on Trial' : 'Place Order'}
                </button>
                <label className="sm:col-span-5 flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={ordDispatch} onChange={(e) => setOrdDispatch(e.target.checked)} />
                  Dispatch immediately with Shiprocket (when enabled)
                </label>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Order</th>
                      <th className="py-2 pr-4 font-medium">Customer</th>
                      <th className="py-2 pr-4 text-right font-medium">Total</th>
                      <th className="py-2 pr-4 font-medium">Payment</th>
                      <th className="py-2 font-medium">Shipping / AWB</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2.5 pr-4 font-mono font-semibold text-slate-900">{o.orderNumber}</td>
                        <td className="py-2.5 pr-4">{o.customerName} · <span className="font-mono text-slate-500">{o.customerPhone}</span></td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{formatInr(o.totalAmount)}</td>
                        <td className="py-2.5 pr-4 font-mono text-slate-600">{o.paymentMethod} ({o.paymentStatus})</td>
                        <td className="py-2.5 font-mono text-slate-600">{o.shippingStatus} {o.awbNumber ? `· ${o.awbNumber}` : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ACCOUNTING */}
          {tab === 'accounting' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <h2 className="font-display text-base font-bold text-slate-900">Billing &amp; Accounting (Debtors &amp; Creditors)</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    () =>
                      apiFetch(
                        `/api/clients/${clientId}/accounting`,
                        {
                          method: 'POST',
                          body: JSON.stringify({ entryType: accType, partyName: accParty, amount: Number(accAmount), taxAmount: Number(accTax), referenceNo: accRef }),
                        },
                        token
                      ).then(() => {
                        setAccParty('');
                        setAccAmount('');
                        setAccTax('0');
                        setAccRef('');
                      }),
                    'Ledger entry recorded.'
                  );
                }}
                className="grid grid-cols-1 gap-3 border-b border-slate-200 pb-5 sm:grid-cols-6"
              >
                <select value={accType} onChange={(e) => setAccType(e.target.value as 'invoice_debtor' | 'bill_creditor')} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                  <option value="invoice_debtor">Debtor (Receivable)</option>
                  <option value="bill_creditor">Creditor (Payable)</option>
                </select>
                <input required value={accParty} onChange={(e) => setAccParty(e.target.value)} placeholder="Party / Customer" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                <input value={accRef} onChange={(e) => setAccRef(e.target.value)} placeholder="Invoice / Bill #" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                <input required type="number" value={accAmount} onChange={(e) => setAccAmount(e.target.value)} placeholder="Amount (₹)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                <input type="number" value={accTax} onChange={(e) => setAccTax(e.target.value)} placeholder="GST (₹)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                <button type="submit" className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer">
                  Save Entry
                </button>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Type</th>
                      <th className="py-2 pr-4 font-medium">Party</th>
                      <th className="py-2 pr-4 font-medium">Ref</th>
                      <th className="py-2 pr-4 text-right font-medium">Amount</th>
                      <th className="py-2 pr-4 text-right font-medium">GST</th>
                      <th className="py-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {accounting.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2.5 pr-4 font-medium">{a.entryType === 'invoice_debtor' ? 'Debtor' : 'Creditor'}</td>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900">{a.partyName}</td>
                        <td className="py-2.5 pr-4 font-mono text-slate-600">{a.referenceNo}</td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{formatInr(a.amount)}</td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{formatInr(a.taxAmount)}</td>
                        <td className="py-2.5 text-right">
                          {a.status === 'paid' ? (
                            <span className="font-mono text-emerald-700">paid</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => act(() => apiFetch(`/api/clients/${clientId}/accounting/${a.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'paid' }) }, token).then(() => undefined), 'Marked as paid.')}
                              className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
                            >
                              Mark Paid
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* WALLET */}
          {tab === 'wallet' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(() => apiFetch(`/api/clients/${clientId}/wallet/recharge`, { method: 'POST', body: JSON.stringify({ amount: Number(rechargeAmt) }) }, token).then(() => undefined), 'Wallet recharged successfully.');
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-6 space-y-3"
                >
                  <h3 className="font-display text-base font-bold text-slate-900">Recharge Wallet</h3>
                  <p className="text-xs text-slate-500">Current Balance: <span className="font-mono font-bold text-slate-900">{formatInr(client.walletBalance)}</span></p>
                  <div className="flex gap-2">
                    <input type="number" min={100} value={rechargeAmt} onChange={(e) => setRechargeAmt(e.target.value)} className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                    <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer">
                      Add Funds
                    </button>
                  </div>
                </form>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(
                      () => apiFetch(`/api/clients/${clientId}/wallet/withdraw`, { method: 'POST', body: JSON.stringify({ amount: Number(withdrawAmt) }) }, token).then(() => setWithdrawAmt('')),
                      'Withdrawal request sent to ShopCom Admin.'
                    );
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-6 space-y-3"
                >
                  <h3 className="font-display text-base font-bold text-slate-900">Withdraw to Bank</h3>
                  <p className="text-xs text-slate-500">
                    Destination: <span className="font-mono">{client.bankAccountNumberMasked || client.upiId || 'Set bank details in Store & Bank'}</span>
                  </p>
                  <div className="flex gap-2">
                    <input type="number" min={100} value={withdrawAmt} onChange={(e) => setWithdrawAmt(e.target.value)} placeholder="Amount (₹)" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                    <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer">
                      Request Payout
                    </button>
                  </div>
                </form>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 overflow-x-auto">
                <h3 className="font-display text-base font-bold text-slate-900 mb-3">Wallet Ledger</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Description</th>
                      <th className="py-2 pr-4 font-medium">Ref</th>
                      <th className="py-2 pr-4 text-right font-medium">Amount</th>
                      <th className="py-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 pr-4 text-slate-800">{t.description}</td>
                        <td className="py-2.5 pr-4 font-mono text-slate-500">{t.referenceId}</td>
                        <td className={`py-2.5 pr-4 text-right font-mono font-semibold tabular-nums ${t.direction === 'credit' ? 'text-emerald-700' : 'text-slate-900'}`}>
                          {t.direction === 'credit' ? '+' : '-'}{formatInr(t.amount)}
                        </td>
                        <td className="py-2.5 text-right font-mono text-slate-600">{t.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* API INTEGRATIONS */}
          {tab === 'apis' && (
            <div className="space-y-4">
              {[
                {
                  label: 'Razorpay Payments',
                  field: 'razorpayMode',
                  current: client.razorpayMode,
                  allowed: client.allowShopcomRazorpay,
                  rate: `${platformSettings.razorpayPlatformFeePercent}% platform fee`,
                  hasOwn: client.hasOwnRazorpay,
                  ownInputs: (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input value={rzpKeyId} onChange={(e) => setRzpKeyId(e.target.value)} placeholder="Own Razorpay Key ID" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
                      <input type="password" value={rzpKeySecret} onChange={(e) => setRzpKeySecret(e.target.value)} placeholder="Own Razorpay Key Secret" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
                    </div>
                  ),
                  extraPayload: { ownRazorpayKeyId: rzpKeyId, ownRazorpayKeySecret: rzpKeySecret },
                },
                {
                  label: 'Shiprocket Shipping',
                  field: 'shiprocketMode',
                  current: client.shiprocketMode,
                  allowed: client.allowShopcomShiprocket,
                  rate: `+${platformSettings.shiprocketMarkupPercent}% handling markup from Wallet`,
                  hasOwn: client.hasOwnShiprocket,
                  ownInputs: (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input value={srEmail} onChange={(e) => setSrEmail(e.target.value)} placeholder="Own Shiprocket Email" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
                      <input type="password" value={srPass} onChange={(e) => setSrPass(e.target.value)} placeholder="Own Shiprocket Password" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
                    </div>
                  ),
                  extraPayload: { ownShiprocketEmail: srEmail, ownShiprocketPassword: srPass },
                },
                {
                  label: 'WhatsApp Cloud API',
                  field: 'whatsappMode',
                  current: client.whatsappMode,
                  allowed: client.allowShopcomWhatsapp,
                  rate: `₹${platformSettings.whatsappMessageRateInr.toFixed(2)} per message from Wallet`,
                  hasOwn: client.hasOwnWhatsapp,
                  ownInputs: (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input value={waPhoneId} onChange={(e) => setWaPhoneId(e.target.value)} placeholder="Own Phone Number ID" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
                      <input type="password" value={waToken} onChange={(e) => setWaToken(e.target.value)} placeholder="Own Access Token" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
                    </div>
                  ),
                  extraPayload: { ownWhatsappPhoneId: waPhoneId, ownWhatsappToken: waToken },
                },
              ].map((api) => (
                <div key={api.field} className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">{api.label}</h3>
                      <p className="text-xs text-slate-500">
                        ShopCom Managed Rate: {api.rate} · Admin Permission: <span className={api.allowed ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>{api.allowed ? 'Approved' : 'Locked by Admin'}</span>
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700">Active Mode: {api.current}</span>
                  </div>
                  {api.ownInputs}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isTrial}
                      onClick={() => act(() => apiFetch(`/api/clients/${clientId}/integrations`, { method: 'PATCH', body: JSON.stringify({ [api.field]: 'disabled' }) }, token).then(() => undefined), `${api.label} disabled.`)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      Disable
                    </button>
                    <button
                      type="button"
                      disabled={isTrial || !api.allowed}
                      onClick={() => act(() => apiFetch(`/api/clients/${clientId}/integrations`, { method: 'PATCH', body: JSON.stringify({ [api.field]: 'shopcom' }) }, token).then(() => undefined), `${api.label} switched to ShopCom Managed.`)}
                      className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer"
                    >
                      Use ShopCom API
                    </button>
                    <button
                      type="button"
                      disabled={isTrial}
                      onClick={() => act(() => apiFetch(`/api/clients/${clientId}/integrations`, { method: 'PATCH', body: JSON.stringify({ [api.field]: 'own', ...api.extraPayload }) }, token).then(() => undefined), `${api.label} switched to your own credentials.`)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                    >
                      Save &amp; Use Own API {api.hasOwn ? '(Saved)' : ''}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* SETTINGS */}
          {tab === 'settings' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  () =>
                    apiFetch(
                      `/api/clients/${clientId}/store-settings`,
                      {
                        method: 'PATCH',
                        body: JSON.stringify({
                          businessName,
                          email: businessEmail,
                          logoUrl,
                          logoDataUrl: logoDataUrl || undefined,
                          newPassword: newPassword || undefined,
                          frontendTheme,
                          announcementText,
                          aboutUs,
                          shippingPolicy,
                          refundPolicy,
                          privacyPolicy,
                          termsPolicy,
                          instagramUrl,
                          youtubeUrl,
                          facebookUrl,
                          codEnabled,
                          advancePaymentEnabled: advanceEnabled,
                          shippingFlatFee: Number(shippingFee || 0),
                          freeShippingAbove: Number(freeShipAbove || 0),
                          customDomain,
                          pickupAddress,
                          gstin,
                          bankAccountName: bankName,
                          bankAccountNumber: bankAcct,
                          bankIfsc: bankIfsc,
                          upiId,
                        }),
                      },
                      token
                    ).then(() => {
                      setBankAcct('');
                      setNewPassword('');
                      setLogoDataUrl('');
                    }),
                  'Store, branding, login & bank settings saved.'
                );
              }}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
            >
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">Store, Branding, Login &amp; Bank Settings</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Dedicated Admin Login URL: <span className="font-mono text-blue-700">/site/{client.subdomain}/admin/login</span>
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                {logoDataUrl || logoUrl ? (
                  <img
                    src={logoDataUrl || logoUrl}
                    alt="Brand logo"
                    referrerPolicy="no-referrer"
                    className="h-14 w-14 rounded-lg border border-slate-200 bg-white object-contain p-1 shrink-0"
                  />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-[10px] text-slate-400 shrink-0">
                    No Logo
                  </div>
                )}
                <div className="flex-1 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer">
                      Upload New Logo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') setLogoDataUrl(reader.result);
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                    {(logoDataUrl || logoUrl) && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoDataUrl('');
                          setLogoUrl('');
                        }}
                        className="text-red-600 hover:underline cursor-pointer"
                      >
                        Remove Logo
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    value={logoUrl}
                    onChange={(e) => {
                      setLogoUrl(e.target.value);
                      if (e.target.value) setLogoDataUrl('');
                    }}
                    placeholder="Or paste brand logo URL (https://...)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
                <div>
                  <label className="font-medium text-slate-700">Business Name</label>
                  <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Business Email</label>
                  <input type="email" value={businessEmail} onChange={(e) => setBusinessEmail(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">New Admin Secured Key / Password (optional)</label>
                  <input type="password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Leave blank to keep current" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Custom Domain (optional)</label>
                  <input value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder="mybrand.in" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">GSTIN</label>
                  <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="29ABCDE1234F1Z5" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>

                {/* GitHub-Style Custom Domain DNS Setup */}
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900">Custom Domain DNS Settings (GitHub Pages style)</h3>
                      <p className="text-[11px] text-slate-600">
                        Your live subdomain <span className="font-mono font-semibold text-blue-700">{client.subdomain}.shopcom.in</span> works immediately. To connect your own domain, save it above, add either DNS record at your registrar, then click Verify DNS.
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-mono text-[10px] font-bold uppercase ${
                        client.domainStatus === 'verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : client.domainStatus === 'pending_dns'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {client.domainStatus === 'verified' && <CheckCircle2 className="h-3 w-3" />}
                      {client.domainStatus || 'subdomain_only'}
                    </span>
                  </div>

                  {client.customDomain ? (
                    <>
                      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="w-full text-left text-[11px]">
                          <thead className="border-b border-slate-200 bg-slate-100 text-slate-600">
                            <tr>
                              <th className="px-3 py-2 font-semibold">Type</th>
                              <th className="px-3 py-2 font-semibold">Host / Name</th>
                              <th className="px-3 py-2 font-semibold">Target / Value</th>
                              <th className="px-3 py-2 text-right font-semibold">Copy</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono">
                            <tr>
                              <td className="px-3 py-2 font-bold text-blue-700">CNAME</td>
                              <td className="px-3 py-2 text-slate-800">{client.customDomain}</td>
                              <td className="px-3 py-2 text-slate-900">shopcom.in</td>
                              <td className="px-3 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => copyDnsValue('cname', 'shopcom.in')}
                                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 font-sans text-[10px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                >
                                  <Copy className="h-3 w-3" />
                                  {copiedKey === 'cname' ? 'Copied' : 'Copy'}
                                </button>
                              </td>
                            </tr>
                            <tr>
                              <td className="px-3 py-2 font-bold text-violet-700">TXT</td>
                              <td className="px-3 py-2 text-slate-800">_shopcom.{client.customDomain}</td>
                              <td className="px-3 py-2 text-slate-900 break-all">{client.dnsVerifyToken || 'Save settings to generate token'}</td>
                              <td className="px-3 py-2 text-right">
                                {client.dnsVerifyToken && (
                                  <button
                                    type="button"
                                    onClick={() => copyDnsValue('txt', client.dnsVerifyToken || '')}
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 font-sans text-[10px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Copy className="h-3 w-3" />
                                    {copiedKey === 'txt' ? 'Copied' : 'Copy'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={dnsBusy}
                          onClick={handleVerifyDns}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${dnsBusy ? 'animate-spin' : ''}`} />
                          {dnsBusy ? 'Checking DNS...' : 'Verify DNS Now'}
                        </button>
                        {dnsMessage && (
                          <span className={`text-xs font-medium ${dnsMessage.ok ? 'text-emerald-700' : 'text-amber-800'}`}>
                            {dnsMessage.text}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Enter your domain above (for example <span className="font-mono">mybrand.in</span>) and click <span className="font-semibold">Save Settings</span> to generate your CNAME &amp; TXT DNS records.
                    </p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className="font-medium text-slate-700">Shiprocket Pickup Address</label>
                  <input value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} placeholder="Full warehouse / shop address with PIN" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Bank Account Holder Name</label>
                  <input value={bankName} onChange={(e) => setBankName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Bank Account Number {client.bankAccountNumberMasked ? `(Saved: ${client.bankAccountNumberMasked})` : ''}</label>
                  <input value={bankAcct} onChange={(e) => setBankAcct(e.target.value)} placeholder="Enter to update" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">IFSC Code</label>
                  <input value={bankIfsc} onChange={(e) => setBankIfsc(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">UPI ID</label>
                  <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="store@upi" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>

                {/* Storefront Theme, Running Note, Shipping & Policies */}
                <div className="sm:col-span-2 border-t border-slate-200 pt-4">
                  <h3 className="font-display text-sm font-bold text-slate-900 mb-3">Storefront Design, Shipping &amp; Policies</h3>
                </div>
                <div>
                  <label className="font-medium text-slate-700">Storefront Theme</label>
                  <select value={frontendTheme} onChange={(e) => setFrontendTheme(e.target.value as FrontendTheme)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="light">Warm Boutique Luxury (Light)</option>
                    <option value="dark">Dark Premium (Onyx)</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-700">Running Announcement Bar</label>
                  <input value={announcementText} onChange={(e) => setAnnouncementText(e.target.value)} placeholder="Free shipping above ₹999 · Use WELCOME10" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Flat Shipping Fee (₹)</label>
                  <input type="number" value={shippingFee} onChange={(e) => setShippingFee(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Free Shipping Above (₹)</label>
                  <input type="number" value={freeShipAbove} onChange={(e) => setFreeShipAbove(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                </div>
                <label className="flex items-center gap-2 text-slate-700">
                  <input type="checkbox" checked={codEnabled} onChange={(e) => setCodEnabled(e.target.checked)} />
                  Enable Cash on Delivery (COD)
                </label>
                <label className="flex items-center gap-2 text-slate-700">
                  <input type="checkbox" checked={advanceEnabled} onChange={(e) => setAdvanceEnabled(e.target.checked)} />
                  Enable Partial Advance Payment
                </label>
                <input type="url" value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="Instagram URL" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <input type="url" value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)} placeholder="YouTube URL" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <input type="url" value={facebookUrl} onChange={(e) => setFacebookUrl(e.target.value)} placeholder="Facebook URL" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <textarea rows={2} value={aboutUs} onChange={(e) => setAboutUs(e.target.value)} placeholder="About Us text" className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <textarea rows={2} value={shippingPolicy} onChange={(e) => setShippingPolicy(e.target.value)} placeholder="Shipping Policy" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <textarea rows={2} value={refundPolicy} onChange={(e) => setRefundPolicy(e.target.value)} placeholder="Refund Policy" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <textarea rows={2} value={privacyPolicy} onChange={(e) => setPrivacyPolicy(e.target.value)} placeholder="Privacy Policy" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <textarea rows={2} value={termsPolicy} onChange={(e) => setTermsPolicy(e.target.value)} placeholder="Terms & Conditions" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <button type="submit" className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer">
                Save Settings
              </button>
              <p className="text-xs text-slate-500">Available plans: {plans.map((p) => p.name).join(' · ')}</p>
            </form>
          )}
        </main>
      </div>
    </div>
  );
};
