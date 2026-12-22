import React, { useState } from 'react';
import { Download, Eye, FileArchive, Plus, Trash2, Upload, X } from 'lucide-react';
import type { WebsiteTemplate } from '../types';
import { apiFetch } from '../lib/api';

interface AdminTemplatesManagerProps {
  token: string;
  templates: WebsiteTemplate[];
  onPreviewTemplate: (slug: string) => void;
  onReload: () => Promise<void>;
  onNotify: (n: { type: 'ok' | 'err'; text: string }) => void;
}

export const AdminTemplatesManager: React.FC<AdminTemplatesManagerProps> = ({
  token,
  templates,
  onPreviewTemplate,
  onReload,
  onNotify,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string>('');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('ecommerce');
  const [version, setVersion] = useState('1.0.0');
  const [description, setDescription] = useState('');
  const [previewImageUrl, setPreviewImageUrl] = useState('');
  const [zipBase64, setZipBase64] = useState('');
  const [zipFileName, setZipFileName] = useState('');
  const [saving, setSaving] = useState(false);

  const openUploadModal = (tpl?: WebsiteTemplate) => {
    setEditingId(tpl?.id || '');
    setName(tpl?.name || '');
    setSlug(tpl?.slug || '');
    setCategory(tpl?.category || 'ecommerce');
    setVersion(tpl?.version || '1.0.0');
    setDescription(tpl?.description || '');
    setPreviewImageUrl(tpl?.previewImageUrl || '');
    setZipBase64('');
    setZipFileName('');
    setModalOpen(true);
  };

  const handleZipSelect = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.zip')) {
      onNotify({ type: 'err', text: 'Please select a .zip archive containing your template code.' });
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      onNotify({ type: 'err', text: 'ZIP file exceeds the 25 MB limit.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setZipBase64(reader.result);
        setZipFileName(`${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name,
        slug,
        category,
        version,
        description,
        previewImageUrl,
        zipBase64: zipBase64 || undefined,
      };
      if (editingId) {
        await apiFetch(
          `/api/owner/templates/${encodeURIComponent(editingId)}`,
          { method: 'PATCH', body: JSON.stringify(payload) },
          token
        );
        onNotify({ type: 'ok', text: `Updated template "${name}".` });
      } else {
        await apiFetch('/api/owner/templates', { method: 'POST', body: JSON.stringify(payload) }, token);
        onNotify({ type: 'ok', text: `Uploaded template "${name}".` });
      }
      setModalOpen(false);
      await onReload();
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save template.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadZip = async (tpl: WebsiteTemplate) => {
    try {
      const res = await fetch(`/api/templates/${encodeURIComponent(tpl.id)}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Unable to download template ZIP.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${tpl.slug || tpl.id}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify({ type: 'ok', text: `Downloaded ${tpl.slug}.zip` });
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Download failed.' });
    }
  };

  const handleDelete = async (tpl: WebsiteTemplate) => {
    try {
      await apiFetch(`/api/owner/templates/${encodeURIComponent(tpl.id)}`, { method: 'DELETE' }, token);
      onNotify({ type: 'ok', text: `Deleted template "${tpl.name}".` });
      await onReload();
    } catch (err) {
      onNotify({ type: 'err', text: err instanceof Error ? err.message : 'Could not delete template.' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900">Website Templates Library</h2>
          <p className="text-xs text-slate-600">
            Preview live templates, upload new website template code as a <span className="font-mono">.zip</span>, download template ZIPs, and link them to Products.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openUploadModal()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Upload Template ZIP
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {templates.map((tpl) => (
          <div key={tpl.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <div>
              <div className="aspect-[16/9] bg-slate-100 overflow-hidden border-b border-slate-200">
                {tpl.previewImageUrl ? (
                  <img
                    src={tpl.previewImageUrl}
                    alt={tpl.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-slate-400">
                    <FileArchive className="h-10 w-10" />
                  </div>
                )}
              </div>
              <div className="p-5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900">{tpl.name}</h3>
                    <p className="font-mono text-[11px] text-slate-500">
                      {tpl.slug} · v{tpl.version} · {tpl.category}
                    </p>
                  </div>
                  <span className="rounded bg-blue-50 border border-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700 shrink-0">
                    {tpl.engine === 'builtin_ecommerce' ? 'Built-in' : 'ZIP Code'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{tpl.description || 'No description added.'}</p>
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 pt-1">
                  <span>{tpl.linkedProductCount || 0} linked product(s)</span>
                  {tpl.zipSizeBytes > 0 && (
                    <span>{(tpl.zipSizeBytes / 1024).toFixed(1)} KB · {tpl.fileCount} files</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => onPreviewTemplate(tpl.slug)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                Live Preview
              </button>
              <button
                type="button"
                onClick={() => handleDownloadZip(tpl)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download ZIP
              </button>
              <button
                type="button"
                onClick={() => openUploadModal(tpl)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Update
              </button>
              {tpl.engine !== 'builtin_ecommerce' && (
                <button
                  type="button"
                  onClick={() => handleDelete(tpl)}
                  className="ml-auto rounded-lg p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  aria-label="Delete template"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleSave}
            className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="absolute right-4 top-4 rounded p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="font-display text-xl font-bold text-slate-900">
              {editingId ? 'Update Website Template' : 'Upload Website Template (.zip)'}
            </h3>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">Template Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Modern Restaurant Site"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ecommerce">E-Commerce</option>
                  <option value="catalogue">Catalogue</option>
                  <option value="portfolio">Portfolio</option>
                  <option value="booking">Booking / Salon / Clinic</option>
                  <option value="restaurant">Restaurant / Cafe</option>
                  <option value="business">Business</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Version</label>
                <input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  placeholder="1.0.0"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Description</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">Preview Thumbnail URL (optional)</label>
              <input
                type="url"
                value={previewImageUrl}
                onChange={(e) => setPreviewImageUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center space-y-2">
              <FileArchive className="mx-auto h-7 w-7 text-blue-700" />
              <p className="text-xs font-semibold text-slate-800">
                {zipFileName || 'Upload Template Source Code (.zip, max 25 MB)'}
              </p>
              <p className="text-[11px] text-slate-500">
                Include an <span className="font-mono">index.html</span> at the root for instant sandboxed live preview.
              </p>
              <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer hover:bg-slate-800">
                <Upload className="h-3.5 w-3.5" />
                Choose ZIP File
                <input
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={(e) => handleZipSelect(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Template'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
