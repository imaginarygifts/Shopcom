import React, { useState } from 'react';
import {
  Check,
  Edit3,
  Film,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { CatalogProduct, Plan, ProductVideo, WebsiteTemplate } from '../types';
import { apiFetch, formatInr } from '../lib/api';

interface AdminProductsManagerProps {
  token: string;
  products: CatalogProduct[];
  plans: Plan[];
  templates: WebsiteTemplate[];
  onReload: () => Promise<void>;
  onNotify: (n: { type: 'ok' | 'err'; text: string }) => void;
}

const emptyProductForm = () => ({
  id: '',
  name: '',
  slug: '',
  category: 'website',
  tagline: '',
  description: '',
  templateId: '',
  isActive: true,
  sortOrder: 0,
  images: [] as string[],
  videos: [] as ProductVideo[],
  features: [] as string[],
});

const emptyPlanForm = (productId = '') => ({
  id: '',
  productId,
  name: '',
  audience: '',
  tagline: '',
  firstYearPrice: '5000',
  renewalPrice: '1000',
  storageLimitMb: '2048',
  trafficLimitGb: '50',
  trialDays: '10',
  featuresText: 'Free *.shopcom.in subdomain\nCustom domain DNS support\nFull Admin Dashboard',
  isActive: true,
});

export const AdminProductsManager: React.FC<AdminProductsManagerProps> = ({
  token,
  products,
  plans,
  templates,
  onReload,
  onNotify,
}) => {
  const [editingProd, setEditingProd] = useState(emptyProductForm());
  const [prodOpen, setProdOpen] = useState(false);
  const [newImgUrl, setNewImgUrl] = useState('');
  const [newFeat, setNewFeat] = useState('');
  const [newVidTitle, setNewVidTitle] = useState('');
  const [newVidUrl, setNewVidUrl] = useState('');
  const [savingProd, setSavingProd] = useState(false);

  const [planOpen, setPlanOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(emptyPlanForm());
  const [savingPlan, setSavingPlan] = useState(false);

  const openNewProduct = () => {
    setEditingProd(emptyProductForm());
    setNewImgUrl('');
    setNewFeat('');
    setNewVidTitle('');
    setNewVidUrl('');
    setProdOpen(true);
  };

  const openEditProduct = (p: CatalogProduct) => {
    setEditingProd({
      id: p.id,
      name: p.name,
      slug: p.slug,
      category: p.category,
      tagline: p.tagline,
      description: p.description,
      templateId: p.templateId || '',
      isActive: p.isActive,
      sortOrder: p.sortOrder,
      images: [...p.images],
      videos: [...p.videos],
      features: [...p.features],
    });
    setNewImgUrl('');
    setNewFeat('');
    setNewVidTitle('');
    setNewVidUrl('');
    setProdOpen(true);
  };

  const handleUploadProductImage = (file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onNotify({ type: 'err', text: 'Upload PNG, JPG, or WebP images only.' });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onNotify({ type: 'err', text: 'Image must be under 2 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') return;
      if (editingProd.id) {
        try {
          await apiFetch(
            `/api/owner/products/${encodeURIComponent(editingProd.id)}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ imageDataUrl: reader.result, images: editingProd.images }),
            },
            token
          );
          await onReload();
          onNotify({ type: 'ok', text: 'Product image uploaded.' });
          setProdOpen(false);
        } catch (err) {
          onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Image upload failed.' });
        }
      } else {
        setEditingProd((prev) => ({ ...prev, images: [...prev.images, reader.result as string] }));
      }
    };
    reader.readAsDataURL(file);
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProd(true);
    try {
      const payload = {
        name: editingProd.name,
        slug: editingProd.slug,
        category: editingProd.category,
        tagline: editingProd.tagline,
        description: editingProd.description,
        templateId: editingProd.templateId || null,
        isActive: editingProd.isActive,
        sortOrder: Number(editingProd.sortOrder || 0),
        images: editingProd.images.filter((u) => !u.startsWith('data:')),
        imageDataUrl: editingProd.images.find((u) => u.startsWith('data:')) || undefined,
        videos: editingProd.videos,
        features: editingProd.features,
      };
      if (editingProd.id) {
        await apiFetch(
          `/api/owner/products/${encodeURIComponent(editingProd.id)}`,
          { method: 'PATCH', body: JSON.stringify(payload) },
          token
        );
        onNotify({ type: 'ok', text: `Updated product "${editingProd.name}".` });
      } else {
        await apiFetch(
          '/api/owner/products',
          { method: 'POST', body: JSON.stringify(payload) },
          token
        );
        onNotify({ type: 'ok', text: `Created product "${editingProd.name}".` });
      }
      setProdOpen(false);
      await onReload();
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Could not save product.' });
    } finally {
      setSavingProd(false);
    }
  };

  const deleteProduct = async (p: CatalogProduct) => {
    try {
      await apiFetch(`/api/owner/products/${encodeURIComponent(p.id)}`, { method: 'DELETE' }, token);
      onNotify({ type: 'ok', text: `Deleted product "${p.name}".` });
      await onReload();
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const openNewPlan = (productId: string) => {
    setEditingPlan(emptyPlanForm(productId));
    setPlanOpen(true);
  };

  const openEditPlan = (pl: Plan) => {
    setEditingPlan({
      id: pl.id,
      productId: pl.productId || pl.productType,
      name: pl.name,
      audience: pl.audience,
      tagline: pl.tagline,
      firstYearPrice: String(pl.firstYearPrice),
      renewalPrice: String(pl.renewalPrice),
      storageLimitMb: String(pl.storageLimitMb),
      trafficLimitGb: String(pl.trafficLimitGb),
      trialDays: String(pl.trialDays),
      featuresText: pl.features.join('\n'),
      isActive: pl.isActive,
    });
    setPlanOpen(true);
  };

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const payload = {
        id: editingPlan.id || undefined,
        productId: editingPlan.productId,
        name: editingPlan.name,
        audience: editingPlan.audience,
        tagline: editingPlan.tagline,
        firstYearPrice: Number(editingPlan.firstYearPrice || 0),
        renewalPrice: Number(editingPlan.renewalPrice || 0),
        storageLimitMb: Number(editingPlan.storageLimitMb || 1024),
        trafficLimitGb: Number(editingPlan.trafficLimitGb || 25),
        trialDays: Number(editingPlan.trialDays || 10),
        features: editingPlan.featuresText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        isActive: editingPlan.isActive,
      };
      if (editingPlan.id) {
        await apiFetch(
          `/api/owner/plans/${encodeURIComponent(editingPlan.id)}`,
          { method: 'PATCH', body: JSON.stringify(payload) },
          token
        );
        onNotify({ type: 'ok', text: `Updated plan "${editingPlan.name}".` });
      } else {
        await apiFetch('/api/owner/plans', { method: 'POST', body: JSON.stringify(payload) }, token);
        onNotify({ type: 'ok', text: `Created plan "${editingPlan.name}".` });
      }
      setPlanOpen(false);
      await onReload();
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Could not save plan.' });
    } finally {
      setSavingPlan(false);
    }
  };

  const deletePlan = async (pl: Plan) => {
    try {
      await apiFetch(`/api/owner/plans/${encodeURIComponent(pl.id)}`, { method: 'DELETE' }, token);
      onNotify({ type: 'ok', text: `Deleted plan "${pl.name}".` });
      await onReload();
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Website Products &amp; Plans</h2>
          <p className="text-xs text-slate-600">
            Create any product (Catalogue, E-Commerce, Portfolio, Appointment Booking, Restaurant, etc.), add images, 9:16 vertical demo videos, features, plans, and link a Website Template.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewProduct}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add New Product
        </button>
      </div>

      {/* Product Cards */}
      <div className="space-y-5">
        {products.map((prod) => {
          const prodPlans = plans.filter((pl) => (pl.productId || pl.productType) === prod.id);
          return (
            <div key={prod.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-bold text-slate-900">{prod.name}</h3>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600">
                      {prod.slug}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                        prod.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {prod.isActive ? 'Live on Homepage' : 'Hidden'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{prod.tagline || prod.description}</p>
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="h-3.5 w-3.5" /> {prod.images.length} images
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Film className="h-3.5 w-3.5" /> {prod.videos.length} vertical videos
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Check className="h-3.5 w-3.5" /> {prod.features.length} features
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                      <Layers className="h-3.5 w-3.5" />
                      Template: {prod.templateName || 'Not linked'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openNewPlan(prod.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditProduct(prod)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteProduct(prod)}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label="Delete product"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Linked Plans table */}
              {prodPlans.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-slate-100 bg-slate-50">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Plan</th>
                        <th className="px-3 py-2">Year 1</th>
                        <th className="px-3 py-2">Renewal/yr</th>
                        <th className="px-3 py-2">Quota</th>
                        <th className="px-3 py-2">Trial</th>
                        <th className="px-3 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {prodPlans.map((pl) => (
                        <tr key={pl.id}>
                          <td className="px-3 py-2">
                            <p className="font-semibold text-slate-900">{pl.name}</p>
                            <p className="text-[11px] text-slate-500">{pl.audience}</p>
                          </td>
                          <td className="px-3 py-2 font-mono font-bold text-slate-900">{formatInr(pl.firstYearPrice)}</td>
                          <td className="px-3 py-2 font-mono text-slate-700">{formatInr(pl.renewalPrice)}</td>
                          <td className="px-3 py-2 font-mono text-slate-600">
                            {(pl.storageLimitMb / 1024).toFixed(0)} GB / {pl.trafficLimitGb} GB
                          </td>
                          <td className="px-3 py-2">{pl.trialDays}d</td>
                          <td className="px-3 py-2 text-right space-x-2">
                            <button
                              type="button"
                              onClick={() => openEditPlan(pl)}
                              className="text-blue-700 font-semibold hover:underline cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePlan(pl)}
                              className="text-red-600 font-semibold hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Create / Edit Product Modal */}
      {prodOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto">
          <form
            onSubmit={saveProduct}
            className="relative my-8 w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setProdOpen(false)}
              className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="font-display text-xl font-bold text-slate-900">
              {editingProd.id ? 'Edit Product' : 'Create New Website Product'}
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">Product Name</label>
                <input
                  type="text"
                  required
                  value={editingProd.name}
                  onChange={(e) => setEditingProd({ ...editingProd, name: e.target.value })}
                  placeholder="e.g. Portfolio Website"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Category</label>
                <select
                  value={editingProd.category}
                  onChange={(e) => setEditingProd({ ...editingProd, category: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="catalogue">Catalogue</option>
                  <option value="ecommerce">E-Commerce</option>
                  <option value="portfolio">Portfolio</option>
                  <option value="booking">Appointment Booking</option>
                  <option value="restaurant">Restaurant</option>
                  <option value="website">Custom Website</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Linked Website Template</label>
                <select
                  value={editingProd.templateId}
                  onChange={(e) => setEditingProd({ ...editingProd, templateId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">— No template linked yet —</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} (v{t.version})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end gap-4 pb-1">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingProd.isActive}
                    onChange={(e) => setEditingProd({ ...editingProd, isActive: e.target.checked })}
                  />
                  Show on Homepage
                </label>
                <div>
                  <label className="block text-[11px] text-slate-500">Order</label>
                  <input
                    type="number"
                    value={editingProd.sortOrder}
                    onChange={(e) => setEditingProd({ ...editingProd, sortOrder: Number(e.target.value) })}
                    className="w-16 rounded border border-slate-300 px-2 py-1 text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Short Tagline</label>
              <input
                type="text"
                value={editingProd.tagline}
                onChange={(e) => setEditingProd({ ...editingProd, tagline: e.target.value })}
                placeholder="One-line summary shown under the product name"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Full Description</label>
              <textarea
                rows={2}
                value={editingProd.description}
                onChange={(e) => setEditingProd({ ...editingProd, description: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            {/* Product Images */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-slate-800">Product Images</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={newImgUrl}
                  onChange={(e) => setNewImgUrl(e.target.value)}
                  placeholder="Paste image URL (https://...)"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newImgUrl.trim()) return;
                    setEditingProd((p) => ({ ...p, images: [...p.images, newImgUrl.trim()] }));
                    setNewImgUrl('');
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Add URL
                </button>
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => handleUploadProductImage(e.target.files?.[0])}
                  />
                </label>
              </div>
              {editingProd.images.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {editingProd.images.map((img, i) => (
                    <div key={i} className="relative h-16 w-24 overflow-hidden rounded-lg border border-slate-300 bg-white">
                      <img src={img} alt={`Product ${i + 1}`} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProd((p) => ({ ...p, images: p.images.filter((_, idx) => idx !== i) }))
                        }
                        className="absolute right-0.5 top-0.5 rounded-full bg-slate-900/80 p-0.5 text-white cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Product Features */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-slate-800">Product Features</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFeat}
                  onChange={(e) => setNewFeat(e.target.value)}
                  placeholder="Add a feature (e.g. Online table booking)"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newFeat.trim()) return;
                    setEditingProd((p) => ({ ...p, features: [...p.features, newFeat.trim()] }));
                    setNewFeat('');
                  }}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Add
                </button>
              </div>
              <ul className="space-y-1">
                {editingProd.features.map((f, i) => (
                  <li key={i} className="flex items-center justify-between rounded bg-white px-2.5 py-1 text-xs border border-slate-200">
                    <span>{f}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProd((p) => ({ ...p, features: p.features.filter((_, idx) => idx !== i) }))
                      }
                      className="text-red-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Vertical Videos (9:16) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-slate-800">Vertical Demo Videos (9:16 MP4 or YouTube Shorts)</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <input
                  type="text"
                  value={newVidTitle}
                  onChange={(e) => setNewVidTitle(e.target.value)}
                  placeholder="Video caption"
                  className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="url"
                  value={newVidUrl}
                  onChange={(e) => setNewVidUrl(e.target.value)}
                  placeholder="https://youtube.com/shorts/... or .mp4 URL"
                  className="sm:col-span-6 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newVidUrl.trim()) return;
                    setEditingProd((p) => ({
                      ...p,
                      videos: [
                        ...p.videos,
                        { id: `vid_${Date.now()}`, title: newVidTitle.trim() || 'Product Demo', url: newVidUrl.trim() },
                      ],
                    }));
                    setNewVidTitle('');
                    setNewVidUrl('');
                  }}
                  className="sm:col-span-2 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Add
                </button>
              </div>
              {editingProd.videos.length > 0 && (
                <div className="space-y-1.5">
                  {editingProd.videos.map((v, i) => (
                    <div key={v.id || i} className="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 text-xs border border-slate-200">
                      <span className="truncate font-medium text-slate-800">
                        {v.title} — <span className="font-mono text-[11px] text-slate-500">{v.url}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingProd((p) => ({ ...p, videos: p.videos.filter((_, idx) => idx !== i) }))
                        }
                        className="text-red-600 cursor-pointer shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProdOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProd}
                className="rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {savingProd ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Plan Modal */}
      {planOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={savePlan}
            className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setPlanOpen(false)}
              className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="font-display text-xl font-bold text-slate-900">
              {editingPlan.id ? 'Edit Plan' : 'Add Plan'}
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Linked Product</label>
                <select
                  value={editingPlan.productId}
                  onChange={(e) => setEditingPlan({ ...editingPlan, productId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Plan Name</label>
                <input
                  type="text"
                  required
                  value={editingPlan.name}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Best For (Audience)</label>
                <input
                  type="text"
                  value={editingPlan.audience}
                  onChange={(e) => setEditingPlan({ ...editingPlan, audience: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">First Year Price (INR)</label>
                <input
                  type="number"
                  required
                  value={editingPlan.firstYearPrice}
                  onChange={(e) => setEditingPlan({ ...editingPlan, firstYearPrice: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Renewal Price/yr (INR)</label>
                <input
                  type="number"
                  required
                  value={editingPlan.renewalPrice}
                  onChange={(e) => setEditingPlan({ ...editingPlan, renewalPrice: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Storage (MB)</label>
                <input
                  type="number"
                  value={editingPlan.storageLimitMb}
                  onChange={(e) => setEditingPlan({ ...editingPlan, storageLimitMb: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Traffic (GB/yr)</label>
                <input
                  type="number"
                  value={editingPlan.trafficLimitGb}
                  onChange={(e) => setEditingPlan({ ...editingPlan, trafficLimitGb: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Free Trial Days</label>
                <input
                  type="number"
                  value={editingPlan.trialDays}
                  onChange={(e) => setEditingPlan({ ...editingPlan, trialDays: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPlan.isActive}
                    onChange={(e) => setEditingPlan({ ...editingPlan, isActive: e.target.checked })}
                  />
                  Active Plan
                </label>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Plan Features (one per line)</label>
              <textarea
                rows={4}
                value={editingPlan.featuresText}
                onChange={(e) => setEditingPlan({ ...editingPlan, featuresText: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPlanOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPlan}
                className="rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {savingPlan ? 'Saving...' : 'Save Plan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
