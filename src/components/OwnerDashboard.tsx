import React, { useCallback, useEffect, useState } from 'react';
import {
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  Settings,
  ShoppingCart,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ClientAccount,
  ClientOrder,
  Enquiry,
  Offer,
  Plan,
  PlatformSettings,
  ProductType,
  WalletTransaction,
} from '../types';
import { apiFetch, formatInr } from '../lib/api';

type AdminTab = 'overview' | 'clients' | 'plans' | 'wallet' | 'orders' | 'enquiries' | 'settings';

interface OverviewResponse {
  clients: ClientAccount[];
  plans: Plan[];
  offers: Offer[];
  transactions: WalletTransaction[];
  orders: ClientOrder[];
  enquiries: Enquiry[];
  runtime: string;
  mediaMode: string;
  settings: PlatformSettings;
}

interface OwnerDashboardProps {
  token: string;
  onBackToWebsite: () => void;
  onSignOut: () => void;
}

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({ token, onBackToWebsite, onSignOut }) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileMenu, setMobileMenu] = useState(false);
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Create client
  const [cBiz, setCBiz] = useState('');
  const [cOwner, setCOwner] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cPass, setCPass] = useState('');
  const [cSub, setCSub] = useState('');
  const [cPlan, setCPlan] = useState('plan_cat_basic');
  const [cStatus, setCStatus] = useState<'trial' | 'active'>('active');

  // Plan & Offer
  const [pName, setPName] = useState('');
  const [pType, setPType] = useState<ProductType>('simple_catalogue');
  const [pYr1, setPYr1] = useState('5000');
  const [pRenew, setPRenew] = useState('500');
  const [pStorage, setPStorage] = useState('1024');
  const [pTraffic, setPTraffic] = useState('25');

  const [oCode, setOCode] = useState('');
  const [oTitle, setOTitle] = useState('');
  const [oValue, setOValue] = useState('10');

  // Fees & Security
  const [feeRzp, setFeeRzp] = useState('2.5');
  const [feeSr, setFeeSr] = useState('5');
  const [feeWa, setFeeWa] = useState('0.85');
  const [newPass, setNewPass] = useState('');

  // Reset password inline
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPw, setResetPw] = useState('');

  const [adjClient, setAdjClient] = useState('');
  const [adjAmt, setAdjAmt] = useState('');
  const [adjDir, setAdjDir] = useState<'credit' | 'debit'>('credit');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<OverviewResponse>('/api/owner/overview', {}, token);
      setData(res);
      setFeeRzp(String(res.settings.razorpayPlatformFeePercent));
      setFeeSr(String(res.settings.shiprocketMarkupPercent));
      setFeeWa(String(res.settings.whatsappMessageRateInr));
      if (!adjClient && res.clients[0]) setAdjClient(res.clients[0].id);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load admin console.' });
    } finally {
      setLoading(false);
    }
  }, [token, adjClient]);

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
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
        Loading ShopCom Admin Console...
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-sm text-red-700">
        <p>{notice?.text || 'Admin overview unavailable.'}</p>
        <button type="button" onClick={onBackToWebsite} className="rounded-lg bg-slate-900 px-4 py-2 text-xs text-white cursor-pointer">
          Website Home
        </button>
      </div>
    );
  }

  const { clients, plans, offers, transactions, orders, enquiries, settings, runtime, mediaMode } = data;
  const pendingWithdrawals = transactions.filter((t) => t.txType === 'withdrawal_request' && t.status === 'pending');
  const totalFeesEarned = transactions.filter((t) => t.txType === 'razorpay_collection').reduce((s, t) => s + t.feeAmount, 0);

  const navItems: Array<{ key: AdminTab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: 'clients', label: 'Clients & APIs', icon: <Users className="h-4 w-4" /> },
    { key: 'plans', label: 'Plans & Offers', icon: <Package className="h-4 w-4" /> },
    { key: 'wallet', label: 'Wallet & Payouts', icon: <Wallet className="h-4 w-4" /> },
    { key: 'orders', label: 'All Orders', icon: <ShoppingCart className="h-4 w-4" /> },
    { key: 'enquiries', label: 'Enquiries', icon: <MessageSquare className="h-4 w-4" /> },
    { key: 'settings', label: 'Settings & Cloudflare', icon: <Settings className="h-4 w-4" /> },
  ];

  const renderSidebar = () => (
    <div className="flex h-full flex-col justify-between p-4 text-slate-100">
      <div>
        <div className="px-2 pb-4 border-b border-slate-800">
          <p className="font-display text-base font-bold text-white">ShopCom Admin</p>
          <p className="mt-0.5 text-xs text-slate-400">Owner Console · shopcom.in</p>
        </div>

        <button
          type="button"
          onClick={onBackToWebsite}
          className="mt-3 flex w-full items-center gap-2.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
        >
          <Globe className="h-4 w-4 text-blue-400" />
          Website Frontend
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
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                tab === item.key ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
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
        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-red-400 hover:bg-slate-800 cursor-pointer"
      >
        <LogOut className="h-4 w-4" />
        Sign Out
      </button>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside className="hidden lg:block w-60 shrink-0 bg-slate-950 sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {mobileMenu && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileMenu(false)} />
          <div className="relative z-10 w-64 bg-slate-950">
            <button type="button" onClick={() => setMobileMenu(false)} className="absolute right-3 top-3 p-1 text-slate-400 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
            {renderSidebar()}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setMobileMenu(true)} className="rounded-lg border border-slate-200 p-2 lg:hidden cursor-pointer">
              <Menu className="h-4 w-4" />
            </button>
            <p className="text-sm font-semibold text-slate-900 capitalize">Admin / {tab}</p>
          </div>
          <p className="font-mono text-xs text-slate-500">
            Runtime: {runtime} · Media: {mediaMode}
          </p>
        </header>

        <main className="mx-auto max-w-6xl p-4 sm:p-6 space-y-6">
          {notice && (
            <div
              className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
                notice.type === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {notice.text}
            </div>
          )}

          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Total Customers</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">{clients.length}</p>
                  <p className="mt-1 text-xs text-slate-500">{clients.filter((c) => c.billingStatus === 'trial').length} on 10-day trial</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Pending Payouts</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">{pendingWithdrawals.length}</p>
                  <p className="mt-1 text-xs text-slate-500">Awaiting approval</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Razorpay Fees Earned</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">{formatInr(totalFeesEarned)}</p>
                  <p className="mt-1 text-xs text-slate-500">Managed gateway revenue</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Open Enquiries</p>
                  <p className="mt-1 font-mono text-2xl font-bold text-blue-700 tabular-nums">{enquiries.filter((e) => e.status === 'new').length}</p>
                  <p className="mt-1 text-xs text-slate-500">Total {enquiries.length} leads</p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="font-display text-base font-bold text-slate-900">Quick Actions</h2>
                <div className="mt-4 flex flex-wrap gap-3">
                  <button type="button" onClick={() => setTab('clients')} className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                    Manage Clients &amp; API Access
                  </button>
                  <button type="button" onClick={() => setTab('plans')} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    Manage 2 Products &amp; Pricing
                  </button>
                  <button type="button" onClick={() => setTab('wallet')} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    Approve Withdrawals ({pendingWithdrawals.length})
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* CLIENTS & API PERMISSION GATES */}
          {tab === 'clients' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    () =>
                      apiFetch(
                        '/api/owner/clients',
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            businessName: cBiz, ownerName: cOwner, email: cEmail, phone: cPhone,
                            password: cPass, subdomain: cSub, planId: cPlan, billingStatus: cStatus,
                          }),
                        },
                        token
                      ).then(() => {
                        setCBiz(''); setCOwner(''); setCEmail(''); setCPhone(''); setCPass(''); setCSub('');
                      }),
                    'Client account created.'
                  );
                }}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <h2 className="font-display text-base font-bold text-slate-900">Create Customer Manually</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <input required value={cBiz} onChange={(e) => setCBiz(e.target.value)} placeholder="Business Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <input required value={cOwner} onChange={(e) => setCOwner(e.target.value)} placeholder="Owner Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <input required type="email" value={cEmail} onChange={(e) => setCEmail(e.target.value)} placeholder="Email" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <input required value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="10-digit WhatsApp" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  <input required value={cSub} onChange={(e) => setCSub(e.target.value)} placeholder="Subdomain" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  <input required type="password" minLength={6} value={cPass} onChange={(e) => setCPass(e.target.value)} placeholder="Password (6+)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <select value={cPlan} onChange={(e) => setCPlan(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
                    {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <div className="flex gap-2">
                    <select value={cStatus} onChange={(e) => setCStatus(e.target.value as 'trial' | 'active')} className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs">
                      <option value="active">Active</option>
                      <option value="trial">Trial</option>
                    </select>
                    <button type="submit" className="flex-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white cursor-pointer">
                      Create
                    </button>
                  </div>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 bg-white p-6 overflow-x-auto">
                <h2 className="font-display text-base font-bold text-slate-900 mb-3">Clients &amp; Master API Permission Gates</h2>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Business / Subdomain</th>
                      <th className="py-2 pr-4 font-medium">Plan &amp; Status</th>
                      <th className="py-2 pr-4 font-medium">ShopCom API Gates (Revoking auto-disables client)</th>
                      <th className="py-2 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {clients.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-slate-900">{c.businessName}</p>
                          <p className="font-mono text-blue-700">{c.subdomain}.shopcom.in</p>
                          <p className="font-mono text-slate-500">+91 {c.phone}</p>
                        </td>
                        <td className="py-3 pr-4">
                          <p className="text-slate-800">{c.planName}</p>
                          <select
                            value={c.billingStatus}
                            onChange={(e) => act(() => apiFetch(`/api/owner/clients/${c.id}`, { method: 'PATCH', body: JSON.stringify({ billingStatus: e.target.value }) }, token).then(() => undefined), 'Client status updated.')}
                            className="mt-1 rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="trial">trial</option>
                            <option value="active">active</option>
                            <option value="suspended">suspended</option>
                            <option value="expired">expired</option>
                          </select>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap gap-2">
                            {[
                              { key: 'allowShopcomRazorpay', label: 'Razorpay', on: c.allowShopcomRazorpay },
                              { key: 'allowShopcomShiprocket', label: 'Shiprocket', on: c.allowShopcomShiprocket },
                              { key: 'allowShopcomWhatsapp', label: 'WhatsApp', on: c.allowShopcomWhatsapp },
                            ].map((g) => (
                              <button
                                key={g.key}
                                type="button"
                                onClick={() => act(() => apiFetch(`/api/owner/clients/${c.id}`, { method: 'PATCH', body: JSON.stringify({ [g.key]: !g.on }) }, token).then(() => undefined), `${g.label} ${!g.on ? 'enabled' : 'revoked'} for ${c.businessName}.`)}
                                className={`rounded-md px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                                  g.on ? 'bg-emerald-700 text-white' : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {g.label}: {g.on ? 'ON' : 'OFF'}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 text-right space-x-2 whitespace-nowrap">
                          {resetId === c.id ? (
                            <span className="inline-flex items-center gap-1">
                              <input type="password" value={resetPw} onChange={(e) => setResetPw(e.target.value)} placeholder="New pw" className="w-24 rounded border border-slate-300 px-2 py-1 text-xs" />
                              <button
                                type="button"
                                onClick={() => act(() => apiFetch(`/api/owner/clients/${c.id}/password`, { method: 'PATCH', body: JSON.stringify({ password: resetPw }) }, token).then(() => { setResetId(null); setResetPw(''); }), 'Password reset.')}
                                className="rounded bg-slate-900 px-2 py-1 text-xs text-white cursor-pointer"
                              >
                                Save
                              </button>
                            </span>
                          ) : (
                            <button type="button" onClick={() => setResetId(c.id)} className="text-blue-700 hover:underline cursor-pointer">
                              Reset PW
                            </button>
                          )}
                          <button type="button" onClick={() => act(() => apiFetch(`/api/owner/clients/${c.id}`, { method: 'DELETE' }, token).then(() => undefined), 'Client deleted.')} className="text-red-600 cursor-pointer">
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PLANS & OFFERS */}
          {tab === 'plans' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    () =>
                      apiFetch(
                        '/api/owner/plans',
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            name: pName, productType: pType, firstYearPrice: Number(pYr1),
                            renewalPrice: Number(pRenew), storageLimitMb: Number(pStorage), trafficLimitGb: Number(pTraffic),
                          }),
                        },
                        token
                      ).then(() => setPName('')),
                    'Plan created.'
                  );
                }}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-slate-900">Add Plan (2 Products Only)</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                  <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Plan Name" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  <select value={pType} onChange={(e) => setPType(e.target.value as ProductType)} className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs">
                    <option value="simple_catalogue">Simple Catalogue</option>
                    <option value="full_ecommerce">Full E-Commerce</option>
                  </select>
                  <input type="number" value={pYr1} onChange={(e) => setPYr1(e.target.value)} placeholder="Yr 1 ₹" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  <input type="number" value={pRenew} onChange={(e) => setPRenew(e.target.value)} placeholder="Renew ₹" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  <input type="number" value={pStorage} onChange={(e) => setPStorage(e.target.value)} placeholder="MB" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  <div className="flex gap-2">
                    <input type="number" value={pTraffic} onChange={(e) => setPTraffic(e.target.value)} placeholder="GB" className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm font-mono" />
                    <button type="submit" className="flex-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white cursor-pointer">Save</button>
                  </div>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 bg-white p-6 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Plan</th>
                      <th className="py-2 pr-4 font-medium">Product</th>
                      <th className="py-2 pr-4 text-right font-medium">Year 1</th>
                      <th className="py-2 pr-4 text-right font-medium">Renewal / yr</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {plans.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900">{p.name}</td>
                        <td className="py-2.5 pr-4 text-slate-600">{p.productType === 'simple_catalogue' ? 'Simple Catalogue' : 'Full E-Commerce'}</td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{formatInr(p.firstYearPrice)}</td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{formatInr(p.renewalPrice)}</td>
                        <td className="py-2.5 text-right">
                          <button type="button" onClick={() => act(() => apiFetch(`/api/owner/plans/${p.id}`, { method: 'DELETE' }, token).then(() => undefined), 'Plan removed.')} className="text-red-600 cursor-pointer">
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-slate-900">Promo Offers</h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(() => apiFetch('/api/owner/offers', { method: 'POST', body: JSON.stringify({ code: oCode, title: oTitle, discountType: 'percent', discountValue: Number(oValue) }) }, token).then(() => { setOCode(''); setOTitle(''); }), 'Offer added.');
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <input required value={oCode} onChange={(e) => setOCode(e.target.value)} placeholder="CODE" className="w-32 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono uppercase" />
                  <input required value={oTitle} onChange={(e) => setOTitle(e.target.value)} placeholder="Offer title" className="flex-1 min-w-[180px] rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                  <input type="number" value={oValue} onChange={(e) => setOValue(e.target.value)} className="w-20 rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono" />
                  <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer">Add % Offer</button>
                </form>
                <div className="divide-y divide-slate-100 text-xs">
                  {offers.map((o) => (
                    <div key={o.id} className="py-2 flex items-center justify-between">
                      <span><span className="font-mono font-semibold text-blue-700">{o.code}</span> · {o.title}</span>
                      <button type="button" onClick={() => act(() => apiFetch(`/api/owner/offers/${o.id}`, { method: 'DELETE' }, token).then(() => undefined), 'Offer deleted.')} className="text-red-600 cursor-pointer">Delete</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* WALLET & PAYOUTS */}
          {tab === 'wallet' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                <h2 className="font-display text-base font-bold text-slate-900">Pending Bank Withdrawals ({pendingWithdrawals.length})</h2>
                {pendingWithdrawals.length === 0 ? (
                  <p className="text-xs text-slate-500">No pending withdrawal requests.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {pendingWithdrawals.map((w) => (
                      <div key={w.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-semibold text-slate-900">{w.clientName} · <span className="font-mono">{formatInr(w.amount)}</span></p>
                          <p className="text-slate-500">{w.description}</p>
                        </div>
                        <div className="flex gap-2">
                          <button type="button" onClick={() => act(() => apiFetch(`/api/owner/withdrawals/${w.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'approve' }) }, token).then(() => undefined), 'Withdrawal approved.')} className="rounded bg-emerald-700 px-3 py-1.5 font-semibold text-white cursor-pointer">Approve</button>
                          <button type="button" onClick={() => act(() => apiFetch(`/api/owner/withdrawals/${w.id}`, { method: 'PATCH', body: JSON.stringify({ action: 'reject' }) }, token).then(() => undefined), 'Withdrawal rejected & refunded.')} className="rounded bg-red-600 px-3 py-1.5 font-semibold text-white cursor-pointer">Reject</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(() => apiFetch(`/api/owner/clients/${adjClient}/wallet-adjust`, { method: 'POST', body: JSON.stringify({ amount: Number(adjAmt), direction: adjDir, description: 'Owner manual adjustment' }) }, token).then(() => setAdjAmt('')), 'Wallet adjusted.');
                }}
                className="rounded-xl border border-slate-200 bg-white p-6 flex flex-wrap items-center gap-3 text-xs"
              >
                <span className="font-semibold text-slate-900">Manual Wallet Adjust:</span>
                <select value={adjClient} onChange={(e) => setAdjClient(e.target.value)} className="rounded border border-slate-300 bg-white px-2.5 py-1.5">
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.businessName} ({formatInr(c.walletBalance)})</option>)}
                </select>
                <select value={adjDir} onChange={(e) => setAdjDir(e.target.value as 'credit' | 'debit')} className="rounded border border-slate-300 bg-white px-2.5 py-1.5">
                  <option value="credit">Credit (+)</option>
                  <option value="debit">Debit (-)</option>
                </select>
                <input required type="number" min={1} value={adjAmt} onChange={(e) => setAdjAmt(e.target.value)} placeholder="Amount ₹" className="w-28 rounded border border-slate-300 px-2.5 py-1.5 font-mono" />
                <button type="submit" className="rounded bg-slate-900 px-3.5 py-1.5 font-semibold text-white cursor-pointer">Apply</button>
              </form>

              <div className="rounded-xl border border-slate-200 bg-white p-6 overflow-x-auto">
                <h3 className="font-display text-base font-bold text-slate-900 mb-3">All Wallet Transactions</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Client</th>
                      <th className="py-2 pr-4 font-medium">Description</th>
                      <th className="py-2 pr-4 text-right font-medium">Fee Retained</th>
                      <th className="py-2 pr-4 text-right font-medium">Wallet Impact</th>
                      <th className="py-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2 pr-4 font-semibold text-slate-900">{t.clientName}</td>
                        <td className="py-2 pr-4 text-slate-700">{t.description}</td>
                        <td className="py-2 pr-4 text-right font-mono tabular-nums">{t.feeAmount > 0 ? formatInr(t.feeAmount) : '—'}</td>
                        <td className={`py-2 pr-4 text-right font-mono font-semibold tabular-nums ${t.direction === 'credit' ? 'text-emerald-700' : 'text-slate-900'}`}>{t.direction === 'credit' ? '+' : '-'}{formatInr(t.amount)}</td>
                        <td className="py-2 text-right font-mono text-slate-600">{t.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ORDERS */}
          {tab === 'orders' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 overflow-x-auto">
              <h2 className="font-display text-base font-bold text-slate-900 mb-3">Platform Orders ({orders.length})</h2>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Order #</th>
                    <th className="py-2 pr-4 font-medium">Store</th>
                    <th className="py-2 pr-4 font-medium">Customer</th>
                    <th className="py-2 pr-4 text-right font-medium">Total</th>
                    <th className="py-2 font-medium">Payment &amp; Shipping</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 pr-4 font-mono font-semibold">{o.orderNumber}</td>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900">{o.clientName}</td>
                      <td className="py-2.5 pr-4">{o.customerName}</td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{formatInr(o.totalAmount)}</td>
                      <td className="py-2.5 font-mono text-slate-600">{o.paymentMethod} · {o.shippingStatus}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* ENQUIRIES */}
          {tab === 'enquiries' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 overflow-x-auto">
              <h2 className="font-display text-base font-bold text-slate-900 mb-3">Customer Enquiries ({enquiries.length})</h2>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Lead</th>
                    <th className="py-2 pr-4 font-medium">Message</th>
                    <th className="py-2 text-right font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {enquiries.map((e) => (
                    <tr key={e.id}>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">{e.name}</p>
                        <p className="font-mono text-slate-600">+91 {e.phone}</p>
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{e.message}</td>
                      <td className="py-3 text-right space-x-2 whitespace-nowrap">
                        <select
                          value={e.status}
                          onChange={(ev) => act(() => apiFetch(`/api/owner/enquiries/${e.id}`, { method: 'PATCH', body: JSON.stringify({ status: ev.target.value }) }, token).then(() => undefined), 'Enquiry updated.')}
                          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                        >
                          <option value="new">new</option>
                          <option value="contacted">contacted</option>
                          <option value="closed">closed</option>
                        </select>
                        <button type="button" onClick={() => act(() => apiFetch(`/api/owner/enquiries/${e.id}`, { method: 'DELETE' }, token).then(() => undefined), 'Enquiry deleted.')} className="text-red-600 cursor-pointer">
                          <Trash2 className="h-3.5 w-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* SETTINGS & CLOUDFLARE */}
          {tab === 'settings' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(() => apiFetch('/api/owner/settings', { method: 'PATCH', body: JSON.stringify({ razorpayPlatformFeePercent: Number(feeRzp), shiprocketMarkupPercent: Number(feeSr), whatsappMessageRateInr: Number(feeWa) }) }, token).then(() => undefined), 'Platform fee rates updated.');
                }}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <h2 className="font-display text-base font-bold text-slate-900">Managed API Fee Rates</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
                  <div>
                    <label className="font-medium text-slate-700">Razorpay Fee (%)</label>
                    <input type="number" step="0.1" value={feeRzp} onChange={(e) => setFeeRzp(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  </div>
                  <div>
                    <label className="font-medium text-slate-700">Shiprocket Markup (%)</label>
                    <input type="number" step="0.5" value={feeSr} onChange={(e) => setFeeSr(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  </div>
                  <div>
                    <label className="font-medium text-slate-700">WhatsApp Rate (₹/msg)</label>
                    <input type="number" step="0.05" value={feeWa} onChange={(e) => setFeeWa(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono" />
                  </div>
                </div>
                <button type="submit" className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white cursor-pointer">Save Rates</button>
              </form>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2 text-xs text-slate-600">
                <h2 className="font-display text-base font-bold text-slate-900">Cloudflare Worker, D1 &amp; R2 Status</h2>
                <p>Active Runtime: <span className="font-mono font-semibold text-slate-900">{runtime}</span></p>
                <p>Media Storage: <span className="font-mono font-semibold text-slate-900">{mediaMode}</span></p>
                <p>D1 Binding: <span className="font-mono">DB</span> (shopcom-db) · R2 Binding: <span className="font-mono">ASSETS</span> (shopcom-assets)</p>
                <p>Secrets configured: Razorpay ({settings.razorpayConfigured ? 'Live' : 'Sandbox'}) · Shiprocket ({settings.shiprocketConfigured ? 'Live' : 'Sandbox'}) · WhatsApp ({settings.whatsappApiConfigured ? 'Live' : 'Test OTP 123456'})</p>
              </div>

              {!settings.ownerPasscodeEnvLocked && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(() => apiFetch('/api/owner/change-passcode', { method: 'POST', body: JSON.stringify({ newPasscode: newPass }) }, token).then(() => setNewPass('')), 'Admin passcode updated.');
                  }}
                  className="rounded-xl border border-slate-200 bg-white p-6 flex flex-wrap items-end gap-3"
                >
                  <div className="flex-1 min-w-[200px]">
                    <label className="block text-xs font-medium text-slate-700">Change Admin Passcode</label>
                    <input type="password" required minLength={6} value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="New passcode (6+ chars)" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                  </div>
                  <button type="submit" className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer">Update Passcode</button>
                </form>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
