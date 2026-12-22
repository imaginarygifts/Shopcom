import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  ExternalLink,
  Globe,
  LogOut,
  Plus,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type { ClientAccount, Plan, SessionState } from '../types';
import { apiFetch, formatInr } from '../lib/api';

interface CustomerPortalDashboardProps {
  session: SessionState;
  plans: Plan[];
  onBackHome: () => void;
  onCreateNewWebsite: () => void;
  onOpenStorefront: (subdomain: string) => void;
  onOpenWebsiteAdmin: (storeSession: SessionState) => void;
  onSignOut: () => void;
}

export const CustomerPortalDashboard: React.FC<CustomerPortalDashboardProps> = ({
  session,
  plans,
  onBackHome,
  onCreateNewWebsite,
  onOpenStorefront,
  onOpenWebsiteAdmin,
  onSignOut,
}) => {
  const [websites, setWebsites] = useState<ClientAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Upgrade modal
  const [upgradeSite, setUpgradeSite] = useState<ClientAccount | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState('');

  // 3-step password-confirmed delete modal
  const [deleteSite, setDeleteSite] = useState<ClientAccount | null>(null);
  const [deleteStep, setDeleteStep] = useState<1 | 2 | 3>(1);
  const [confirmSubdomain, setConfirmSubdomain] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ websites: ClientAccount[] }>('/api/customer/websites', {}, session.token);
      setWebsites(res.websites || []);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to load your websites.' });
    } finally {
      setLoading(false);
    }
  }, [session.token]);

  useEffect(() => {
    load();
  }, [load]);

  const handleOpenAdmin = async (site: ClientAccount) => {
    setBusyId(site.id);
    setNotice(null);
    try {
      const storeSession = await apiFetch<SessionState>(
        `/api/customer/websites/${encodeURIComponent(site.id)}/open-admin`,
        { method: 'POST' },
        session.token
      );
      onOpenWebsiteAdmin(storeSession);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Unable to open website admin.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpgradePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeSite || !selectedPlanId) return;
    setBusyId(upgradeSite.id);
    setNotice(null);
    try {
      await apiFetch(
        `/api/customer/websites/${encodeURIComponent(upgradeSite.id)}/upgrade`,
        {
          method: 'POST',
          body: JSON.stringify({ planId: selectedPlanId }),
        },
        session.token
      );
      setUpgradeSite(null);
      setNotice({ type: 'ok', text: `Plan updated for ${upgradeSite.subdomain}.shopcom.in.` });
      await load();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Upgrade failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const openDeleteFlow = (site: ClientAccount) => {
    setDeleteSite(site);
    setDeleteStep(1);
    setConfirmSubdomain('');
    setConfirmPassword('');
    setDeleteError('');
  };

  const handleFinalDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteSite) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await apiFetch(
        `/api/customer/websites/${encodeURIComponent(deleteSite.id)}`,
        {
          method: 'DELETE',
          body: JSON.stringify({
            confirmStep: 3,
            confirmSubdomain,
            password: confirmPassword,
          }),
        },
        session.token
      );
      const removed = deleteSite.subdomain;
      setDeleteSite(null);
      setNotice({ type: 'ok', text: `Website ${removed}.shopcom.in has been permanently deleted.` });
      await load();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Deletion failed.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onBackHome}
              className="font-display text-lg font-bold text-slate-900 hover:text-blue-700 cursor-pointer"
            >
              ShopCom
            </button>
            <span className="hidden sm:inline text-xs text-slate-400">|</span>
            <span className="hidden sm:inline text-xs font-medium text-slate-600">My Websites Dashboard</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden md:inline text-xs text-slate-500">{session.email || session.displayName}</span>
            <button
              type="button"
              onClick={onBackHome}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-blue-700">Customer Dashboard</p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Welcome, {session.displayName}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage all websites you created on ShopCom, upgrade plans, open each website&apos;s admin panel, or delete a site securely.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNewWebsite}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create New Website
          </button>
        </div>

        {notice && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs font-medium ${
              notice.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {notice.text}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Loading your websites...
          </div>
        ) : websites.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <Globe className="mx-auto h-10 w-10 text-slate-300" />
            <h2 className="mt-4 font-display text-lg font-bold text-slate-900">No websites created yet</h2>
            <p className="mt-1 text-sm text-slate-600">
              Pick a website product and launch on your own <span className="font-mono">yourbrand.shopcom.in</span> subdomain.
            </p>
            <button
              type="button"
              onClick={onCreateNewWebsite}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create Your First Website
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {websites.map((site) => (
              <div
                key={site.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {site.logoUrl ? (
                        <img
                          src={site.logoUrl}
                          alt={site.businessName}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-xl border border-slate-200 bg-white object-contain p-1 shrink-0"
                        />
                      ) : (
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700 font-bold shrink-0">
                          {site.businessName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-lg font-bold text-slate-900">{site.businessName}</h3>
                        <p className="truncate font-mono text-xs text-blue-700">
                          {site.subdomain}.shopcom.in
                          {site.customDomain ? ` · ${site.customDomain}` : ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize shrink-0 ${
                        site.billingStatus === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : site.billingStatus === 'trial'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                      }`}
                    >
                      {site.billingStatus}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                    <div>
                      <p className="text-slate-500">Current Plan</p>
                      <p className="mt-0.5 font-semibold text-slate-900">{site.planName || site.planId}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">
                        {site.billingStatus === 'trial' ? 'Trial Ends' : 'Renews On'}
                      </p>
                      <p className="mt-0.5 font-mono text-slate-800">
                        {(site.billingStatus === 'trial' ? site.trialEndsAt : site.planRenewsAt)?.slice(0, 10) || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Domain Status</p>
                      <p className="mt-0.5 font-medium capitalize text-slate-800">
                        {site.domainStatus.replace(/_/g, ' ')}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Storage Limit</p>
                      <p className="mt-0.5 font-mono text-slate-800">
                        {(site.storageLimitMb / 1024).toFixed(0)} GB · {site.trafficLimitGb} GB
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={busyId === site.id}
                    onClick={() => handleOpenAdmin(site)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Settings className="h-3.5 w-3.5" />
                    Website Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenStorefront(site.subdomain)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    View Site
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUpgradeSite(site);
                      setSelectedPlanId(site.planId);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    Upgrade Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => openDeleteFlow(site)}
                    className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Upgrade Plan Modal */}
      {upgradeSite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleUpgradePlan}
            className="relative w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setUpgradeSite(null)}
              className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <div>
              <p className="text-xs font-semibold text-blue-700">Upgrade / Activate Plan</p>
              <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
                {upgradeSite.subdomain}.shopcom.in
              </h2>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {plans.map((p) => (
                <label
                  key={p.id}
                  className={`flex items-start justify-between gap-3 rounded-xl border p-3 cursor-pointer ${
                    selectedPlanId === p.id ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="upgradePlan"
                      checked={selectedPlanId === p.id}
                      onChange={() => setSelectedPlanId(p.id)}
                      className="mt-1"
                    />
                    <div>
                      <p className="text-xs font-bold text-slate-900">{p.name}</p>
                      <p className="text-[11px] text-slate-600">
                        {(p.storageLimitMb / 1024).toFixed(0)} GB storage · {p.trafficLimitGb} GB traffic
                      </p>
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs shrink-0">
                    <p className="font-bold text-slate-900">{formatInr(p.firstYearPrice)}</p>
                    <p className="text-[10px] text-slate-500">Renew {formatInr(p.renewalPrice)}/yr</p>
                  </div>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUpgradeSite(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === upgradeSite.id}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {busyId === upgradeSite.id ? 'Updating...' : 'Activate Selected Plan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3-Step Password-Confirmed Website Deletion Modal */}
      {deleteSite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
          <div className="relative w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl space-y-4">
            <button
              type="button"
              onClick={() => setDeleteSite(null)}
              className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2.5 text-red-700">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <p className="text-xs font-bold uppercase tracking-wider">
                Confirmation Step {deleteStep} of 3
              </p>
            </div>

            {deleteStep === 1 && (
              <>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Delete {deleteSite.subdomain}.shopcom.in?
                </h3>
                <p className="text-sm text-slate-600">
                  You are starting permanent deletion for <strong>{deleteSite.businessName}</strong>. Are you sure you want to continue?
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteSite(null)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Keep Website
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteStep(2)}
                    className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                  >
                    Yes, Continue (1/3)
                  </button>
                </div>
              </>
            )}

            {deleteStep === 2 && (
              <>
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Permanent Data Removal Warning
                </h3>
                <p className="text-sm text-slate-600">
                  This action cannot be undone. All products, categories, homepage sections, coupons, reviews, orders, accounting records, and domain links for{' '}
                  <span className="font-mono font-semibold text-slate-900">{deleteSite.subdomain}.shopcom.in</span> will be permanently erased.
                </p>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setDeleteSite(null)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteStep(3)}
                    className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                  >
                    I Understand, Final Step (2/3)
                  </button>
                </div>
              </>
            )}

            {deleteStep === 3 && (
              <form onSubmit={handleFinalDelete} className="space-y-4">
                <h3 className="font-display text-xl font-bold text-slate-900">
                  Final Verification with Password
                </h3>
                <p className="text-xs text-slate-600">
                  Type <span className="font-mono font-bold text-slate-900">{deleteSite.subdomain}</span> and enter your ShopCom account password to permanently delete this website.
                </p>
                {deleteError && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {deleteError}
                  </p>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700">Type subdomain name</label>
                  <input
                    type="text"
                    required
                    value={confirmSubdomain}
                    onChange={(e) => setConfirmSubdomain(e.target.value)}
                    placeholder={deleteSite.subdomain}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-red-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Your ShopCom Account Password</label>
                  <input
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Enter account password"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-600 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDeleteSite(null)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={deleting || confirmSubdomain.trim().toLowerCase() !== deleteSite.subdomain}
                    className="rounded-lg bg-red-700 px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                  >
                    {deleting ? 'Deleting...' : 'Permanently Delete (3/3)'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
