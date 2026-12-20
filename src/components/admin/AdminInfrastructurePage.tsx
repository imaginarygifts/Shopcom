import React, { useState } from 'react';
import { Check, Copy, Globe, Server } from 'lucide-react';
import type { ClientAccount, PlatformSettings, ProductCategory, TemplateSlot } from '../../types';
import { apiFetch } from '../../lib/api';

interface AdminInfrastructurePageProps {
  token: string;
  clients: ClientAccount[];
  templateSlots: TemplateSlot[];
  settings: PlatformSettings;
  onRefresh: () => Promise<void>;
  onNotice: (n: { type: 'ok' | 'err'; text: string }) => void;
}

export const AdminInfrastructurePage: React.FC<AdminInfrastructurePageProps> = ({
  token,
  clients,
  templateSlots,
  settings,
  onRefresh,
  onNotice,
}) => {
  const [slotName, setSlotName] = useState('');
  const [slotCat, setSlotCat] = useState<ProductCategory>('ecommerce_full');
  const [slotVersion, setSlotVersion] = useState('v1.0');
  const [slotRoute, setSlotRoute] = useState('');
  const [slotDesc, setSlotDesc] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [siteJson, setSiteJson] = useState<string | null>(null);
  const [healthResult, setHealthResult] = useState<string | null>(null);

  const handleCopy = (label: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(label);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        '/api/owner/template-slots',
        {
          method: 'POST',
          body: JSON.stringify({
            name: slotName,
            category: slotCat,
            version: slotVersion,
            routePrefix: slotRoute,
            description: slotDesc,
            status: 'awaiting_code',
          }),
        },
        token
      );
      setSlotName('');
      setSlotRoute('');
      setSlotDesc('');
      onNotice({ type: 'ok', text: 'Template slot registered on ShopCom server.' });
      await onRefresh();
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create slot.' });
    }
  };

  const handleToggleSlotStatus = async (slot: TemplateSlot) => {
    const nextStatus = slot.status === 'awaiting_code' ? 'ready' : 'awaiting_code';
    await apiFetch(
      `/api/owner/template-slots/${slot.id}`,
      { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) },
      token
    );
    await onRefresh();
  };

  const handleVerifyDomain = async (client: ClientAccount) => {
    const next = client.domainStatus === 'verified' ? 'pending_dns' : 'verified';
    await apiFetch(
      `/api/owner/clients/${client.id}`,
      { method: 'PATCH', body: JSON.stringify({ domainStatus: next }) },
      token
    );
    onNotice({ type: 'ok', text: `Domain status for ${client.businessName} updated to ${next}.` });
    await onRefresh();
  };

  const handleTestSite = async (subdomain: string) => {
    try {
      const res = await apiFetch<unknown>(`/api/sites/${subdomain}`);
      setSiteJson(JSON.stringify(res, null, 2));
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to fetch tenant site.' });
    }
  };

  const handleTestHealth = async () => {
    try {
      const res = await apiFetch<unknown>('/api/health');
      setHealthResult(JSON.stringify(res));
    } catch (err) {
      onNotice({ type: 'err', text: err instanceof Error ? err.message : 'Health check failed.' });
    }
  };

  const envVarsList = [
    'OWNER_ADMIN_PASSCODE',
    'SESSION_SECRET',
    'GEMINI_API_KEY',
    'RAZORPAY_KEY_ID',
    'RAZORPAY_KEY_SECRET',
    'SHIPROCKET_EMAIL',
    'SHIPROCKET_PASSWORD',
    'WHATSAPP_PHONE_NUMBER_ID',
    'WHATSAPP_ACCESS_TOKEN',
  ];

  return (
    <div className="space-y-6">
      {/* GitHub & Cloudflare Deployment Readiness */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              GitHub & Cloudflare Deployment Hub
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Single-server deployment reference for linking your GitHub repository and Cloudflare DNS / Tunnel routing.
            </p>
          </div>
          <button
            type="button"
            onClick={handleTestHealth}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Server className="h-3.5 w-3.5" />
            Check /api/health
          </button>
        </div>

        {healthResult && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 font-mono text-xs text-emerald-900">
            GET /api/health → {healthResult}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
          <div className="rounded-lg border border-slate-200 p-4 space-y-2">
            <p className="font-semibold text-slate-900">01. Cloudflare Worker & D1 Commands</p>
            <div className="space-y-1.5 font-mono text-[11px] text-slate-700">
              <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded">
                <span>npx wrangler d1 migrations apply shopcom-db --remote</span>
                <button type="button" onClick={() => handleCopy('d1', 'npx wrangler d1 migrations apply shopcom-db --remote')} className="text-blue-700 cursor-pointer shrink-0 ml-2">
                  {copiedKey === 'd1' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded">
                <span>npm run build && npx wrangler deploy</span>
                <button type="button" onClick={() => handleCopy('deploy', 'npm run build && npx wrangler deploy')} className="text-blue-700 cursor-pointer shrink-0 ml-2">
                  {copiedKey === 'deploy' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
              <p className="text-slate-500 font-sans pt-1">
                Entrypoint: <span className="font-mono">worker.ts</span> · Config: <span className="font-mono">wrangler.jsonc</span> · Schema: <span className="font-mono">migrations/0001_init.sql</span>. Local Node dev uses <span className="font-mono">.data/shopcom.db</span>.
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4 space-y-2">
            <p className="font-semibold text-slate-900">02. Cloudflare Bindings & Wildcard DNS</p>
            <ul className="space-y-1 text-slate-600">
              <li>D1 Binding: <span className="font-mono text-slate-900">DB</span> → database <span className="font-mono text-slate-900">shopcom-db</span> (paste your D1 ID into <span className="font-mono">wrangler.jsonc</span>)</li>
              <li>R2 Binding: <span className="font-mono text-slate-900">ASSETS</span> → bucket <span className="font-mono text-slate-900">shopcom-assets</span></li>
              <li>Routes: <span className="font-mono text-slate-900">shopcom.in/*</span> &amp; <span className="font-mono text-slate-900">*.shopcom.in/*</span> (SSL Full Strict)</li>
              <li>Admin Route: <span className="font-mono text-blue-700">/admin</span> (guard optionally with Cloudflare Zero Trust Access)</li>
            </ul>
          </div>

          <div className="rounded-lg border border-slate-200 p-4 space-y-2">
            <p className="font-semibold text-slate-900">03. Environment Secrets Checklist</p>
            <div className="flex flex-wrap gap-1.5 font-mono text-[11px] text-slate-700">
              {envVarsList.map((v) => (
                <span key={v} className="rounded bg-slate-100 px-1.5 py-0.5">
                  {v}
                </span>
              ))}
            </div>
            <p className="text-slate-500 pt-1">
              Live keys: Gemini ({settings.geminiConfigured ? 'Set' : 'Pending'}) · Razorpay ({settings.razorpayConfigured ? 'Set' : 'Sandbox'}) · WhatsApp ({settings.whatsappApiConfigured ? 'Set' : 'Test OTP'})
            </p>
          </div>
        </div>
      </div>

      {/* Domain & Subdomain Routing Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 text-blue-700" />
          <h3 className="font-display text-base font-bold text-slate-900">
            Cloudflare Subdomain & Custom Domain Mapping
          </h3>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Business</th>
                <th className="py-2 pr-4 font-medium">ShopCom Subdomain</th>
                <th className="py-2 pr-4 font-medium">Custom Domain</th>
                <th className="py-2 pr-4 font-medium">DNS Status</th>
                <th className="py-2 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clients.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 pr-4 font-semibold text-slate-900">{c.businessName}</td>
                  <td className="py-3 pr-4 font-mono text-blue-700">{c.subdomain}.shopcom.in</td>
                  <td className="py-3 pr-4 font-mono text-slate-700">{c.customDomain || '—'}</td>
                  <td className="py-3 pr-4 font-mono text-slate-600">{c.domainStatus}</td>
                  <td className="py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => handleTestSite(c.subdomain)}
                      className="rounded border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Test /api/sites/{c.subdomain}
                    </button>
                    {c.customDomain && (
                      <button
                        type="button"
                        onClick={() => handleVerifyDomain(c)}
                        className="rounded bg-slate-900 px-2.5 py-1 font-semibold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        {c.domainStatus === 'verified' ? 'Mark Pending' : 'Verify DNS'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {siteJson && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-950 p-4 text-xs text-slate-100">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="font-mono">Single-Server Tenant Payload</span>
              <button type="button" onClick={() => setSiteJson(null)} className="text-slate-400 hover:text-white cursor-pointer">
                Close
              </button>
            </div>
            <pre className="mt-2 max-h-56 overflow-auto font-mono text-[11px]">{siteJson}</pre>
          </div>
        )}
      </div>

      {/* Single-Server Template Registry */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            Single-Server Template Slots (Link Website Codes Later)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Reserve and manage template slots that bind client businesses to your future website templates on this single server.
          </p>
        </div>

        <form onSubmit={handleCreateSlot} className="grid grid-cols-1 gap-3 sm:grid-cols-5 border-b border-slate-200 pb-5">
          <input
            type="text"
            required
            value={slotName}
            onChange={(e) => setSlotName(e.target.value)}
            placeholder="Template Slot Name"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={slotCat}
            onChange={(e) => setSlotCat(e.target.value as ProductCategory)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ecommerce_catalogue">Simple Catalogue</option>
            <option value="ecommerce_full">Full E-Commerce</option>
            <option value="booking">Appointment Booking</option>
            <option value="portfolio">Portfolio Site</option>
            <option value="restaurant">Restaurant Order Management</option>
          </select>
          <input
            type="text"
            value={slotRoute}
            onChange={(e) => setSlotRoute(e.target.value)}
            placeholder="/site/t-custom-01"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
          />
          <input
            type="text"
            value={slotDesc}
            onChange={(e) => setSlotDesc(e.target.value)}
            placeholder="Description"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={slotVersion}
              onChange={(e) => setSlotVersion(e.target.value)}
              className="w-16 rounded-lg border border-slate-300 px-2 py-2 text-sm font-mono"
            />
            <button
              type="submit"
              className="flex-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              Add Slot
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {templateSlots.map((slot) => (
            <div key={slot.id} className="rounded-lg border border-slate-200 p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">{slot.name}</span>
                  <span
                    className={`font-mono text-xs font-semibold ${
                      slot.status === 'ready' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {slot.status}
                  </span>
                </div>
                <p className="mt-1 font-mono text-xs text-blue-700">
                  {slot.routePrefix} · {slot.version} · {slot.category}
                </p>
                <p className="mt-1 text-xs text-slate-600">{slot.description}</p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => handleToggleSlotStatus(slot)}
                  className="rounded border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Mark as {slot.status === 'awaiting_code' ? 'Ready' : 'Awaiting Code'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
