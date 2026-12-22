import React, { useEffect, useState } from 'react';
import { ArrowLeft, Monitor, Moon, Smartphone, Sun } from 'lucide-react';
import type { FrontendTheme, StorefrontPayload, WebsiteTemplate } from '../types';
import { apiFetch } from '../lib/api';

interface TemplatePreviewPageProps {
  slug: string;
  onBack: () => void;
}

const PREVIEW_STORE_BASE = (theme: FrontendTheme): StorefrontPayload => ({
  tenant: {
    id: 'preview',
    businessName: 'Template Showcase Store',
    subdomain: 'preview',
    customDomain: null,
    billingStatus: 'trial',
    storeTagline: 'Live preview of the ShopCom Full E-Commerce Luxury Storefront template.',
    supportEmail: 'support@shopcom.in',
    supportPhone: '',
    logoUrl: '',
    frontendTheme: theme,
    announcementText: 'Template Preview Mode — Dual Light Luxury & Dark Premium themes included',
    aboutUs: 'This interactive preview showcases the sections, product catalog, wishlist, slide-out cart, coupon codes, reviews, and checkout layout included with this template.',
    shippingPolicy: 'Configure your dispatch timeline, flat shipping fee, and free-shipping threshold inside your Store Admin panel.',
    refundPolicy: 'Customize your return and replacement policy directly from Store Admin → Settings.',
    privacyPolicy: 'Your privacy policy text is fully editable inside your Website Admin panel.',
    termsPolicy: 'Edit terms and conditions anytime without touching code.',
    instagramUrl: '',
    youtubeUrl: '',
    facebookUrl: '',
    codEnabled: true,
    advancePaymentEnabled: true,
    shippingFlatFee: 79,
    freeShippingAbove: 999,
    razorpayMode: 'disabled',
    allowShopcomRazorpay: false,
  },
  categories: ['Featured', 'New Arrivals', 'Gift Sets'],
  products: [
    {
      id: 'pv_1',
      clientId: 'preview',
      name: 'Signature Gift Box',
      sku: 'TPL-001',
      category: 'Gift Sets',
      price: 1299,
      compareAtPrice: 1799,
      stock: 25,
      description: 'Sample product card demonstrating MRP strike-through pricing, wishlist heart, quick view modal, and cart drawer.',
      imageUrl: '/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg',
      isPublished: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'pv_2',
      clientId: 'preview',
      name: 'Studio Artisan Hamper',
      sku: 'TPL-002',
      category: 'Featured',
      price: 2499,
      compareAtPrice: 2999,
      stock: 15,
      description: 'Showcases full-width product imagery, category filtering, ratings, and direct WhatsApp enquiry.',
      imageUrl: '/src/assets/images/hero_shopcom_studio_1797465201171.jpg',
      isPublished: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'pv_3',
      clientId: 'preview',
      name: 'Minimalist Desk Kit',
      sku: 'TPL-003',
      category: 'New Arrivals',
      price: 899,
      compareAtPrice: 1199,
      stock: 40,
      description: 'Responsive mobile-first layout built for high conversion on both Instagram traffic and desktop.',
      imageUrl: '/src/assets/images/showcase_accounting_workspace_1797465201767.jpg',
      isPublished: true,
      createdAt: new Date().toISOString(),
    },
  ],
  sections: [
    {
      id: 'pv_sec_1',
      clientId: 'preview',
      sectionType: 'banner',
      title: 'Designed to Convert Every Visitor',
      subtitle: 'Switch seamlessly between Light Boutique Luxury and Dark Premium themes in your Store Admin panel.',
      ctaLabel: 'Explore Catalog',
      config: { badge: 'Live Template', imageUrl: '/src/assets/images/hero_shopcom_studio_1797465201171.jpg', ctaLink: 'shop' },
      isVisible: true,
      sortOrder: 1,
    },
    {
      id: 'pv_sec_2',
      clientId: 'preview',
      sectionType: 'productCarousel',
      title: 'Featured Collection',
      subtitle: 'Your uploaded products appear here automatically.',
      ctaLabel: 'View All',
      config: { limit: 8 },
      isVisible: true,
      sortOrder: 2,
    },
    {
      id: 'pv_sec_3',
      clientId: 'preview',
      sectionType: 'reviewCarousel',
      title: 'Verified Shopper Reviews',
      subtitle: 'Customers can submit reviews right from your storefront.',
      ctaLabel: 'Write a Review',
      config: { limit: 6 },
      isVisible: true,
      sortOrder: 3,
    },
  ],
  coupons: [
    {
      id: 'pv_cpn_1',
      clientId: 'preview',
      code: 'PREVIEW10',
      title: '10% off sample coupon',
      discountType: 'percent',
      discountValue: 10,
      minOrderAmount: 499,
      isActive: true,
      createdAt: new Date().toISOString(),
    },
  ],
  reviews: [
    {
      id: 'pv_rev_1',
      clientId: 'preview',
      productId: 'pv_1',
      customerName: 'Verified Shopper',
      rating: 5,
      comment: 'Clean product layout, fast cart drawer, and effortless checkout on mobile.',
      isApproved: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: 'pv_rev_2',
      clientId: 'preview',
      productId: 'pv_2',
      customerName: 'Sample Customer',
      rating: 5,
      comment: 'Homepage sections can be added, reordered, or toggled directly from the Admin panel.',
      isApproved: true,
      createdAt: new Date().toISOString(),
    },
  ],
});

export const TemplatePreviewPage: React.FC<TemplatePreviewPageProps> = ({ slug, onBack }) => {
  const [template, setTemplate] = useState<WebsiteTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [theme, setTheme] = useState<FrontendTheme>('light');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiFetch<{ template: WebsiteTemplate }>(`/api/public/templates/${encodeURIComponent(slug)}`)
      .then((res) => setTemplate(res.template))
      .catch((err) => setError(err instanceof Error ? err.message : 'Template not found.'))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
        Loading template preview...
      </div>
    );
  }
  if (error || !template) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center">
        <p className="text-sm font-medium text-red-700">{error || 'Template not found.'}</p>
        <button type="button" onClick={onBack} className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white cursor-pointer">
          Back to ShopCom
        </button>
      </div>
    );
  }

  const isBuiltin = template.engine === 'builtin_ecommerce';
  const preview = PREVIEW_STORE_BASE(theme);

  return (
    <div className="flex min-h-screen flex-col bg-slate-900">
      {/* Preview Toolbar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b border-slate-800 bg-slate-950 px-4 text-white">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold">{template.name}</p>
            <p className="text-[11px] text-slate-400">
              Template Preview · v{template.version} · {isBuiltin ? 'Built-in E-Commerce Engine' : 'Uploaded ZIP Template'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isBuiltin && (
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              {theme === 'light' ? 'Dark Theme' : 'Light Theme'}
            </button>
          )}
          <div className="hidden sm:flex items-center rounded-lg border border-slate-700 p-0.5">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`rounded px-2 py-1 text-xs cursor-pointer ${viewport === 'desktop' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
              aria-label="Desktop view"
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              className={`rounded px-2 py-1 text-xs cursor-pointer ${viewport === 'mobile' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
              aria-label="Mobile view"
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Preview Body */}
      <div className="flex flex-1 justify-center p-0 sm:p-6">
        <div
          className={`w-full overflow-hidden bg-white shadow-2xl transition-all ${
            viewport === 'mobile' ? 'max-w-[390px] sm:rounded-3xl sm:border-4 sm:border-slate-800' : 'max-w-7xl sm:rounded-2xl'
          }`}
        >
          {isBuiltin ? (
            <div className={theme === 'dark' ? 'bg-[#08080b] text-slate-100' : 'bg-[#f8f5f0] text-[#1b1714]'}>
              <div className="bg-gradient-to-r from-[#ea580c] via-[#db2777] to-[#7c3aed] px-4 py-2 text-center text-xs font-medium text-white">
                {preview.tenant.announcementText}
              </div>
              <div className={`border-b px-6 py-4 flex items-center justify-between ${theme === 'dark' ? 'border-white/10' : 'border-black/10'}`}>
                <span className="font-display text-lg font-bold">{preview.tenant.businessName}</span>
                <div className="flex items-center gap-4 text-xs opacity-80">
                  <span>Home</span>
                  <span>Shop</span>
                  <span>Wishlist</span>
                  <span>Reviews</span>
                  <span>Contact</span>
                </div>
              </div>
              <section className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center px-6 sm:px-10 py-12">
                <div>
                  <span className="inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-600">
                    {theme === 'light' ? 'Warm Boutique Luxury Theme' : 'Dark Premium Theme'}
                  </span>
                  <h1 className="mt-4 font-display text-3xl sm:text-4xl font-bold leading-tight">
                    {preview.sections[0].title}
                  </h1>
                  <p className="mt-3 text-sm opacity-75 leading-relaxed">{preview.sections[0].subtitle}</p>
                  <button
                    type="button"
                    onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                    className="mt-6 rounded-xl bg-gradient-to-r from-[#ea580c] via-[#db2777] to-[#7c3aed] px-6 py-3 text-xs font-bold text-white cursor-pointer"
                  >
                    Switch Theme Preview
                  </button>
                </div>
                <div className="overflow-hidden rounded-2xl border border-black/10 aspect-[4/3]">
                  <img
                    src="/src/assets/images/hero_shopcom_studio_1797465201171.jpg"
                    alt="Template hero showcase"
                    className="h-full w-full object-cover"
                  />
                </div>
              </section>
              <section className="px-6 sm:px-10 pb-12">
                <h2 className="font-display text-2xl font-bold mb-5">Sample Products Grid</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  {preview.products.map((p) => (
                    <div
                      key={p.id}
                      className={`overflow-hidden rounded-2xl border ${theme === 'dark' ? 'border-white/10 bg-[#17171d]' : 'border-black/10 bg-white'}`}
                    >
                      <div className="aspect-[4/3] overflow-hidden">
                        <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
                      </div>
                      <div className="p-4">
                        <p className="text-[11px] uppercase tracking-wider opacity-60">{p.category}</p>
                        <p className="mt-1 font-semibold text-sm">{p.name}</p>
                        <div className="mt-2 flex items-center gap-2 font-mono text-sm">
                          <span className="font-bold">₹{p.price.toLocaleString('en-IN')}</span>
                          <span className="text-xs line-through opacity-50">₹{p.compareAtPrice.toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
              <section className={`px-6 sm:px-10 py-10 border-t ${theme === 'dark' ? 'border-white/10 bg-white/[0.02]' : 'border-black/10 bg-black/[0.02]'}`}>
                <h2 className="font-display text-xl font-bold mb-4">Included Modules &amp; Features</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {['7-Section Homepage Builder', 'Cart & Checkout Drawer', 'Wishlist & Coupons', 'Customer Reviews', 'COD & Advance Payments', 'Razorpay & Shiprocket', 'WhatsApp Enquiries', 'Custom Domain DNS'].map((feat) => (
                    <div key={feat} className={`rounded-xl border px-3 py-2.5 font-medium ${theme === 'dark' ? 'border-white/10 bg-[#17171d]' : 'border-black/10 bg-white'}`}>
                      {feat}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          ) : (
            <iframe
              title={`${template.name} sandboxed preview`}
              src={`/api/public/templates/${encodeURIComponent(template.slug)}/preview-html`}
              sandbox="allow-scripts"
              className="h-[78vh] w-full border-0 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
};
