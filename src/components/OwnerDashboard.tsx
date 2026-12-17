import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  FileText,
  Globe,
  KeyRound,
  Layers,
  LayoutDashboard,
  MessageSquare,
  Package,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  ClientAccount,
  ClientOrder,
  Enquiry,
  Milestone,
  Offer,
  Plan,
  PlatformSettings,
  ProductCategory,
  TemplateSlot,
  WalletTransaction,
} from '../types';
import { apiFetch, formatInr } from '../lib/api';
import { AdminInfrastructurePage } from './admin/AdminInfrastructurePage';

export type AdminPageKey =
  | 'overview'
  | 'users'
  | 'disbursements'
  | 'plans'
  | 'orders'
  | 'enquiries'
  | 'templates'
  | 'settings';

interface OwnerDashboardProps {
  token: string;
  activePage: AdminPageKey;
  onChangePage: (page: AdminPageKey) => void;
  onInspectClient: (clientId: string) => void;
  onExitToSite: () => void;
  onLogout: () => void;
}

interface OwnerPayload {
  clients: ClientAccount[];
  plans: Plan[];
  offers: Offer[];
  transactions: WalletTransaction[];
  orders: ClientOrder[];
  enquiries: Enquiry[];
  milestones: Milestone[];
  templateSlots: TemplateSlot[];
  settings: PlatformSettings;
}

const PAGE_TITLES: Record<AdminPageKey, string> = {
  overview: 'Executive Overview',
  users: 'Clients, Users & API Governance',
  disbursements: 'Disbursements, Wallets & Payouts',
  plans: 'Products, Plans & Offers',
  orders: 'Orders & Project Milestones',
  enquiries: 'Enquiries & Lead CRM',
  templates: 'Templates, Domains & Cloudflare',
  settings: 'Platform Fees & Admin Security',
};

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({
  token,
  activePage,
  onChangePage,
  onInspectClient,
  onExitToSite,
  onLogout,
}) => {
  const [data, setData] = useState<OwnerPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [aiInsights, setAiInsights] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState<'all' | 'active' | 'trial' | 'suspended'>('all');
  const [txFilter, setTxFilter] = useState<string>('all');
  const [enqFilter, setEnqFilter] = useState<'all' | 'new' | 'contacted' | 'closed'>('all');

  // Create new user/client form
  const [newBiz, setNewBiz] = useState('');
  const [newOwner, setNewOwner] = useState('');
  const [newUser, setNewUser] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newPlanId, setNewPlanId] = useState('plan_ecom_full');
  const [newStatus, setNewStatus] = useState<'active' | 'trial'>('active');

  // Inline password reset / quota edit
  const [resetPassClientId, setResetPassClientId] = useState<string | null>(null);
  const [resetPassValue, setResetPassValue] = useState('');
  const [quotaClientId, setQuotaClientId] = useState<string | null>(null);
  const [quotaStorage, setQuotaStorage] = useState('');
  const [quotaTraffic, setQuotaTraffic] = useState('');

  // New plan form
  const [planName, setPlanName] = useState('');
  const [planCategory, setPlanCategory] = useState<ProductCategory>('ecommerce_full');
  const [planYr1, setPlanYr1] = useState('15000');
  const [planRenew, setPlanRenew] = useState('3000');
  const [planStorageMb, setPlanStorageMb] = useState('10240');
  const [planTrafficGb, setPlanTrafficGb] = useState('250');

  // New offer form
  const [offerCode, setOfferCode] = useState('');
  const [offerTitle, setOfferTitle] = useState('');
  const [offerType, setOfferType] = useState<'percent' | 'flat'>('percent');
  const [offerVal, setOfferVal] = useState('10');

  // Milestone form
  const [msClientId, setMsClientId] = useState('');
  const [msTitle, setMsTitle] = useState('');
  const [msPhase, setMsPhase] = useState('Setup');
  const [msNotes, setMsNotes] = useState('');

  // Fee settings & passcode change
  const [feeRzp, setFeeRzp] = useState('2.5');
  const [feeSr, setFeeSr] = useState('5');
  const [feeWa, setFeeWa] = useState('0.85');
  const [newAdminPasscode, setNewAdminPasscode] = useState('');

  // Manual wallet adjustment
  const [adjClientId, setAdjClientId] = useState('');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDir, setAdjDir] = useState<'credit' | 'debit'>('credit');
  const [adjDesc, setAdjDesc] = useState('');

  const loadOwner = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<OwnerPayload>('/api/owner/overview', {}, token);
      setData(res);
      setFeeRzp(String(res.settings.razorpayPlatformFeePercent));
      setFeeSr(String(res.settings.shiprocketMarkupPercent));
      setFeeWa(String(res.settings.whatsappMessageRateInr));
      if (!msClientId && res.clients[0]) setMsClientId(res.clients[0].id);
      if (!adjClientId && res.clients[0]) setAdjClientId(res.clients[0].id);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load admin backend.' });
    } finally {
      setLoading(false);
    }
  }, [token, msClientId, adjClientId]);

  useEffect(() => {
    loadOwner();
  }, [loadOwner]);

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-slate-50 px-6 py-12">
        <div className="mx-auto max-w-7xl space-y-4">
          <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
          <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16 text-center text-sm text-red-700">
        {notice?.text || 'Admin Console unavailable.'}
      </div>
    );
  }

  const { clients, plans, offers, transactions, orders, enquiries, milestones, templateSlots, settings } = data;

  const rzpTxs = transactions.filter((t) => t.txType === 'razorpay_collection');
  const grossRzp = rzpTxs.reduce((s, t) => s + t.grossAmount, 0);
  const feeRzpEarned = rzpTxs.reduce((s, t) => s + t.feeAmount, 0);
  const netDisbursed = rzpTxs.reduce((s, t) => s + t.amount, 0);
  const pendingWithdrawals = transactions.filter((t) => t.txType === 'withdrawal_request' && t.status === 'pending');

  const handleToggleApiAccess = async (
    client: ClientAccount,
    field: 'allowShopcomRazorpay' | 'allowShopcomShiprocket' | 'allowShopcomWhatsapp' | 'allowShopcomGemini'
  ) => {
    try {
      await apiFetch(
        `/api/owner/clients/${client.id}`,
        { method: 'PATCH', body: JSON.stringify({ [field]: !client[field] }) },
        token
      );
      setNotice({
        type: 'ok',
        text: `Updated ${field.replace('allowShopcom', '')} permission for ${client.businessName}.`,
      });
      await loadOwner();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleUpdateClientStatus = async (clientId: string, patch: Record<string, unknown>) => {
    try {
      await apiFetch(`/api/owner/clients/${clientId}`, { method: 'PATCH', body: JSON.stringify(patch) }, token);
      setNotice({ type: 'ok', text: 'Client configuration updated.' });
      await loadOwner();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  };

  const handleResetClientPassword = async (clientId: string) => {
    try {
      await apiFetch(
        `/api/owner/clients/${clientId}/password`,
        { method: 'PATCH', body: JSON.stringify({ password: resetPassValue }) },
        token
      );
      setResetPassClientId(null);
      setResetPassValue('');
      setNotice({ type: 'ok', text: 'Client admin password reset.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Password reset failed.' });
    }
  };

  const handleSaveClientQuota = async (clientId: string) => {
    await handleUpdateClientStatus(clientId, {
      storageLimitMb: Number(quotaStorage),
      trafficLimitGb: Number(quotaTraffic),
    });
    setQuotaClientId(null);
  };

  const handleDeleteClient = async (client: ClientAccount) => {
    await apiFetch(`/api/owner/clients/${client.id}`, { method: 'DELETE' }, token);
    setNotice({ type: 'ok', text: `Deleted client ${client.businessName}.` });
    await loadOwner();
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        '/api/owner/clients',
        {
          method: 'POST',
          body: JSON.stringify({
            businessName: newBiz,
            ownerName: newOwner,
            username: newUser,
            email: newEmail,
            phone: newPhone,
            password: newPass,
            planId: newPlanId,
            billingStatus: newStatus,
          }),
        },
        token
      );
      setNewBiz('');
      setNewOwner('');
      setNewUser('');
      setNewEmail('');
      setNewPhone('');
      setNewPass('');
      setNotice({ type: 'ok', text: 'New client user created and provisioned.' });
      await loadOwner();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'User creation failed.' });
    }
  };

  const handleWithdrawalAction = async (txId: string, action: 'approve' | 'reject') => {
    await apiFetch(`/api/owner/withdrawals/${txId}`, { method: 'PATCH', body: JSON.stringify({ action }) }, token);
    setNotice({
      type: 'ok',
      text: action === 'approve' ? 'Payout approved and marked paid.' : 'Withdrawal rejected and refunded to wallet.',
    });
    await loadOwner();
  };

  const handleWalletAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        `/api/owner/clients/${adjClientId}/wallet-adjust`,
        {
          method: 'POST',
          body: JSON.stringify({ amount: Number(adjAmount), direction: adjDir, description: adjDesc }),
        },
        token
      );
      setAdjAmount('');
      setAdjDesc('');
      setNotice({ type: 'ok', text: 'Client wallet adjusted.' });
      await loadOwner();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Adjustment failed.' });
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(
      '/api/owner/plans',
      {
        method: 'POST',
        body: JSON.stringify({
          name: planName,
          category: planCategory,
          firstYearPrice: Number(planYr1),
          renewalPrice: Number(planRenew),
          storageLimitMb: Number(planStorageMb),
          trafficLimitGb: Number(planTrafficGb),
        }),
      },
      token
    );
    setPlanName('');
    setNotice({ type: 'ok', text: 'Website plan saved.' });
    await loadOwner();
  };

  const handleTogglePlanActive = async (plan: Plan) => {
    await apiFetch(
      `/api/owner/plans/${plan.id}`,
      { method: 'PATCH', body: JSON.stringify({ isActive: !plan.isActive }) },
      token
    );
    await loadOwner();
  };

  const handleDeletePlan = async (planId: string) => {
    await apiFetch(`/api/owner/plans/${planId}`, { method: 'DELETE' }, token);
    setNotice({ type: 'ok', text: 'Plan deleted.' });
    await loadOwner();
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(
      '/api/owner/offers',
      {
        method: 'POST',
        body: JSON.stringify({
          code: offerCode,
          title: offerTitle,
          discountType: offerType,
          discountValue: Number(offerVal),
        }),
      },
      token
    );
    setOfferCode('');
    setOfferTitle('');
    setNotice({ type: 'ok', text: 'Offer published.' });
    await loadOwner();
  };

  const handleToggleOffer = async (offer: Offer) => {
    await apiFetch(
      `/api/owner/offers/${offer.id}`,
      { method: 'PATCH', body: JSON.stringify({ isActive: !offer.isActive }) },
      token
    );
    await loadOwner();
  };

  const handleDeleteOffer = async (offerId: string) => {
    await apiFetch(`/api/owner/offers/${offerId}`, { method: 'DELETE' }, token);
    await loadOwner();
  };

  const handleUpdateOrderStatus = async (orderId: string, shippingStatus: string) => {
    await apiFetch(
      `/api/owner/orders/${orderId}`,
      { method: 'PATCH', body: JSON.stringify({ shippingStatus }) },
      token
    );
    setNotice({ type: 'ok', text: 'Order shipping status updated.' });
    await loadOwner();
  };

  const handleCreateMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(
      '/api/owner/milestones',
      {
        method: 'POST',
        body: JSON.stringify({ clientId: msClientId, title: msTitle, phase: msPhase, notes: msNotes }),
      },
      token
    );
    setMsTitle('');
    setMsNotes('');
    setNotice({ type: 'ok', text: 'Milestone added to client tracker.' });
    await loadOwner();
  };

  const handleUpdateMilestone = async (msId: string, status: string) => {
    await apiFetch(`/api/owner/milestones/${msId}`, { method: 'PATCH', body: JSON.stringify({ status }) }, token);
    await loadOwner();
  };

  const handleDeleteMilestone = async (msId: string) => {
    await apiFetch(`/api/owner/milestones/${msId}`, { method: 'DELETE' }, token);
    await loadOwner();
  };

  const handleEnquiryStatus = async (enqId: string, status: string) => {
    await apiFetch(`/api/owner/enquiries/${enqId}`, { method: 'PATCH', body: JSON.stringify({ status }) }, token);
    await loadOwner();
  };

  const handleDeleteEnquiry = async (enqId: string) => {
    await apiFetch(`/api/owner/enquiries/${enqId}`, { method: 'DELETE' }, token);
    await loadOwner();
  };

  const handleSaveFeeSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(
      '/api/owner/settings',
      {
        method: 'PATCH',
        body: JSON.stringify({
          razorpayPlatformFeePercent: Number(feeRzp),
          shiprocketMarkupPercent: Number(feeSr),
          whatsappMessageRateInr: Number(feeWa),
        }),
      },
      token
    );
    setNotice({ type: 'ok', text: 'Platform fee rates saved.' });
    await loadOwner();
  };

  const handleChangeAdminPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        '/api/owner/change-passcode',
        { method: 'POST', body: JSON.stringify({ newPasscode: newAdminPasscode }) },
        token
      );
      setNewAdminPasscode('');
      setNotice({ type: 'ok', text: 'Owner Admin passcode rotated successfully.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to update passcode.' });
    }
  };

  const handleGenerateInsights = async () => {
    setAiLoading(true);
    try {
      const res = await apiFetch<{ insights: string }>('/api/owner/gemini/insights', { method: 'POST' }, token);
      setAiInsights(res.insights);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Gemini briefing failed.' });
    } finally {
      setAiLoading(false);
    }
  };

  const filteredClients = clients.filter((c) => {
    const matchesStatus = userStatusFilter === 'all' || c.billingStatus === userStatusFilter;
    const q = userSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      c.businessName.toLowerCase().includes(q) ||
      c.ownerName.toLowerCase().includes(q) ||
      c.subdomain.toLowerCase().includes(q) ||
      c.phone.includes(q);
    return matchesStatus && matchesQuery;
  });

  const filteredTxs = txFilter === 'all' ? transactions : transactions.filter((t) => t.txType === txFilter);
  const filteredEnquiries = enqFilter === 'all' ? enquiries : enquiries.filter((e) => e.status === enqFilter);

  const navItems: Array<{ id: AdminPageKey; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'users', label: 'Clients & Users', icon: <Users className="h-4 w-4" /> },
    { id: 'disbursements', label: 'Disbursements & Wallets', icon: <Coins className="h-4 w-4" /> },
    { id: 'plans', label: 'Plans & Offers', icon: <Layers className="h-4 w-4" /> },
    { id: 'orders', label: 'Orders & Milestones', icon: <Package className="h-4 w-4" /> },
    { id: 'enquiries', label: 'Enquiries CRM', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'templates', label: 'Templates & Cloudflare', icon: <Globe className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings & Security', icon: <Settings className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Dedicated Admin Top Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              ShopCom Admin
            </span>
            <span className="text-slate-300" aria-hidden="true">/</span>
            <span className="text-sm font-medium text-slate-600 truncate">
              {PAGE_TITLES[activePage]}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onExitToSite}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Storefront
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-8 lg:flex-row">
        {/* Admin Sidebar */}
        <aside className="w-full shrink-0 lg:w-64">
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <nav className="space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangePage(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    activePage === item.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>

            <div className="mt-4 border-t border-slate-200 px-2 pt-3 text-[11px] text-slate-500 space-y-1">
              <p>Active Route: <span className="font-mono text-slate-800">/admin{activePage === 'overview' ? '' : `/${activePage}`}</span></p>
              <p>Clients: <span className="font-mono text-slate-800">{clients.length}</span> · Pending Payouts: <span className="font-mono text-slate-800">{pendingWithdrawals.length}</span></p>
            </div>
          </div>
        </aside>

        {/* Main Admin Page Viewport */}
        <main className="min-w-0 flex-1 space-y-6">
          {notice && (
            <div
              className={`flex items-center justify-between rounded-lg border px-4 py-3 text-xs font-medium ${
                notice.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <span>{notice.text}</span>
              <button type="button" onClick={() => setNotice(null)} className="underline cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {/* PAGE 1: OVERVIEW */}
          {activePage === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Clients / 10-Day Trials</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {clients.length} / {clients.filter((c) => c.billingStatus === 'trial').length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Razorpay Gross Collected</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {formatInr(grossRzp)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Platform Fees Earned</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-blue-700 tabular-nums">
                    {formatInr(feeRzpEarned)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs text-slate-500">Net Disbursed to Wallets</p>
                  <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                    {formatInr(netDisbursed)}
                  </p>
                </div>
              </div>

              {/* Gemini Briefing */}
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Gemini AI Executive Operations Briefing
                    </h2>
                    <p className="text-xs text-slate-500">Synthesized summary of clients, trials, and Razorpay/Shiprocket volume.</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateInsights}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {aiLoading ? 'Analyzing...' : 'Generate Executive Briefing'}
                  </button>
                </div>
                {aiInsights && (
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-line">
                    {aiInsights}
                  </div>
                )}
              </div>

              {/* Pending Withdrawals */}
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Pending Bank Withdrawal Requests ({pendingWithdrawals.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => onChangePage('disbursements')}
                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                  >
                    Open Full Disbursements
                  </button>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Client</th>
                        <th className="py-2 pr-4 font-medium">Reference</th>
                        <th className="py-2 pr-4 font-medium">Details</th>
                        <th className="py-2 pr-4 text-right font-medium">Amount</th>
                        <th className="py-2 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pendingWithdrawals.map((w) => (
                        <tr key={w.id}>
                          <td className="py-3 pr-4 font-semibold text-slate-900">{w.clientName}</td>
                          <td className="py-3 pr-4 font-mono text-slate-600">{w.referenceId}</td>
                          <td className="py-3 pr-4 text-slate-600">{w.description}</td>
                          <td className="py-3 pr-4 text-right font-mono font-bold tabular-nums">
                            {formatInr(w.amount)}
                          </td>
                          <td className="py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => handleWithdrawalAction(w.id, 'approve')}
                              className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleWithdrawalAction(w.id, 'reject')}
                              className="inline-flex items-center gap-1 rounded border border-red-300 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                            >
                              <XCircle className="h-3 w-3" />
                              Reject
                            </button>
                          </td>
                        </tr>
                      ))}
                      {pendingWithdrawals.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-500">
                            No pending withdrawal requests.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PAGE 2: CLIENTS, USERS & API GOVERNANCE */}
          {activePage === 'users' && (
            <div className="space-y-6">
              <form onSubmit={handleCreateUser} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Plus className="h-4 w-4 text-blue-700" />
                  <h2 className="font-display text-base font-bold text-slate-900">Create New User / Client Website</h2>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <input
                    type="text"
                    required
                    value={newBiz}
                    onChange={(e) => setNewBiz(e.target.value)}
                    placeholder="Business Name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={newOwner}
                    onChange={(e) => setNewOwner(e.target.value)}
                    placeholder="Owner Name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={newUser}
                    onChange={(e) => setNewUser(e.target.value)}
                    placeholder="Username"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="tel"
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="WhatsApp Mobile (10 digits)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Email"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder="Password"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={newPlanId}
                    onChange={(e) => setNewPlanId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <select
                      value={newStatus}
                      onChange={(e) => setNewStatus(e.target.value as 'active' | 'trial')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    >
                      <option value="active">Paid Active</option>
                      <option value="trial">10-Day Trial</option>
                    </select>
                    <button
                      type="submit"
                      className="flex-1 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      Create User
                    </button>
                  </div>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Users Directory & ShopCom Managed API Matrix
                    </h2>
                    <p className="text-xs text-slate-500">
                      Disabling a ShopCom API automatically locks it in the client’s dashboard.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search business, phone..."
                        className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs focus:border-blue-700 focus:outline-none"
                      />
                    </div>
                    <select
                      value={userStatusFilter}
                      onChange={(e) => setUserStatusFilter(e.target.value as any)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="all">All Status</option>
                      <option value="active">Active</option>
                      <option value="trial">Trial</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Business & User</th>
                        <th className="py-2 pr-4 font-medium">Plan & Billing</th>
                        <th className="py-2 pr-4 font-medium">Storage & Traffic</th>
                        <th className="py-2 pr-4 font-medium">ShopCom API Permissions</th>
                        <th className="py-2 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredClients.map((c) => (
                        <tr key={c.id}>
                          <td className="py-3.5 pr-4">
                            <p className="font-semibold text-slate-900">{c.businessName}</p>
                            <p className="text-[11px] text-slate-600">{c.ownerName} · @{c.username}</p>
                            <p className="font-mono text-[11px] text-blue-700">
                              {c.subdomain}.shopcom.in · +91 {c.phone}
                            </p>
                          </td>
                          <td className="py-3.5 pr-4 space-y-1">
                            <select
                              value={c.planId}
                              onChange={(e) => handleUpdateClientStatus(c.id, { planId: e.target.value })}
                              className="block rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                            >
                              {plans.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                            </select>
                            <select
                              value={c.billingStatus}
                              onChange={(e) => handleUpdateClientStatus(c.id, { billingStatus: e.target.value })}
                              className="block rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                            >
                              <option value="active">Active</option>
                              <option value="trial">Trial</option>
                              <option value="expired">Expired</option>
                              <option value="suspended">Suspended</option>
                            </select>
                          </td>
                          <td className="py-3.5 pr-4 font-mono text-[11px] tabular-nums">
                            {quotaClientId === c.id ? (
                              <div className="space-y-1">
                                <input
                                  type="number"
                                  value={quotaStorage}
                                  onChange={(e) => setQuotaStorage(e.target.value)}
                                  className="w-20 rounded border border-slate-300 px-1.5 py-0.5"
                                  placeholder="MB"
                                />
                                <input
                                  type="number"
                                  value={quotaTraffic}
                                  onChange={(e) => setQuotaTraffic(e.target.value)}
                                  className="w-20 rounded border border-slate-300 px-1.5 py-0.5"
                                  placeholder="GB"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveClientQuota(c.id)}
                                  className="block text-blue-700 font-semibold underline cursor-pointer"
                                >
                                  Save Quota
                                </button>
                              </div>
                            ) : (
                              <div>
                                <p>{c.storageUsedMb}/{c.storageLimitMb} MB</p>
                                <p>{c.trafficUsedGb}/{c.trafficLimitGb} GB</p>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuotaClientId(c.id);
                                    setQuotaStorage(String(c.storageLimitMb));
                                    setQuotaTraffic(String(c.trafficLimitGb));
                                  }}
                                  className="text-blue-700 hover:underline cursor-pointer"
                                >
                                  Edit Limits
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 pr-4">
                            <div className="flex flex-wrap gap-1.5">
                              {(
                                [
                                  ['allowShopcomRazorpay', 'Razorpay', c.allowShopcomRazorpay],
                                  ['allowShopcomShiprocket', 'Shiprocket', c.allowShopcomShiprocket],
                                  ['allowShopcomWhatsapp', 'WhatsApp', c.allowShopcomWhatsapp],
                                  ['allowShopcomGemini', 'Gemini', c.allowShopcomGemini],
                                ] as const
                              ).map(([field, label, enabled]) => (
                                <button
                                  key={field}
                                  type="button"
                                  onClick={() => handleToggleApiAccess(c, field)}
                                  className={`rounded border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                                    enabled
                                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                      : 'border-slate-300 bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {label}: {enabled ? 'ON' : 'OFF'}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 text-right space-y-1.5">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => onInspectClient(c.id)}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                              >
                                Manage Site
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetPassClientId(resetPassClientId === c.id ? null : c.id);
                                  setResetPassValue('');
                                }}
                                title="Reset Password"
                                className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteClient(c)}
                                title="Delete Client"
                                className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {resetPassClientId === c.id && (
                              <div className="flex justify-end gap-1 pt-1">
                                <input
                                  type="password"
                                  value={resetPassValue}
                                  onChange={(e) => setResetPassValue(e.target.value)}
                                  placeholder="New pass (min 6)"
                                  className="w-28 rounded border border-slate-300 px-2 py-1 text-[11px]"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleResetClientPassword(c.id)}
                                  className="rounded bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                                >
                                  Set
                                </button>
                              </div>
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

          {/* PAGE 3: DISBURSEMENTS, WALLETS & PAYOUTS */}
          {activePage === 'disbursements' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      Client Razorpay Disbursement & Wallet Balances
                    </h2>
                    <p className="text-xs text-slate-500">
                      Track funds collected on ShopCom’s Razorpay, fees retained, and bank/UPI payout accounts.
                    </p>
                  </div>
                  <form onSubmit={handleWalletAdjust} className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={adjClientId}
                      onChange={(e) => setAdjClientId(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    >
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.businessName}
                        </option>
                      ))}
                    </select>
                    <select
                      value={adjDir}
                      onChange={(e) => setAdjDir(e.target.value as 'credit' | 'debit')}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    >
                      <option value="credit">Credit (+)</option>
                      <option value="debit">Debit (-)</option>
                    </select>
                    <input
                      type="number"
                      required
                      value={adjAmount}
                      onChange={(e) => setAdjAmount(e.target.value)}
                      placeholder="Amount ₹"
                      className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                    />
                    <input
                      type="text"
                      value={adjDesc}
                      onChange={(e) => setAdjDesc(e.target.value)}
                      placeholder="Reason"
                      className="w-32 rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                    <button type="submit" className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white cursor-pointer">
                      Adjust
                    </button>
                  </form>
                </div>

                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Business</th>
                        <th className="py-2 pr-4 font-medium">Bank / IFSC / UPI</th>
                        <th className="py-2 pr-4 text-right font-medium">RZP Gross</th>
                        <th className="py-2 pr-4 text-right font-medium">Fee Retained</th>
                        <th className="py-2 pr-4 text-right font-medium">Net Disbursed</th>
                        <th className="py-2 text-right font-medium">Wallet Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {clients.map((c) => {
                        const cRzp = rzpTxs.filter((t) => t.clientId === c.id);
                        const cGross = cRzp.reduce((s, t) => s + t.grossAmount, 0);
                        const cFee = cRzp.reduce((s, t) => s + t.feeAmount, 0);
                        const cNet = cRzp.reduce((s, t) => s + t.amount, 0);
                        return (
                          <tr key={c.id}>
                            <td className="py-3 pr-4 font-semibold text-slate-900">{c.businessName}</td>
                            <td className="py-3 pr-4 font-mono text-slate-600">
                              {c.bankAccountNumberMasked || c.upiId || 'Not configured'} {c.bankIfsc ? `(${c.bankIfsc})` : ''}
                            </td>
                            <td className="py-3 pr-4 text-right font-mono tabular-nums">{formatInr(cGross)}</td>
                            <td className="py-3 pr-4 text-right font-mono text-blue-700 tabular-nums">{formatInr(cFee)}</td>
                            <td className="py-3 pr-4 text-right font-mono text-emerald-700 tabular-nums">{formatInr(cNet)}</td>
                            <td className="py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                              {formatInr(c.walletBalance)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    All Platform Wallet Transactions ({filteredTxs.length})
                  </h2>
                  <select
                    value={txFilter}
                    onChange={(e) => setTxFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="all">All Types</option>
                    <option value="razorpay_collection">Razorpay Collections</option>
                    <option value="shiprocket_charge">Shiprocket Deductions</option>
                    <option value="whatsapp_charge">WhatsApp Deductions</option>
                    <option value="wallet_recharge">Wallet Recharges</option>
                    <option value="withdrawal_request">Pending Withdrawals</option>
                    <option value="withdrawal_paid">Completed Payouts</option>
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Client</th>
                        <th className="py-2 pr-4 font-medium">Reference</th>
                        <th className="py-2 pr-4 font-medium">Description</th>
                        <th className="py-2 pr-4 text-right font-medium">Gross</th>
                        <th className="py-2 pr-4 text-right font-medium">Fee</th>
                        <th className="py-2 pr-4 text-right font-medium">Wallet Impact</th>
                        <th className="py-2 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredTxs.map((t) => (
                        <tr key={t.id}>
                          <td className="py-2.5 pr-4 font-semibold text-slate-900">{t.clientName}</td>
                          <td className="py-2.5 pr-4 font-mono text-slate-600">{t.referenceId || t.id}</td>
                          <td className="py-2.5 pr-4 text-slate-700">{t.description}</td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{formatInr(t.grossAmount)}</td>
                          <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                            {t.feeAmount > 0 ? formatInr(t.feeAmount) : '—'}
                          </td>
                          <td
                            className={`py-2.5 pr-4 text-right font-mono font-semibold tabular-nums ${
                              t.direction === 'credit' ? 'text-emerald-700' : 'text-slate-900'
                            }`}
                          >
                            {t.direction === 'credit' ? '+' : '-'}
                            {formatInr(t.amount)}
                          </td>
                          <td className="py-2.5 font-mono text-slate-600">{t.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* PAGE 4: PLANS & OFFERS */}
          {activePage === 'plans' && (
            <div className="space-y-6">
              <form onSubmit={handleCreatePlan} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900">Create ShopCom Website Plan</h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    placeholder="Plan Name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={planCategory}
                    onChange={(e) => setPlanCategory(e.target.value as ProductCategory)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="ecommerce_catalogue">Simple Catalogue</option>
                    <option value="ecommerce_full">Full E-Commerce</option>
                    <option value="booking">Appointment Booking</option>
                    <option value="portfolio">Portfolio Site</option>
                    <option value="restaurant">Restaurant Order Management</option>
                  </select>
                  <input
                    type="number"
                    required
                    value={planYr1}
                    onChange={(e) => setPlanYr1(e.target.value)}
                    placeholder="Year 1 Price (₹)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="number"
                    required
                    value={planRenew}
                    onChange={(e) => setPlanRenew(e.target.value)}
                    placeholder="Renewal Price/yr (₹)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  <input
                    type="number"
                    required
                    value={planStorageMb}
                    onChange={(e) => setPlanStorageMb(e.target.value)}
                    placeholder="Storage Limit (MB)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                  <div className="flex gap-2">
                    <input
                      type="number"
                      required
                      value={planTrafficGb}
                      onChange={(e) => setPlanTrafficGb(e.target.value)}
                      placeholder="Traffic (GB)"
                      className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                    <button
                      type="submit"
                      className="flex-1 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      Save Plan
                    </button>
                  </div>
                </div>
              </form>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="font-display text-base font-bold text-slate-900">Website Products & Pricing Catalog</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Plan</th>
                        <th className="py-2 pr-4 font-medium">Category</th>
                        <th className="py-2 pr-4 text-right font-medium">Year 1</th>
                        <th className="py-2 pr-4 text-right font-medium">Renewal / yr</th>
                        <th className="py-2 pr-4 text-right font-medium">Storage / Traffic</th>
                        <th className="py-2 text-right font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {plans.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 pr-4 font-semibold text-slate-900">{p.name}</td>
                          <td className="py-3 pr-4 font-mono text-slate-600">{p.category}</td>
                          <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums">
                            {formatInr(p.firstYearPrice)}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">{formatInr(p.renewalPrice)}</td>
                          <td className="py-3 pr-4 text-right font-mono tabular-nums">
                            {p.storageLimitMb} MB · {p.trafficLimitGb} GB
                          </td>
                          <td className="py-3 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => handleTogglePlanActive(p)}
                              className="rounded border border-slate-300 px-2 py-1 font-medium text-slate-700 cursor-pointer"
                            >
                              {p.isActive ? 'Active' : 'Hidden'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePlan(p.id)}
                              className="text-red-600 hover:text-red-800 cursor-pointer"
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
                <h2 className="font-display text-base font-bold text-slate-900">Promotional Offers & Coupon Codes</h2>
                <form onSubmit={handleCreateOffer} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                  <input
                    type="text"
                    required
                    value={offerCode}
                    onChange={(e) => setOfferCode(e.target.value)}
                    placeholder="Code (FESTIVE20)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase"
                  />
                  <input
                    type="text"
                    required
                    value={offerTitle}
                    onChange={(e) => setOfferTitle(e.target.value)}
                    placeholder="Offer Title"
                    className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    value={offerType}
                    onChange={(e) => setOfferType(e.target.value as 'percent' | 'flat')}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="percent">% Off</option>
                    <option value="flat">Flat ₹ Off</option>
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      required
                      value={offerVal}
                      onChange={(e) => setOfferVal(e.target.value)}
                      className="w-20 rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-mono"
                    />
                    <button
                      type="submit"
                      className="flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </form>
                <div className="divide-y divide-slate-100 border-t border-slate-200 text-xs">
                  {offers.map((o) => (
                    <div key={o.id} className="flex items-center justify-between gap-4 py-2.5">
                      <div>
                        <span className="font-mono font-bold text-blue-700">{o.code}</span>
                        <span className="ml-3 text-slate-700">{o.title}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-slate-500">{o.validUntil}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleOffer(o)}
                          className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                        >
                          {o.isActive ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOffer(o.id)}
                          className="text-red-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* PAGE 5: ORDERS & MILESTONES */}
          {activePage === 'orders' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Cross-Tenant Client Orders ({orders.length})
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Order</th>
                        <th className="py-2 pr-4 font-medium">Client Store</th>
                        <th className="py-2 pr-4 font-medium">Customer</th>
                        <th className="py-2 pr-4 text-right font-medium">Total</th>
                        <th className="py-2 pr-4 font-medium">Payment / AWB</th>
                        <th className="py-2 text-right font-medium">Shipping Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-3 pr-4 font-mono font-semibold">{o.orderNumber}</td>
                          <td className="py-3 pr-4 font-medium text-slate-900">{o.clientName}</td>
                          <td className="py-3 pr-4 text-slate-600">{o.customerName}</td>
                          <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums">
                            {formatInr(o.totalAmount)}
                          </td>
                          <td className="py-3 pr-4 text-slate-600">
                            {o.paymentMethod} · <span className="font-mono">{o.awbNumber || o.shippingMode}</span>
                          </td>
                          <td className="py-3 text-right">
                            <select
                              value={o.shippingStatus}
                              onChange={(e) => handleUpdateOrderStatus(o.id, e.target.value)}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                            >
                              <option value="new">New</option>
                              <option value="dispatched">Dispatched</option>
                              <option value="delivered">Delivered</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-700" />
                  <h2 className="font-display text-base font-bold text-slate-900">Client Project Milestones</h2>
                </div>

                <form onSubmit={handleCreateMilestone} className="grid grid-cols-1 gap-3 sm:grid-cols-4 border-b border-slate-200 pb-5">
                  <select
                    value={msClientId}
                    onChange={(e) => setMsClientId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.businessName}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={msTitle}
                    onChange={(e) => setMsTitle(e.target.value)}
                    placeholder="Milestone Title"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={msPhase}
                    onChange={(e) => setMsPhase(e.target.value)}
                    placeholder="Phase"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
                    Assign Milestone
                  </button>
                </form>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-4 font-medium">Client</th>
                        <th className="py-2 pr-4 font-medium">Milestone</th>
                        <th className="py-2 pr-4 font-medium">Phase</th>
                        <th className="py-2 pr-4 font-medium">Due</th>
                        <th className="py-2 text-right font-medium">Status & Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {milestones.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2.5 pr-4 font-semibold text-slate-900">{m.clientName}</td>
                          <td className="py-2.5 pr-4 text-slate-800">{m.title}</td>
                          <td className="py-2.5 pr-4 text-slate-600">{m.phase}</td>
                          <td className="py-2.5 pr-4 font-mono text-slate-600">{m.dueDate}</td>
                          <td className="py-2.5 text-right space-x-2">
                            <select
                              value={m.status}
                              onChange={(e) => handleUpdateMilestone(m.id, e.target.value)}
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                            >
                              <option value="pending">Pending</option>
                              <option value="in_progress">In Progress</option>
                              <option value="completed">Completed</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => handleDeleteMilestone(m.id)}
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
            </div>
          )}

          {/* PAGE 6: ENQUIRIES & LEAD CRM */}
          {activePage === 'enquiries' && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Enquiries & Lead Pipeline ({filteredEnquiries.length})
                </h2>
                <div className="flex gap-1 rounded-lg bg-slate-100 p-1 text-xs">
                  {(['all', 'new', 'contacted', 'closed'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEnqFilter(st)}
                      className={`rounded-md px-3 py-1 font-medium capitalize cursor-pointer ${
                        enqFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Contact</th>
                      <th className="py-2 pr-4 font-medium">Source</th>
                      <th className="py-2 pr-4 font-medium">Subject & Message</th>
                      <th className="py-2 text-right font-medium">Status & Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEnquiries.map((e) => (
                      <tr key={e.id}>
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-slate-900">{e.name}</p>
                          <p className="font-mono text-slate-600">+91 {e.phone}</p>
                          {e.email && <p className="text-slate-500">{e.email}</p>}
                        </td>
                        <td className="py-3 pr-4 text-slate-600">{e.clientName}</td>
                        <td className="py-3 pr-4 text-slate-700">
                          <p className="font-semibold text-slate-900">{e.subject}</p>
                          <p>{e.message}</p>
                        </td>
                        <td className="py-3 text-right space-x-2">
                          <select
                            value={e.status}
                            onChange={(ev) => handleEnquiryStatus(e.id, ev.target.value)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="new">New</option>
                            <option value="contacted">Contacted</option>
                            <option value="closed">Closed</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDeleteEnquiry(e.id)}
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
          )}

          {/* PAGE 7: TEMPLATES, DOMAINS & CLOUDFLARE */}
          {activePage === 'templates' && (
            <AdminInfrastructurePage
              token={token}
              clients={clients}
              templateSlots={templateSlots}
              settings={settings}
              onRefresh={loadOwner}
              onNotice={setNotice}
            />
          )}

          {/* PAGE 8: SETTINGS & ADMIN SECURITY */}
          {activePage === 'settings' && (
            <div className="space-y-6">
              <form onSubmit={handleSaveFeeSettings} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900">
                  ShopCom Managed API Commission & Wallet Rates
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Razorpay Disbursement Fee (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={feeRzp}
                      onChange={(e) => setFeeRzp(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Shiprocket Handling Markup (%)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={feeSr}
                      onChange={(e) => setFeeSr(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">WhatsApp Rate per Message (₹)</label>
                    <input
                      type="number"
                      step="0.05"
                      value={feeWa}
                      onChange={(e) => setFeeWa(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Save Fee Rates
                </button>
              </form>

              <form onSubmit={handleChangeAdminPasscode} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900">Owner Admin Passcode & Security</h2>
                {settings.ownerPasscodeEnvLocked ? (
                  <p className="text-xs text-slate-600">
                    Your Owner Admin passcode is currently enforced via <span className="font-mono font-semibold">OWNER_ADMIN_PASSCODE</span> in server Secrets. Update it in your Secrets or Cloudflare environment settings.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="flex-1">
                      <label className="block text-xs font-medium text-slate-700">New Owner Admin Passcode</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newAdminPasscode}
                        onChange={(e) => setNewAdminPasscode(e.target.value)}
                        placeholder="Min 6 characters"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
                    >
                      Rotate Owner Passcode
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
