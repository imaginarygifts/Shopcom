import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Monitor, Moon, Smartphone, Sun } from 'lucide-react';
import type { FrontendTheme, StorefrontPayload, WebsiteTemplate } from '../types';
import { apiFetch } from '../lib/api';
import { EcommerceStorefront } from './EcommerceStorefront';

interface TemplatePreviewPageProps {
  slug: string;
  onBack: () => void;
}

function buildPreviewStore(theme: FrontendTheme): StorefrontPayload {
  return {
    tenant: {
      id: 'preview',
      businessName: 'Your Brand Store',
      subdomain: 'preview',
      customDomain: null,
      billingStatus: 'active',
      storeTagline: 'Curated gifts & lifestyle products crafted to order across India.',
      supportEmail: 'support@shopcom.in',
      supportPhone: '919876543210',
      logoUrl: '',
      frontendTheme: theme,
      announcementText: 'Free Shipping on orders above ₹999  •  Use code WELCOME10 for 10% OFF  •  Cash on Delivery Available',
      aboutUs: 'This interactive live preview uses the exact storefront template from the repository — complete with marquee bar, centered topbar, search overlay, slide-out menu, banner slider, image carousel, gradient product carousel, 9:16 video carousel, customer reviews, cart drawer, checkout, and policy pages.',
      shippingPolicy: 'Orders are dispatched within 24–48 business hours across India with tracking updates.',
      refundPolicy: 'Contact support within 7 days of delivery with an unboxing video for damaged item replacements.',
      privacyPolicy: 'Your personal and shipping details are used only to fulfill orders and send delivery notifications.',
      termsPolicy: 'All prices are listed in INR. Orders can be updated prior to dispatch.',
      instagramUrl: 'https://instagram.com',
      youtubeUrl: 'https://youtube.com',
      facebookUrl: 'https://facebook.com',
      codEnabled: true,
      advancePaymentEnabled: true,
      shippingFlatFee: 79,
      freeShippingAbove: 999,
      razorpayMode: 'disabled',
      allowShopcomRazorpay: false,
    },
    categories: ['Featured', 'Gift Sets', 'Home Decor', 'New Arrivals'],
    products: [
      {
        id: 'pv_1',
        clientId: 'preview',
        name: 'Signature Luxury Gift Hamper',
        sku: 'GFT-101',
        category: 'Gift Sets',
        price: 1299,
        compareAtPrice: 1799,
        stock: 25,
        description: 'Handpicked keepsakes packed in a matte gift box with custom message card.',
        imageUrl: '/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg',
        isPublished: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'pv_2',
        clientId: 'preview',
        name: 'Studio Personalized Keepsake Set',
        sku: 'GFT-102',
        category: 'Featured',
        price: 2499,
        compareAtPrice: 2999,
        stock: 15,
        description: 'Crafted to order with custom engraving and premium gift-ready packaging.',
        imageUrl: '/src/assets/images/hero_shopcom_studio_1797465201171.jpg',
        isPublished: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'pv_3',
        clientId: 'preview',
        name: 'Minimalist Desk Organizer Kit',
        sku: 'GFT-103',
        category: 'Home Decor',
        price: 899,
        compareAtPrice: 1199,
        stock: 40,
        description: 'Sleek everyday essentials designed for modern home offices and gifting.',
        imageUrl: '/src/assets/images/showcase_accounting_workspace_1797465201767.jpg',
        isPublished: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'pv_4',
        clientId: 'preview',
        name: 'Festive Celebration Combo Box',
        sku: 'GFT-104',
        category: 'New Arrivals',
        price: 1599,
        compareAtPrice: 2199,
        stock: 18,
        description: 'Complete seasonal gifting bundle ready to ship anywhere in India.',
        imageUrl: '/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg',
        isPublished: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'pv_5',
        clientId: 'preview',
        name: 'Premium Artisan Welcome Pack',
        sku: 'GFT-105',
        category: 'Featured',
        price: 1999,
        compareAtPrice: 2599,
        stock: 12,
        description: 'Corporate & client onboarding hamper featuring curated boutique items.',
        imageUrl: '/src/assets/images/hero_shopcom_studio_1797465201171.jpg',
        isPublished: true,
        createdAt: new Date().toISOString(),
      },
    ],
    sections: [
      {
        id: 'pv_banner',
        clientId: 'preview',
        sectionType: 'banner',
        title: 'Thoughtful Gifts, Delivered Across India',
        subtitle: 'Personalize, shop online, and track every order seamlessly.',
        ctaLabel: 'Shop Collection',
        config: {
          badge: 'New Collection',
          align: 'center',
          slides: [
            {
              imageUrl: '/src/assets/images/hero_shopcom_studio_1797465201171.jpg',
              title: 'Thoughtful Gifts, Delivered Across India',
              subtitle: 'Switch between Dark Premium & Warm Boutique Luxury themes anytime in Admin.',
              ctaLabel: 'Shop Collection',
            },
            {
              imageUrl: '/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg',
              title: 'Curated Hampers & Custom Combos',
              subtitle: 'Built-in cart drawer, coupons, wishlist, COD & Razorpay checkout.',
              ctaLabel: 'Explore Now',
            },
          ],
        },
        isVisible: true,
        sortOrder: 1,
      },
      {
        id: 'pv_heading',
        clientId: 'preview',
        sectionType: 'heading',
        title: 'Shop By Category',
        subtitle: 'Organize your store with custom category cards, banners, and collections.',
        ctaLabel: '',
        config: { badge: 'Featured Collections', align: 'center' },
        isVisible: true,
        sortOrder: 2,
      },
      {
        id: 'pv_img_carousel',
        clientId: 'preview',
        sectionType: 'imageCarousel',
        title: 'Popular Picks',
        subtitle: '',
        ctaLabel: 'View All',
        config: {
          slides: [
            { imageUrl: '/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg', title: 'Gift Sets' },
            { imageUrl: '/src/assets/images/hero_shopcom_studio_1797465201171.jpg', title: 'Personalized' },
            { imageUrl: '/src/assets/images/showcase_accounting_workspace_1797465201767.jpg', title: 'Desk & Home' },
            { imageUrl: '/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg', title: 'Festive Combos' },
          ],
        },
        isVisible: true,
        sortOrder: 3,
      },
      {
        id: 'pv_prod_carousel',
        clientId: 'preview',
        sectionType: 'productCarousel',
        title: 'Bestselling Products',
        subtitle: '',
        ctaLabel: 'View All',
        config: { limit: 8 },
        isVisible: true,
        sortOrder: 4,
      },
      {
        id: 'pv_reviews',
        clientId: 'preview',
        sectionType: 'reviewCarousel',
        title: 'What Our Customers Say',
        subtitle: 'Real verified buyer reviews linked directly to your products.',
        ctaLabel: 'Write a Review',
        config: { limit: 6 },
        isVisible: true,
        sortOrder: 5,
      },
    ],
    coupons: [
      {
        id: 'pv_cpn_1',
        clientId: 'preview',
        code: 'WELCOME10',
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
        customerName: 'Aarav Mehta',
        rating: 5,
        comment: 'Packing was premium and delivery arrived right on time. Cart and checkout felt effortless on mobile.',
        isApproved: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'pv_rev_2',
        clientId: 'preview',
        productId: 'pv_2',
        customerName: 'Priya Sharma',
        rating: 5,
        comment: 'Loved the personalized keepsake box! Super smooth experience from browsing to WhatsApp updates.',
        isApproved: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'pv_rev_3',
        clientId: 'preview',
        productId: 'pv_3',
        customerName: 'Rohan Nair',
        rating: 5,
        comment: 'Clean product cards, great quality, and coupon discount applied instantly at checkout.',
        isApproved: true,
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

export const TemplatePreviewPage: React.FC<TemplatePreviewPageProps> = ({ slug, onBack }) => {
  const [template, setTemplate] = useState<WebsiteTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  // Default to Dark Premium matching imaginarygifts/website, with 1-click toggle to Light Luxury
  const [theme, setTheme] = useState<FrontendTheme>('dark');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiFetch<{ template: WebsiteTemplate }>(`/api/public/templates/${encodeURIComponent(slug)}`)
      .then((res) => setTemplate(res.template))
      .catch((err) => setError(err instanceof Error ? err.message : 'Template not found.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const previewData = useMemo(() => buildPreviewStore(theme), [theme]);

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

  return (
    <div className="flex min-h-screen flex-col bg-slate-950">
      {/* Preview Toolbar */}
      <header className="sticky top-0 z-50 flex h-14 items-center justify-between gap-4 border-b border-slate-800 bg-slate-950 px-4 text-white">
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
              Live Template Preview · v{template.version} · {isBuiltin ? (theme === 'dark' ? 'Dark Premium Theme' : 'Warm Boutique Luxury Theme') : 'Uploaded ZIP Template'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isBuiltin && (
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
              {theme === 'dark' ? 'Light Theme' : 'Dark Theme'}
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

      {/* Real Interactive Storefront Preview */}
      <div className={`flex flex-1 justify-center ${viewport === 'mobile' ? 'p-4 sm:p-8 bg-slate-900' : 'p-0'}`}>
        <div
          className={`w-full overflow-hidden shadow-2xl transition-all ${
            viewport === 'mobile'
              ? 'max-w-[390px] sm:rounded-[28px] sm:border-4 sm:border-slate-700'
              : 'w-full'
          }`}
        >
          {isBuiltin ? (
            <EcommerceStorefront
              subdomain="preview"
              previewData={previewData}
              themeOverride={theme}
              onGoAdminLogin={onBack}
              onBackShopCom={onBack}
            />
          ) : (
            <iframe
              title={`${template.name} sandboxed preview`}
              src={`/api/public/templates/${encodeURIComponent(template.slug)}/preview-html`}
              sandbox="allow-scripts"
              className="h-[85vh] w-full border-0 bg-white"
            />
          )}
        </div>
      </div>
    </div>
  );
};
