import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CreditCard,
  Globe,
  LayoutTemplate,
  Lock,
  Package,
  Plug,
  RefreshCw,
  Send,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Wallet,
} from 'lucide-react';
import type {
  AccountingEntry,
  ApiMode,
  ClientAccount,
  ClientOrder,
  ClientProduct,
  Enquiry,
  HomepageSection,
  Milestone,
  Plan,
  PlatformSettings,
  TemplateSlot,
  WalletTransaction,
} from '../types';
import { apiFetch, formatInr } from '../lib/api';

interface ClientDashboardProps {
  clientId: string;
  token: string;
  plans: Plan[];
}

type ClientTab = 'overview' | 'store' | 'orders' | 'accounting' | 'wallet' | 'integrations';

interface DashboardPayload {
  client: ClientAccount;
  products: ClientProduct[];
  sections: HomepageSection[];
  milestones: Milestone[];
  accounting: AccountingEntry[];
  transactions: WalletTransaction[];
  orders: ClientOrder[];
  enquiries: Enquiry[];
  templateSlots: TemplateSlot[];
  platformSettings: PlatformSettings;
}

export const ClientDashboard: React.FC<ClientDashboardProps> = ({ clientId, token, plans }) => {
  const [tab, setTab] = useState<ClientTab>('overview');
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [tenantPreview, setTenantPreview] = useState<string | null>(null);

  // Store settings form
  const [storeTagline, setStoreTagline] = useState('');
  const [gstin, setGstin] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [templateSlotId, setTemplateSlotId] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [upiId, setUpiId] = useState('');

  // Product form
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCat, setProdCat] = useState('General');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStock, setProdStock] = useState('25');
  const [prodDesc, setProdDesc] = useState('');
  const [prodSeoTitle, setProdSeoTitle] = useState('');
  const [prodSeoDesc, setProdSeoDesc] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // Homepage section form
  const [secType, setSecType] = useState<'hero' | 'featured_products' | 'banner' | 'testimonials' | 'contact'>('banner');
  const [secTitle, setSecTitle] = useState('');
  const [secSubtitle, setSecSubtitle] = useState('');
  const [secCta, setSecCta] = useState('Shop Now');

  // Order & WhatsApp form
  const [ordCustName, setOrdCustName] = useState('');
  const [ordCustPhone, setOrdCustPhone] = useState('');
  const [ordItems, setOrdItems] = useState('');
  const [ordTotal, setOrdTotal] = useState('');
  const [ordDispatchNow, setOrdDispatchNow] = useState(true);
  const [waPhone, setWaPhone] = useState('');
  const [waText, setWaText] = useState('');

  // Accounting form
  const [accType, setAccType] = useState<'invoice_debtor' | 'bill_creditor' | 'payment_in' | 'payment_out'>('invoice_debtor');
  const [accParty, setAccParty] = useState('');
  const [accPhone, setAccPhone] = useState('');
  const [accRef, setAccRef] = useState('');
  const [accAmount, setAccAmount] = useState('');
  const [accTax, setAccTax] = useState('0');
  const [accDueDate, setAccDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [accFilter, setAccFilter] = useState<string>('all');

  // Wallet form
  const [rechargeAmt, setRechargeAmt] = useState('1000');
  const [withdrawAmt, setWithdrawAmt] = useState('');

  // Own API inputs
  const [ownRzpKey, setOwnRzpKey] = useState('');
  const [ownRzpSecret, setOwnRzpSecret] = useState('');
  const [ownSrEmail, setOwnSrEmail] = useState('');
  const [ownSrPass, setOwnSrPass] = useState('');
  const [ownWaId, setOwnWaId] = useState('');
  const [ownWaToken, setOwnWaToken] = useState('');

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<DashboardPayload>(`/api/clients/${clientId}/dashboard`, {}, token);
      setData(res);
      setStoreTagline(res.client.storeTagline);
      setGstin(res.client.gstin);
      setBusinessAddress(res.client.businessAddress);
      setPickupAddress(res.client.pickupAddress);
      setCustomDomain(res.client.customDomain || '');
      setTemplateSlotId(res.client.templateSlotId);
      setBankAccountName(res.client.bankAccountName);
      setBankIfsc(res.client.bankIfsc);
      setUpiId(res.client.upiId);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load dashboard.' });
    } finally {
      setLoading(false);
    }
  }, [clientId, token]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16 text-center">
        <p className="text-sm text-red-700">{notice?.text || 'Dashboard unavailable.'}</p>
      </div>
    );
  }

  const { client, products, sections, milestones, accounting, transactions, orders, templateSlots, platformSettings } = data;
  const isTrial = client.billingStatus === 'trial';

  const saveStoreSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        `/api/clients/${clientId}/store-settings`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            storeTagline,
            gstin,
            businessAddress,
            pickupAddress,
            customDomain,
            templateSlotId,
            bankAccountName,
            bankAccountNumber,
            bankIfsc,
            upiId,
          }),
        },
        token
      );
      setBankAccountNumber('');
      setNotice({ type: 'ok', text: 'Store, domain & bank settings saved.' });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Save failed.' });
    }
  };

  const handleUpgrade = async (planId?: string) => {
    try {
      const res = await apiFetch<{ paidAmount: number }>(
        `/api/clients/${clientId}/upgrade-plan`,
        { method: 'POST', body: JSON.stringify({ planId: planId || client.planId }) },
        token
      );
      setNotice({
        type: 'ok',
        text: `Plan activated (${formatInr(res.paidAmount)}). Live orders & API integrations are now unlocked.`,
      });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Upgrade failed.' });
    }
  };

  const handleInspectSingleServer = async () => {
    try {
      const payload = await apiFetch<unknown>(`/api/sites/${client.subdomain}`);
      setTenantPreview(JSON.stringify(payload, null, 2));
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to fetch site payload.' });
    }
  };

  const handleGenerateGeminiCopy = async () => {
    if (!prodName.trim()) {
      setNotice({ type: 'err', text: 'Enter a product name first to generate copy with Gemini.' });
      return;
    }
    setAiLoading(true);
    try {
      const res = await apiFetch<{ description: string; seoTitle: string; seoDescription: string }>(
        `/api/clients/${clientId}/gemini/product-copy`,
        {
          method: 'POST',
          body: JSON.stringify({ productName: prodName, category: prodCat }),
        },
        token
      );
      setProdDesc(res.description);
      setProdSeoTitle(res.seoTitle);
      setProdSeoDesc(res.seoDescription);
      setNotice({ type: 'ok', text: 'Gemini AI generated product description & SEO metadata.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Gemini request failed.' });
    } finally {
      setAiLoading(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        `/api/clients/${clientId}/products`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: prodName,
            sku: prodSku,
            category: prodCat,
            price: Number(prodPrice),
            stock: Number(prodStock),
            description: prodDesc,
            seoTitle: prodSeoTitle,
            seoDescription: prodSeoDesc,
          }),
        },
        token
      );
      setProdName('');
      setProdSku('');
      setProdPrice('');
      setProdDesc('');
      setProdSeoTitle('');
      setProdSeoDesc('');
      setNotice({ type: 'ok', text: 'Product published to store catalogue.' });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to add product.' });
    }
  };

  const handleDeleteProduct = async (prodId: string) => {
    await apiFetch(`/api/clients/${clientId}/products/${prodId}`, { method: 'DELETE' }, token);
    await loadDashboard();
  };

  const handleAddSection = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        `/api/clients/${clientId}/sections`,
        {
          method: 'POST',
          body: JSON.stringify({ sectionType: secType, title: secTitle, subtitle: secSubtitle, ctaLabel: secCta }),
        },
        token
      );
      setSecTitle('');
      setSecSubtitle('');
      setNotice({ type: 'ok', text: 'Homepage section added.' });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to add section.' });
    }
  };

  const handleToggleSection = async (sec: HomepageSection) => {
    await apiFetch(
      `/api/clients/${clientId}/sections/${sec.id}`,
      { method: 'PATCH', body: JSON.stringify({ isVisible: !sec.isVisible }) },
      token
    );
    await loadDashboard();
  };

  const handleDeleteSection = async (secId: string) => {
    await apiFetch(`/api/clients/${clientId}/sections/${secId}`, { method: 'DELETE' }, token);
    await loadDashboard();
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ orderNumber: string; awbNumber: string }>(
        `/api/clients/${clientId}/orders`,
        {
          method: 'POST',
          body: JSON.stringify({
            customerName: ordCustName,
            customerPhone: ordCustPhone,
            itemsSummary: ordItems,
            totalAmount: Number(ordTotal),
            dispatchNow: ordDispatchNow,
          }),
        },
        token
      );
      setOrdCustName('');
      setOrdCustPhone('');
      setOrdItems('');
      setOrdTotal('');
      setNotice({
        type: 'ok',
        text: `Order ${res.orderNumber} recorded${res.awbNumber ? ` · Shiprocket AWB ${res.awbNumber}` : ''}.`,
      });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Order failed.' });
    }
  };

  const handleSendWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ messageId: string; deliveredLive: boolean }>(
        `/api/clients/${clientId}/whatsapp/send`,
        { method: 'POST', body: JSON.stringify({ phone: waPhone, message: waText }) },
        token
      );
      setWaText('');
      setNotice({
        type: 'ok',
        text: `WhatsApp message queued (${res.messageId}${res.deliveredLive ? ' · Live Graph API' : ' · Sandbox'}).`,
      });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'WhatsApp send failed.' });
    }
  };

  const handleAddAccounting = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        `/api/clients/${clientId}/accounting`,
        {
          method: 'POST',
          body: JSON.stringify({
            entryType: accType,
            partyName: accParty,
            partyPhone: accPhone,
            referenceNo: accRef,
            amount: Number(accAmount),
            taxAmount: Number(accTax),
            dueDate: accDueDate,
            status: accType === 'payment_in' || accType === 'payment_out' ? 'paid' : 'unpaid',
          }),
        },
        token
      );
      setAccParty('');
      setAccPhone('');
      setAccRef('');
      setAccAmount('');
      setNotice({ type: 'ok', text: 'Accounting ledger entry recorded.' });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to record entry.' });
    }
  };

  const handleMarkAccountingPaid = async (accId: string) => {
    await apiFetch(
      `/api/clients/${clientId}/accounting/${accId}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'paid' }) },
      token
    );
    await loadDashboard();
  };

  const handleRechargeWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        `/api/clients/${clientId}/wallet/recharge`,
        { method: 'POST', body: JSON.stringify({ amount: Number(rechargeAmt) }) },
        token
      );
      setNotice({ type: 'ok', text: `Wallet credited with ${formatInr(Number(rechargeAmt))}.` });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Recharge failed.' });
    }
  };

  const handleWithdrawWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        `/api/clients/${clientId}/wallet/withdraw`,
        { method: 'POST', body: JSON.stringify({ amount: Number(withdrawAmt) }) },
        token
      );
      setWithdrawAmt('');
      setNotice({ type: 'ok', text: 'Bank withdrawal request submitted for ShopCom Owner payout.' });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Withdrawal failed.' });
    }
  };

  const handleUpdateIntegration = async (payload: Record<string, string>) => {
    try {
      await apiFetch(
        `/api/clients/${clientId}/integrations`,
        { method: 'PATCH', body: JSON.stringify(payload) },
        token
      );
      setOwnRzpKey('');
      setOwnRzpSecret('');
      setOwnSrPass('');
      setOwnWaToken('');
      setNotice({ type: 'ok', text: 'API integration settings updated.' });
      await loadDashboard();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Integration update blocked.' });
    }
  };

  // Accounting totals
  const totalDebtors = accounting
    .filter((a) => a.entryType === 'invoice_debtor' && a.status !== 'paid')
    .reduce((sum, a) => sum + a.amount, 0);
  const totalCreditors = accounting
    .filter((a) => a.entryType === 'bill_creditor' && a.status !== 'paid')
    .reduce((sum, a) => sum + a.amount, 0);
  const totalTax = accounting.reduce((sum, a) => sum + a.taxAmount, 0);

  const filteredAccounting =
    accFilter === 'all' ? accounting : accounting.filter((a) => a.entryType === accFilter);

  const storagePct = Math.min(100, Math.round((client.storageUsedMb / Math.max(1, client.storageLimitMb)) * 100));
  const trafficPct = Math.min(100, Math.round((client.trafficUsedGb / Math.max(1, client.trafficLimitGb)) * 100));

  const navItems: Array<{ id: ClientTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview & Milestones', icon: <Globe className="h-4 w-4" /> },
    { id: 'store', label: 'Store, Catalog & Builder', icon: <Store className="h-4 w-4" /> },
    { id: 'orders', label: 'Orders & Dispatch', icon: <Package className="h-4 w-4" /> },
    { id: 'accounting', label: 'Billing & Accounting', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'wallet', label: 'Wallet & Payouts', icon: <Wallet className="h-4 w-4" /> },
    { id: 'integrations', label: 'API Integrations', icon: <Plug className="h-4 w-4" /> },
  ];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8 lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full shrink-0 lg:w-64">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="border-b border-slate-200 pb-4">
            <p className="text-xs font-medium text-slate-500">Client Workspace</p>
            <h2 className="mt-1 font-display text-base font-bold text-slate-900 truncate">{client.businessName}</h2>
            <p className="mt-0.5 font-mono text-xs text-blue-700 truncate">{client.subdomain}.shopcom.in</p>
            <p className="mt-1 text-xs text-slate-500">
              {client.planName} ·{' '}
              <span className={isTrial ? 'font-semibold text-amber-700' : 'font-semibold text-emerald-700'}>
                {client.billingStatus.toUpperCase()}
              </span>
            </p>
          </div>

          <nav className="mt-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tab === item.id
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="mt-4 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">Wallet Balance</span>
              <span className="font-mono font-bold text-slate-900 tabular-nums">
                {formatInr(client.walletBalance)}
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="min-w-0 flex-1 space-y-6">
        {isTrial && (
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div className="text-xs text-amber-900">
                <p className="font-semibold">
                  10-Day Free Trial Active {client.trialEndsAt ? `(ends ${client.trialEndsAt.slice(0, 10)})` : ''}
                </p>
                <p className="mt-0.5">
                  You can configure products, store details, homepage blocks, and accounting. Real orders, Razorpay, Shiprocket, and WhatsApp APIs unlock when you upgrade.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleUpgrade()}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Upgrade Plan Now
            </button>
          </div>
        )}

        {notice && (
          <div
            className={`flex items-center justify-between rounded-lg border px-4 py-3 text-xs font-medium ${
              notice.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="ml-4 underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW & MILESTONES */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs text-slate-500">Wallet Balance</p>
                <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {formatInr(client.walletBalance)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs text-slate-500">Debtors Receivable</p>
                <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                  {formatInr(totalDebtors)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs text-slate-500">Creditors Payable</p>
                <p className="mt-2 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                  {formatInr(totalCreditors)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs text-slate-500">Live Orders Logged</p>
                <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                  {orders.length}
                </p>
              </div>
            </div>

            {/* Single-Server Hosting & Domain Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Single-Server Hosting, Domain & Quotas
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Subdomain: <span className="font-mono text-slate-800">{client.subdomain}.shopcom.in</span> · Custom Domain:{' '}
                    <span className="font-mono text-slate-800">{client.customDomain || 'Not linked yet'}</span> ({client.domainStatus})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleInspectSingleServer}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Inspect Single-Server Payload
                </button>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Server Storage Used</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {client.storageUsedMb} MB / {client.storageLimitMb} MB ({storagePct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-blue-700" style={{ width: `${storagePct}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600">Monthly / Annual Traffic</span>
                    <span className="font-mono text-slate-900 tabular-nums">
                      {client.trafficUsedGb} GB / {client.trafficLimitGb} GB ({trafficPct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full bg-slate-900" style={{ width: `${trafficPct}%` }} />
                  </div>
                </div>
              </div>

              {tenantPreview && (
                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-950 p-4 text-xs text-slate-100">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                    <span className="font-mono">GET /api/sites/{client.subdomain}</span>
                    <button type="button" onClick={() => setTenantPreview(null)} className="text-slate-400 hover:text-white cursor-pointer">
                      Close
                    </button>
                  </div>
                  <pre className="mt-2 max-h-48 overflow-auto font-mono text-[11px] leading-relaxed">{tenantPreview}</pre>
                </div>
              )}
            </div>

            {/* Project Milestones */}
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-bold text-slate-900">Project Delivery Milestones</h3>
              <p className="mt-0.5 text-xs text-slate-500">Live progress tracked by the ShopCom engineering team.</p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-4 font-medium">Milestone</th>
                      <th className="py-2.5 pr-4 font-medium">Phase</th>
                      <th className="py-2.5 pr-4 font-medium">Status</th>
                      <th className="py-2.5 pr-4 font-medium">Target Date</th>
                      <th className="py-2.5 font-medium">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {milestones.map((m) => (
                      <tr key={m.id}>
                        <td className="py-3 pr-4 font-semibold text-slate-900">{m.title}</td>
                        <td className="py-3 pr-4 text-slate-600">{m.phase}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`font-semibold ${
                              m.status === 'completed'
                                ? 'text-emerald-700'
                                : m.status === 'in_progress'
                                ? 'text-blue-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {m.status === 'completed'
                              ? 'Completed'
                              : m.status === 'in_progress'
                              ? 'In Progress'
                              : 'Pending'}
                          </span>
                        </td>
                        <td className="py-3 pr-4 font-mono text-slate-600 tabular-nums">{m.dueDate}</td>
                        <td className="py-3 text-slate-600">{m.notes}</td>
                      </tr>
                    ))}
                    {milestones.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-slate-500">
                          No milestones logged yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {isTrial && (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h3 className="font-display text-base font-bold text-slate-900">Upgrade Your Plan</h3>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {plans.slice(0, 3).map((p) => (
                    <div key={p.id} className="rounded-lg border border-slate-200 p-4 flex flex-col justify-between">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{p.name}</p>
                        <p className="mt-1 font-mono text-sm font-bold text-blue-700 tabular-nums">
                          {formatInr(p.firstYearPrice)} Yr 1 · {formatInr(p.renewalPrice)}/yr
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUpgrade(p.id)}
                        className="mt-3 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        Activate This Plan
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: STORE SETTINGS, PRODUCTS & HOMEPAGE BUILDER */}
        {tab === 'store' && (
          <div className="space-y-6">
            <form onSubmit={saveStoreSettings} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Store Details, Custom Domain & Template Slot
                  </h3>
                  <p className="text-xs text-slate-500">
                    Enter your Shiprocket pickup address, GSTIN, custom domain, and bank payout details.
                  </p>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  Save Store Settings
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Store Tagline</label>
                  <input
                    type="text"
                    value={storeTagline}
                    onChange={(e) => setStoreTagline(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Custom Domain (link now or later)</label>
                  <input
                    type="text"
                    value={customDomain}
                    onChange={(e) => setCustomDomain(e.target.value)}
                    placeholder="www.yourstore.in"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">GSTIN</label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value)}
                    placeholder="29ABCDE1234F1Z5"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Linked Template Slot</label>
                  <select
                    value={templateSlotId}
                    onChange={(e) => setTemplateSlotId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  >
                    {templateSlots.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {slot.name} ({slot.status === 'awaiting_code' ? 'Ready for template code' : 'Active'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Registered Business Address</label>
                  <input
                    type="text"
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Shiprocket Pickup Address (Required for ShopCom Shipping)
                  </label>
                  <input
                    type="text"
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder="Warehouse / Shop Pickup Address + Pincode"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <p className="text-xs font-semibold text-slate-900">Bank Details for Wallet Withdrawals</p>
                <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <input
                    type="text"
                    value={bankAccountName}
                    onChange={(e) => setBankAccountName(e.target.value)}
                    placeholder="Account Holder Name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                    placeholder={client.bankAccountNumberMasked || 'Account Number'}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value)}
                    placeholder="IFSC Code"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:border-blue-700 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="UPI ID (optional)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
            </form>

            {/* Product Catalogue + Gemini AI */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">Store Products & SEO Manager</h3>
                  <p className="text-xs text-slate-500">Add products and generate SEO copy with Google Gemini AI.</p>
                </div>
                <button
                  type="button"
                  onClick={handleGenerateGeminiCopy}
                  disabled={aiLoading || !client.allowShopcomGemini}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {aiLoading ? 'Generating with Gemini...' : 'Generate Copy & SEO with Gemini'}
                </button>
              </div>

              <form onSubmit={handleAddProduct} className="grid grid-cols-1 gap-3 sm:grid-cols-6 border-b border-slate-200 pb-5">
                <input
                  type="text"
                  required
                  value={prodName}
                  onChange={(e) => setProdName(e.target.value)}
                  placeholder="Product Name"
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
                <input
                  type="text"
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value)}
                  placeholder="SKU"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
                <input
                  type="text"
                  value={prodCat}
                  onChange={(e) => setProdCat(e.target.value)}
                  placeholder="Category"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
                <input
                  type="number"
                  required
                  value={prodPrice}
                  onChange={(e) => setProdPrice(e.target.value)}
                  placeholder="Price (₹)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
                <input
                  type="number"
                  value={prodStock}
                  onChange={(e) => setProdStock(e.target.value)}
                  placeholder="Stock"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-blue-700 focus:outline-none"
                />
                <input
                  type="text"
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  placeholder="Product Description"
                  className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
                <input
                  type="text"
                  value={prodSeoTitle}
                  onChange={(e) => setProdSeoTitle(e.target.value)}
                  placeholder="SEO Title"
                  className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Add Product
                </button>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Product</th>
                      <th className="py-2 pr-4 font-medium">SKU</th>
                      <th className="py-2 pr-4 font-medium">Category</th>
                      <th className="py-2 pr-4 text-right font-medium">Price</th>
                      <th className="py-2 pr-4 text-right font-medium">Stock</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-4">
                          <p className="font-semibold text-slate-900">{p.name}</p>
                          <p className="text-[11px] text-slate-500 truncate max-w-xs">{p.seoTitle || p.description}</p>
                        </td>
                        <td className="py-2.5 pr-4 font-mono text-slate-600">{p.sku}</td>
                        <td className="py-2.5 pr-4 text-slate-600">{p.category}</td>
                        <td className="py-2.5 pr-4 text-right font-mono font-semibold tabular-nums">
                          {formatInr(p.price)}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{p.stock}</td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.id)}
                            className="text-red-600 hover:text-red-800 cursor-pointer"
                            aria-label={`Delete ${p.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {products.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          No products added yet. Create your first product above.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Homepage Builder */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2">
                <LayoutTemplate className="h-4 w-4 text-blue-700" />
                <h3 className="font-display text-base font-bold text-slate-900">Homepage Section Builder</h3>
              </div>

              <form onSubmit={handleAddSection} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <select
                  value={secType}
                  onChange={(e) => setSecType(e.target.value as any)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="hero">Hero Banner</option>
                  <option value="featured_products">Featured Products</option>
                  <option value="banner">Promo Banner</option>
                  <option value="testimonials">Testimonials</option>
                  <option value="contact">Contact Block</option>
                </select>
                <input
                  type="text"
                  required
                  value={secTitle}
                  onChange={(e) => setSecTitle(e.target.value)}
                  placeholder="Section Headline"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={secSubtitle}
                  onChange={(e) => setSecSubtitle(e.target.value)}
                  placeholder="Subtitle"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={secCta}
                  onChange={(e) => setSecCta(e.target.value)}
                  placeholder="Button Text"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  Add Section
                </button>
              </form>

              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {sections.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-4 py-3 text-xs">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {s.title} <span className="font-mono font-normal text-slate-500">({s.sectionType})</span>
                      </p>
                      <p className="text-slate-600">{s.subtitle}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleSection(s)}
                        className="rounded border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        {s.isVisible ? 'Visible' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSection(s.id)}
                        className="text-red-600 hover:text-red-800 cursor-pointer"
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

        {/* TAB 3: ORDERS, SHIPROCKET DISPATCH & WHATSAPP */}
        {tab === 'orders' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form onSubmit={handleCreateOrder} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Process Order (Razorpay & Shiprocket)
                  </h3>
                  {isTrial && <Lock className="h-4 w-4 text-amber-600" />}
                </div>
                <p className="text-xs text-slate-500">
                  Payment Mode: <span className="font-mono text-slate-800">{client.razorpayMode}</span> · Shipping Mode:{' '}
                  <span className="font-mono text-slate-800">{client.shiprocketMode}</span>
                </p>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={ordCustName}
                    onChange={(e) => setOrdCustName(e.target.value)}
                    placeholder="Customer Name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="tel"
                    required
                    value={ordCustPhone}
                    onChange={(e) => setOrdCustPhone(e.target.value)}
                    placeholder="Customer Phone"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={ordItems}
                    onChange={(e) => setOrdItems(e.target.value)}
                    placeholder="Items Summary"
                    className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    required
                    value={ordTotal}
                    onChange={(e) => setOrdTotal(e.target.value)}
                    placeholder="Total (₹)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={ordDispatchNow}
                    onChange={(e) => setOrdDispatchNow(e.target.checked)}
                  />
                  Dispatch immediately via Shiprocket (deducts shipping fee from wallet if using ShopCom Shiprocket)
                </label>
                <button
                  type="submit"
                  disabled={isTrial}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                >
                  {isTrial ? 'Upgrade Required to Place Real Orders' : 'Create Order & Settle'}
                </button>
              </form>

              <form onSubmit={handleSendWhatsapp} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-slate-900">Send Customer WhatsApp Alert</h3>
                <p className="text-xs text-slate-500">
                  Active Mode: <span className="font-mono text-slate-800">{client.whatsappMode}</span> · Rate: ₹
                  {platformSettings.whatsappMessageRateInr.toFixed(2)}/msg (ShopCom API)
                </p>
                <input
                  type="tel"
                  required
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="Customer 10-digit WhatsApp Number"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
                <textarea
                  rows={2}
                  required
                  value={waText}
                  onChange={(e) => setWaText(e.target.value)}
                  placeholder="Your order has been dispatched via Shiprocket..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={isTrial}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Send WhatsApp Message
                </button>
              </form>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-bold text-slate-900">Order & Fulfillment Ledger</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Order</th>
                      <th className="py-2 pr-4 font-medium">Customer</th>
                      <th className="py-2 pr-4 text-right font-medium">Amount</th>
                      <th className="py-2 pr-4 font-medium">Payment & Disbursement</th>
                      <th className="py-2 pr-4 font-medium">Shiprocket AWB</th>
                      <th className="py-2 text-right font-medium">Shipping Fee</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-3 pr-4 font-mono font-semibold text-slate-900">{o.orderNumber}</td>
                        <td className="py-3 pr-4">
                          <p className="font-medium text-slate-900">{o.customerName}</p>
                          <p className="font-mono text-[11px] text-slate-500">{o.customerPhone}</p>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums">
                          {formatInr(o.totalAmount)}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">
                          {o.paymentMethod} · <span className="font-medium">{o.disbursementStatus}</span>
                        </td>
                        <td className="py-3 pr-4 font-mono text-slate-700">{o.awbNumber || 'Pending'}</td>
                        <td className="py-3 text-right font-mono tabular-nums">
                          {o.shippingFeeCharged > 0 ? formatInr(o.shippingFeeCharged) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: BILLING & FULL ACCOUNTING (DEBTORS & CREDITORS) */}
        {tab === 'accounting' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs text-slate-500">Debtors (Receivable)</p>
                <p className="mt-1.5 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                  {formatInr(totalDebtors)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs text-slate-500">Creditors (Payable)</p>
                <p className="mt-1.5 font-mono text-xl font-bold text-amber-700 tabular-nums">
                  {formatInr(totalCreditors)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs text-slate-500">Net Working Position</p>
                <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatInr(totalDebtors - totalCreditors)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs text-slate-500">GST / Tax Recorded</p>
                <p className="mt-1.5 font-mono text-xl font-bold text-slate-900 tabular-nums">
                  {formatInr(totalTax)}
                </p>
              </div>
            </div>

            <form onSubmit={handleAddAccounting} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                Record Invoice, Debtor, Creditor Bill, or Payment
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <select
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as any)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="invoice_debtor">Sales Invoice (Debtor)</option>
                  <option value="bill_creditor">Purchase Bill (Creditor)</option>
                  <option value="payment_in">Receipt / Payment In</option>
                  <option value="payment_out">Expense / Payment Out</option>
                </select>
                <input
                  type="text"
                  required
                  value={accParty}
                  onChange={(e) => setAccParty(e.target.value)}
                  placeholder="Party / Company Name"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="tel"
                  value={accPhone}
                  onChange={(e) => setAccPhone(e.target.value)}
                  placeholder="Party Phone"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
                <input
                  type="text"
                  value={accRef}
                  onChange={(e) => setAccRef(e.target.value)}
                  placeholder="Invoice / Bill No."
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
                <input
                  type="number"
                  required
                  value={accAmount}
                  onChange={(e) => setAccAmount(e.target.value)}
                  placeholder="Amount (₹)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
                <input
                  type="number"
                  value={accTax}
                  onChange={(e) => setAccTax(e.target.value)}
                  placeholder="GST Tax (₹)"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
                <input
                  type="date"
                  value={accDueDate}
                  onChange={(e) => setAccDueDate(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                >
                  Save Ledger Entry
                </button>
              </div>
            </form>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <h3 className="font-display text-base font-bold text-slate-900">Debtors & Creditors Ledger</h3>
                <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 text-xs">
                  {[
                    ['all', 'All'],
                    ['invoice_debtor', 'Debtors'],
                    ['bill_creditor', 'Creditors'],
                    ['payment_in', 'Receipts'],
                    ['payment_out', 'Expenses'],
                  ].map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setAccFilter(k)}
                      className={`rounded-md px-3 py-1 font-medium cursor-pointer ${
                        accFilter === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Reference</th>
                      <th className="py-2 pr-4 font-medium">Type</th>
                      <th className="py-2 pr-4 font-medium">Party</th>
                      <th className="py-2 pr-4 text-right font-medium">Amount</th>
                      <th className="py-2 pr-4 text-right font-medium">Tax</th>
                      <th className="py-2 pr-4 font-medium">Due Date</th>
                      <th className="py-2 pr-4 font-medium">Status</th>
                      <th className="py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredAccounting.map((a) => (
                      <tr key={a.id}>
                        <td className="py-3 pr-4 font-mono font-semibold text-slate-900">{a.referenceNo}</td>
                        <td className="py-3 pr-4 text-slate-600">
                          {a.entryType === 'invoice_debtor'
                            ? 'Debtor (Receivable)'
                            : a.entryType === 'bill_creditor'
                            ? 'Creditor (Payable)'
                            : a.entryType === 'payment_in'
                            ? 'Payment In'
                            : 'Payment Out'}
                        </td>
                        <td className="py-3 pr-4 font-medium text-slate-900">{a.partyName}</td>
                        <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums">
                          {formatInr(a.amount)}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-600 tabular-nums">
                          {formatInr(a.taxAmount)}
                        </td>
                        <td className="py-3 pr-4 font-mono text-slate-600 tabular-nums">{a.dueDate}</td>
                        <td className="py-3 pr-4">
                          <span
                            className={`font-semibold ${
                              a.status === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {a.status.toUpperCase()}
                          </span>
                        </td>
                        <td className="py-3 text-right">
                          {a.status !== 'paid' && (
                            <button
                              type="button"
                              onClick={() => handleMarkAccountingPaid(a.id)}
                              className="text-blue-700 font-semibold hover:underline cursor-pointer"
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
          </div>
        )}

        {/* TAB 5: WALLET, RECHARGE & BANK WITHDRAWAL */}
        {tab === 'wallet' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <form onSubmit={handleRechargeWallet} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Recharge ShopCom Wallet (for Shiprocket & WhatsApp)
                </h3>
                <p className="text-xs text-slate-500">
                  Only required when using ShopCom’s Shiprocket or WhatsApp APIs. Zero recharge needed if using your own API keys.
                </p>
                <div className="flex gap-3">
                  <input
                    type="number"
                    min={100}
                    required
                    value={rechargeAmt}
                    onChange={(e) => setRechargeAmt(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap cursor-pointer"
                  >
                    Add Funds via Razorpay
                  </button>
                </div>
              </form>

              <form onSubmit={handleWithdrawWallet} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Withdraw Wallet Balance to Bank Account
                </h3>
                <p className="text-xs text-slate-500">
                  Bank on file:{' '}
                  <span className="font-mono text-slate-800">
                    {client.bankAccountNumberMasked || client.upiId || 'Not configured (add in Store Settings)'}
                  </span>
                </p>
                <div className="flex gap-3">
                  <input
                    type="number"
                    min={100}
                    required
                    value={withdrawAmt}
                    onChange={(e) => setWithdrawAmt(e.target.value)}
                    placeholder="Amount (₹)"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    Request Bank Payout
                  </button>
                </div>
              </form>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-bold text-slate-900">
                Wallet Ledger (Disbursements, Shipping & WhatsApp Charges)
              </h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Reference</th>
                      <th className="py-2 pr-4 font-medium">Description</th>
                      <th className="py-2 pr-4 text-right font-medium">Gross</th>
                      <th className="py-2 pr-4 text-right font-medium">Fee</th>
                      <th className="py-2 pr-4 text-right font-medium">Net Wallet Impact</th>
                      <th className="py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((t) => (
                      <tr key={t.id}>
                        <td className="py-3 pr-4 font-mono text-slate-600">{t.referenceId || t.id}</td>
                        <td className="py-3 pr-4 text-slate-900">{t.description}</td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-600 tabular-nums">
                          {formatInr(t.grossAmount)}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono text-slate-600 tabular-nums">
                          {t.feeAmount > 0 ? formatInr(t.feeAmount) : '—'}
                        </td>
                        <td
                          className={`py-3 pr-4 text-right font-mono font-semibold tabular-nums ${
                            t.direction === 'credit' ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {t.direction === 'credit' ? '+' : '-'}
                          {formatInr(t.amount)}
                        </td>
                        <td className="py-3 font-medium text-slate-700">{t.status.toUpperCase()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: API INTEGRATIONS (GATED BY OWNER PERMISSIONS) */}
        {tab === 'integrations' && (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-bold text-slate-900">
                Payment, Shipping, WhatsApp & Gemini API Controls
              </h3>
              <p className="mt-1 text-xs text-slate-600">
                You can only enable ShopCom Managed APIs if the ShopCom Owner has enabled that permission for your account. Alternatively, connect your own API keys at zero ShopCom wallet fee.
              </p>

              <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Razorpay */}
                <div className="rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-blue-700" />
                      <h4 className="text-sm font-semibold text-slate-900">Razorpay Payment Gateway</h4>
                    </div>
                    <span className="text-xs font-medium text-slate-600">
                      ShopCom Access:{' '}
                      <span className={client.allowShopcomRazorpay ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                        {client.allowShopcomRazorpay ? 'Allowed' : 'Locked by Admin'}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Active Mode: <span className="font-mono font-semibold text-slate-900">{client.razorpayMode}</span> · ShopCom Fee: {platformSettings.razorpayPlatformFeePercent}%
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(['disabled', 'shopcom', 'own'] as ApiMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={
                          (m === 'shopcom' && (!client.allowShopcomRazorpay || isTrial)) ||
                          (m === 'own' && isTrial)
                        }
                        onClick={() => handleUpdateIntegration({ razorpayMode: m })}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          client.razorpayMode === m
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {m === 'disabled' ? 'Disable' : m === 'shopcom' ? 'Use ShopCom Razorpay' : 'Use Own Keys'}
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 pt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={ownRzpKey}
                      onChange={(e) => setOwnRzpKey(e.target.value)}
                      placeholder={client.hasOwnRazorpay ? 'Key ID saved (update)' : 'Own Razorpay Key ID'}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                    />
                    <input
                      type="password"
                      value={ownRzpSecret}
                      onChange={(e) => setOwnRzpSecret(e.target.value)}
                      placeholder="Own Razorpay Secret"
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={!ownRzpKey || !ownRzpSecret || isTrial}
                      onClick={() =>
                        handleUpdateIntegration({
                          razorpayMode: 'own',
                          ownRazorpayKeyId: ownRzpKey,
                          ownRazorpayKeySecret: ownRzpSecret,
                        })
                      }
                      className="sm:col-span-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      Save & Activate Own Razorpay Keys
                    </button>
                  </div>
                </div>

                {/* Shiprocket */}
                <div className="rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Truck className="h-4 w-4 text-blue-700" />
                      <h4 className="text-sm font-semibold text-slate-900">Shiprocket Shipping Integration</h4>
                    </div>
                    <span className="text-xs font-medium text-slate-600">
                      ShopCom Access:{' '}
                      <span className={client.allowShopcomShiprocket ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                        {client.allowShopcomShiprocket ? 'Allowed' : 'Locked by Admin'}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Active Mode: <span className="font-mono font-semibold text-slate-900">{client.shiprocketMode}</span> · Deducts from Wallet when using ShopCom
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(['disabled', 'shopcom', 'own'] as ApiMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={
                          (m === 'shopcom' && (!client.allowShopcomShiprocket || isTrial)) ||
                          (m === 'own' && isTrial)
                        }
                        onClick={() => handleUpdateIntegration({ shiprocketMode: m })}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          client.shiprocketMode === m
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {m === 'disabled' ? 'Disable' : m === 'shopcom' ? 'Use ShopCom Shiprocket' : 'Use Own Account'}
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 pt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="email"
                      value={ownSrEmail}
                      onChange={(e) => setOwnSrEmail(e.target.value)}
                      placeholder={client.hasOwnShiprocket ? 'Shiprocket email saved' : 'Shiprocket API Email'}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="password"
                      value={ownSrPass}
                      onChange={(e) => setOwnSrPass(e.target.value)}
                      placeholder="Shiprocket API Password"
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={!ownSrEmail || !ownSrPass || isTrial}
                      onClick={() =>
                        handleUpdateIntegration({
                          shiprocketMode: 'own',
                          ownShiprocketEmail: ownSrEmail,
                          ownShiprocketPassword: ownSrPass,
                        })
                      }
                      className="sm:col-span-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      Save & Activate Own Shiprocket
                    </button>
                  </div>
                </div>

                {/* WhatsApp */}
                <div className="rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Send className="h-4 w-4 text-blue-700" />
                      <h4 className="text-sm font-semibold text-slate-900">WhatsApp Business Cloud API</h4>
                    </div>
                    <span className="text-xs font-medium text-slate-600">
                      ShopCom Access:{' '}
                      <span className={client.allowShopcomWhatsapp ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                        {client.allowShopcomWhatsapp ? 'Allowed' : 'Locked by Admin'}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Active Mode: <span className="font-mono font-semibold text-slate-900">{client.whatsappMode}</span> · ₹{platformSettings.whatsappMessageRateInr.toFixed(2)}/msg from Wallet
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(['disabled', 'shopcom', 'own'] as ApiMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={
                          (m === 'shopcom' && (!client.allowShopcomWhatsapp || isTrial)) ||
                          (m === 'own' && isTrial)
                        }
                        onClick={() => handleUpdateIntegration({ whatsappMode: m })}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          client.whatsappMode === m
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {m === 'disabled' ? 'Disable' : m === 'shopcom' ? 'Use ShopCom WhatsApp' : 'Use Own Meta API'}
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-slate-100 pt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={ownWaId}
                      onChange={(e) => setOwnWaId(e.target.value)}
                      placeholder={client.hasOwnWhatsapp ? 'Phone ID saved' : 'Meta Phone Number ID'}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                    />
                    <input
                      type="password"
                      value={ownWaToken}
                      onChange={(e) => setOwnWaToken(e.target.value)}
                      placeholder="Permanent Access Token"
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                    />
                    <button
                      type="button"
                      disabled={!ownWaId || !ownWaToken || isTrial}
                      onClick={() =>
                        handleUpdateIntegration({
                          whatsappMode: 'own',
                          ownWhatsappPhoneId: ownWaId,
                          ownWhatsappToken: ownWaToken,
                        })
                      }
                      className="sm:col-span-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
                    >
                      Save & Activate Own WhatsApp API
                    </button>
                  </div>
                </div>

                {/* Google Gemini */}
                <div className="rounded-xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-blue-700" />
                      <h4 className="text-sm font-semibold text-slate-900">Google Gemini AI Store Assistant</h4>
                    </div>
                    <span className="text-xs font-medium text-slate-600">
                      ShopCom Access:{' '}
                      <span className={client.allowShopcomGemini ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                        {client.allowShopcomGemini ? 'Allowed' : 'Locked by Admin'}
                      </span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Powers instant product descriptions and SEO metadata inside your Store Catalogue editor.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleUpdateIntegration({ geminiMode: 'disabled' })}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                        client.geminiMode === 'disabled'
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      Disable
                    </button>
                    <button
                      type="button"
                      disabled={!client.allowShopcomGemini}
                      onClick={() => handleUpdateIntegration({ geminiMode: 'shopcom' })}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-40 ${
                        client.geminiMode === 'shopcom'
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      Enable ShopCom Gemini AI
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
