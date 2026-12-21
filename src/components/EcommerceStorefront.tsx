import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Heart,
  Instagram,
  Mail,
  Menu,
  MessageCircle,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Trash2,
  X,
  Youtube,
  Facebook,
} from 'lucide-react';
import type { ClientProduct, HomepageSection, StorefrontPayload } from '../types';
import { apiFetch, formatInr } from '../lib/api';

type StoreView =
  | 'home'
  | 'shop'
  | 'wishlist'
  | 'checkout'
  | 'about'
  | 'contact'
  | 'shipping'
  | 'refund'
  | 'privacy'
  | 'terms';

interface CartItem {
  product: ClientProduct;
  quantity: number;
}

interface EcommerceStorefrontProps {
  subdomain: string;
  onGoAdminLogin: (subdomain: string) => void;
  onBackShopCom: () => void;
}

function getYouTubeEmbedId(raw: string): string | null {
  try {
    const trimmed = raw.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const u = new URL(trimmed);
    if (u.hostname.includes('youtu.be')) return u.pathname.slice(1).split('/')[0] || null;
    if (u.pathname.includes('/shorts/')) return u.pathname.split('/shorts/')[1].split('/')[0] || null;
    if (u.pathname.includes('/embed/')) return u.pathname.split('/embed/')[1].split('/')[0] || null;
    return u.searchParams.get('v');
  } catch {
    return null;
  }
}

export const EcommerceStorefront: React.FC<EcommerceStorefrontProps> = ({
  subdomain,
  onGoAdminLogin,
  onBackShopCom,
}) => {
  const [data, setData] = useState<StorefrontPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [view, setView] = useState<StoreView>('home');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'discount'>('featured');
  const [selectedProduct, setSelectedProduct] = useState<ClientProduct | null>(null);
  const [modalQty, setModalQty] = useState(1);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);

  // Carousel indices keyed by section id
  const [slideIdx, setSlideIdx] = useState<Record<string, number>>({});

  // Checkout state
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custPincode, setCustPincode] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string>('');
  const [couponMsg, setCouponMsg] = useState('');
  const [payChoice, setPayChoice] = useState<'online' | 'cod' | 'advance'>('online');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [orderDone, setOrderDone] = useState<{ orderNumber: string; totalAmount: number; paymentStatus: string } | null>(null);

  // Review modal state
  const [reviewOpen, setReviewOpen] = useState(false);
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [revBusy, setRevBusy] = useState(false);
  const [revDone, setRevDone] = useState('');

  // Contact form state
  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqMsg, setEnqMsg] = useState('');
  const [enqDone, setEnqDone] = useState('');

  const loadStore = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<StorefrontPayload>(`/api/sites/${encodeURIComponent(subdomain)}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Storefront unavailable.');
    } finally {
      setLoading(false);
    }
  }, [subdomain]);

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  // Auto-advance imageCarousel sections
  useEffect(() => {
    if (!data) return;
    const autoSections = data.sections.filter(
      (s) => s.sectionType === 'imageCarousel' && s.config?.autoPlay && (s.config?.slides?.length || 0) > 1
    );
    if (autoSections.length === 0) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => {
        const next = { ...prev };
        for (const s of autoSections) {
          const count = s.config?.slides?.length || 1;
          next[s.id] = ((prev[s.id] || 0) + 1) % count;
        }
        return next;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [data]);

  const addToCart = (product: ClientProduct, qty = 1, openDrawer = true) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(99, next[idx].quantity + qty) };
        return next;
      }
      return [...prev, { product, quantity: qty }];
    });
    if (openDrawer) setCartOpen(true);
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === productId ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0)
    );
  };

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => (prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]));
  };

  const filteredProducts = useMemo(() => {
    if (!data) return [];
    let list = [...data.products];
    if (activeCategory !== 'all') list = list.filter((p) => p.category === activeCategory);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      );
    }
    if (sortBy === 'price_asc') list.sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') list.sort((a, b) => b.price - a.price);
    if (sortBy === 'discount') {
      const disc = (p: ClientProduct) => (p.compareAtPrice > p.price ? (p.compareAtPrice - p.price) / p.compareAtPrice : 0);
      list.sort((a, b) => disc(b) - disc(a));
    }
    return list;
  }, [data, activeCategory, searchQuery, sortBy]);

  const subtotal = cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const matchedCoupon = data?.coupons.find(
    (c) => c.code.toUpperCase() === appliedCoupon.toUpperCase() && subtotal >= c.minOrderAmount
  );
  const couponDiscount = matchedCoupon
    ? matchedCoupon.discountType === 'flat'
      ? matchedCoupon.discountValue
      : Math.round((subtotal * matchedCoupon.discountValue) / 100)
    : 0;
  const afterDiscount = Math.max(0, subtotal - couponDiscount);
  const shippingFee =
    !data || cart.length === 0 || afterDiscount >= data.tenant.freeShippingAbove ? 0 : data.tenant.shippingFlatFee;
  const finalTotal = afterDiscount + shippingFee;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f5f0] text-sm text-stone-600">
        Loading storefront...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center">
        <Store className="h-10 w-10 text-slate-400" />
        <p className="text-base font-semibold text-slate-900">{error || 'Storefront not found.'}</p>
        <button
          type="button"
          onClick={onBackShopCom}
          className="rounded-lg bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          Back to ShopCom
        </button>
      </div>
    );
  }

  const { tenant, products, categories, sections, coupons, reviews } = data;
  const isDark = tenant.frontendTheme === 'dark';
  const waDigits = tenant.supportPhone.replace(/\D/g, '');
  const waNumber = waDigits.length === 10 ? `91${waDigits}` : waDigits;

  // Dual Theme Palette (faithfully ported from imaginarygifts/website css/frontend-theme.css & css/homepage.css)
  const pageBg = isDark ? 'bg-[#08080b] text-white' : 'bg-[#f8f5f0] text-[#1c1917]';
  const surfaceBg = isDark ? 'bg-[#17171d] border-[#2b2b34]' : 'bg-white border-[#e9e2d6]';
  const softBg = isDark ? 'bg-[#0d0d11] border-[#2b2b34]' : 'bg-[#f2ece3] border-[#e9e2d6]';
  const mutedText = isDark ? 'text-[#a5a5ae]' : 'text-[#6b6258]';
  const topbarBg = isDark
    ? 'bg-[#0d0d11]/95 border-[#2b2b34]'
    : 'bg-[#fffdfa]/92 border-[#e9e2d6] shadow-xs';
  const ctaGradient = 'bg-gradient-to-r from-[#ea580c] via-[#db2777] to-[#7c3aed] text-white';

  const navGo = (next: StoreView, cat?: string) => {
    setView(next);
    if (cat !== undefined) setActiveCategory(cat);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderProductCard = (p: ClientProduct) => {
    const discountPct =
      p.compareAtPrice > p.price ? Math.round(((p.compareAtPrice - p.price) / p.compareAtPrice) * 100) : 0;
    const wished = wishlist.includes(p.id);
    return (
      <div
        key={p.id}
        className={`group flex flex-col justify-between overflow-hidden rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${surfaceBg}`}
      >
        <div className="relative aspect-[4/4] overflow-hidden bg-stone-200/40">
          <button
            type="button"
            onClick={() => {
              setSelectedProduct(p);
              setModalQty(1);
            }}
            className="block h-full w-full cursor-pointer"
          >
            {p.imageUrl ? (
              <img
                src={p.imageUrl}
                alt={p.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className={`flex h-full w-full items-center justify-center ${softBg}`}>
                <Store className={`h-8 w-8 ${mutedText}`} />
              </div>
            )}
          </button>
          {discountPct > 0 && (
            <span className="absolute left-3 top-3 rounded-full bg-gradient-to-r from-[#e11d48] to-[#c026d3] px-2.5 py-0.5 text-[11px] font-bold text-white shadow">
              {discountPct}% OFF
            </span>
          )}
          <button
            type="button"
            onClick={() => toggleWishlist(p.id)}
            aria-label="Toggle wishlist"
            className={`absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur cursor-pointer ${
              isDark ? 'bg-[#08080b]/80 border-[#2b2b34]' : 'bg-white/90 border-[#e9e2d6]'
            }`}
          >
            <Heart className={`h-4 w-4 ${wished ? 'fill-rose-600 text-rose-600' : ''}`} />
          </button>
        </div>

        <div className="p-4 flex flex-1 flex-col justify-between gap-3">
          <div>
            <p className={`text-[11px] font-medium ${mutedText}`}>{p.category}</p>
            <button
              type="button"
              onClick={() => {
                setSelectedProduct(p);
                setModalQty(1);
              }}
              className="mt-1 line-clamp-2 text-left text-sm font-semibold hover:underline cursor-pointer"
            >
              {p.name}
            </button>
            <div className="mt-2 flex items-baseline gap-2 tabular-nums">
              <span className="text-base font-bold">{formatInr(p.price)}</span>
              {p.compareAtPrice > p.price && (
                <span className={`text-xs line-through ${mutedText}`}>{formatInr(p.compareAtPrice)}</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => addToCart(p, 1, true)}
            className={`w-full rounded-xl py-2.5 text-xs font-bold tracking-wide transition-opacity hover:opacity-95 cursor-pointer ${ctaGradient}`}
          >
            Add to Cart
          </button>
        </div>
      </div>
    );
  };

  const renderSection = (sec: HomepageSection) => {
    const cfg = sec.config || {};
    switch (sec.sectionType) {
      case 'heading':
        return (
          <section
            key={sec.id}
            className={`mx-auto max-w-7xl px-4 sm:px-6 py-8 ${cfg.align === 'center' ? 'text-center' : 'text-left'}`}
          >
            <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">{sec.title}</h2>
            {sec.subtitle && <p className={`mt-2 max-w-2xl text-sm ${cfg.align === 'center' ? 'mx-auto' : ''} ${mutedText}`}>{sec.subtitle}</p>}
          </section>
        );

      case 'banner':
        return (
          <section key={sec.id} className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
            <div className={`relative overflow-hidden rounded-3xl border ${surfaceBg}`}>
              <div className="grid grid-cols-1 lg:grid-cols-12 lg:items-center">
                <div className="p-8 sm:p-12 lg:col-span-6 space-y-4">
                  {cfg.badge && (
                    <span className="inline-block rounded-full bg-gradient-to-r from-[#d97706] to-[#e11d48] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
                      {cfg.badge}
                    </span>
                  )}
                  <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight tracking-tight">
                    {sec.title}
                  </h2>
                  {sec.subtitle && <p className={`text-sm sm:text-base leading-relaxed ${mutedText}`}>{sec.subtitle}</p>}
                  <div className="pt-2 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => navGo('shop')}
                      className={`inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold shadow cursor-pointer ${ctaGradient}`}
                    >
                      {sec.ctaLabel || 'Shop Collection'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    {waNumber && (
                      <a
                        href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Hi ${tenant.businessName}, I'd like to explore your products.`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-2 rounded-xl border px-5 py-3 text-sm font-semibold ${softBg}`}
                      >
                        <MessageCircle className="h-4 w-4 text-emerald-600" />
                        WhatsApp Us
                      </a>
                    )}
                  </div>
                </div>
                <div className="lg:col-span-6 aspect-[16/10] lg:aspect-auto lg:h-[420px] overflow-hidden bg-stone-200/40">
                  {cfg.imageUrl ? (
                    <img
                      src={cfg.imageUrl}
                      alt={sec.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className={`flex h-full w-full items-center justify-center ${softBg}`}>
                      <Store className={`h-14 w-14 ${mutedText}`} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        );

      case 'imageCarousel': {
        const slides = cfg.slides && cfg.slides.length > 0 ? cfg.slides : [];
        if (slides.length === 0) return null;
        const active = (slideIdx[sec.id] || 0) % slides.length;
        const current = slides[active];
        return (
          <section key={sec.id} className="mx-auto max-w-7xl px-4 sm:px-6 py-6">
            <div className={`relative overflow-hidden rounded-3xl border ${surfaceBg}`}>
              <div className="aspect-[16/8] sm:aspect-[21/8] relative overflow-hidden bg-stone-900">
                <img
                  src={current.imageUrl}
                  alt={current.title || sec.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent flex flex-col justify-end p-6 sm:p-10 text-white">
                  <h3 className="font-serif text-2xl sm:text-4xl font-bold">{current.title || sec.title}</h3>
                  {(current.subtitle || sec.subtitle) && (
                    <p className="mt-1 max-w-xl text-xs sm:text-sm text-white/85">{current.subtitle || sec.subtitle}</p>
                  )}
                </div>
              </div>
              {slides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => setSlideIdx((p) => ({ ...p, [sec.id]: (active - 1 + slides.length) % slides.length }))}
                    className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-stone-900 shadow cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideIdx((p) => ({ ...p, [sec.id]: (active + 1) % slides.length }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-stone-900 shadow cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <div className="absolute bottom-4 right-5 flex gap-1.5">
                    {slides.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setSlideIdx((p) => ({ ...p, [sec.id]: i }))}
                        className={`h-2 rounded-full transition-all cursor-pointer ${i === active ? 'w-6 bg-white' : 'w-2 bg-white/50'}`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>
        );
      }

      case 'productCarousel': {
        const limit = cfg.limit || 8;
        const list = (cfg.category ? products.filter((p) => p.category === cfg.category) : products).slice(0, limit);
        if (list.length === 0) return null;
        return (
          <section key={sec.id} className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">{sec.title}</h2>
                {sec.subtitle && <p className={`mt-1 text-sm ${mutedText}`}>{sec.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => navGo('shop', cfg.category || 'all')}
                className="text-xs font-bold text-[#d62976] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {sec.ctaLabel || 'View All'} →
              </button>
            </div>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {list.map(renderProductCard)}
            </div>
          </section>
        );
      }

      case 'youtubeCarousel': {
        const vids = (cfg.youtubeUrls || []).map(getYouTubeEmbedId).filter((v): v is string => Boolean(v));
        if (vids.length === 0) return null;
        return (
          <section key={sec.id} className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
            <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">{sec.title}</h2>
            {sec.subtitle && <p className={`mt-1 text-sm mb-6 ${mutedText}`}>{sec.subtitle}</p>}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {vids.map((vid, i) => (
                <div key={i} className={`overflow-hidden rounded-2xl border aspect-video ${surfaceBg}`}>
                  <iframe
                    src={`https://www.youtube.com/embed/${vid}`}
                    title={`${sec.title} video ${i + 1}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="h-full w-full"
                  />
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'reviewCarousel':
        return (
          <section key={sec.id} className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end mb-6">
              <div>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight">{sec.title}</h2>
                {sec.subtitle && <p className={`mt-1 text-sm ${mutedText}`}>{sec.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => {
                  setReviewOpen(true);
                  setRevDone('');
                }}
                className={`rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap cursor-pointer ${ctaGradient}`}
              >
                {sec.ctaLabel || 'Write a Review'}
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {reviews.slice(0, cfg.limit || 6).map((r) => (
                <div key={r.id} className={`rounded-2xl border p-5 space-y-3 ${surfaceBg}`}>
                  <div className="flex items-center gap-0.5 text-amber-500">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={`h-4 w-4 ${i < r.rating ? 'fill-amber-500' : 'opacity-25'}`} />
                    ))}
                  </div>
                  <p className="text-sm leading-relaxed">“{r.comment}”</p>
                  <p className={`text-xs font-semibold ${mutedText}`}>— {r.customerName} · Verified Buyer</p>
                </div>
              ))}
            </div>
          </section>
        );

      case 'spacer':
        return <div key={sec.id} style={{ height: `${Math.max(12, Math.min(160, cfg.height || 40))}px` }} />;

      default:
        return null;
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutBusy(true);
    setCheckoutError('');
    try {
      const res = await apiFetch<{ orderNumber: string; totalAmount: number; paymentStatus: string }>(
        `/api/sites/${encodeURIComponent(subdomain)}/orders`,
        {
          method: 'POST',
          body: JSON.stringify({
            customerName: custName,
            customerPhone: custPhone,
            customerAddress: custAddress,
            customerPincode: custPincode,
            paymentChoice: payChoice,
            couponCode: appliedCoupon,
            items: cart.map((i) => ({ productId: i.product.id, quantity: i.quantity })),
          }),
        }
      );
      setOrderDone(res);
      setCart([]);
      setAppliedCoupon('');
      setCouponInput('');
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleApplyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    const match = coupons.find((c) => c.code.toUpperCase() === code);
    if (!match) {
      setCouponMsg('Invalid coupon code.');
      setAppliedCoupon('');
      return;
    }
    if (subtotal < match.minOrderAmount) {
      setCouponMsg(`Add ${formatInr(match.minOrderAmount - subtotal)} more to use ${match.code}.`);
      setAppliedCoupon('');
      return;
    }
    setAppliedCoupon(match.code);
    setCouponMsg(`Applied ${match.code} (${match.title})!`);
  };

  const policyContent: Record<string, { title: string; body: string }> = {
    about: { title: `About ${tenant.businessName}`, body: tenant.aboutUs || tenant.storeTagline || 'Welcome to our online store powered by ShopCom.' },
    shipping: { title: 'Shipping Policy', body: tenant.shippingPolicy || 'Orders are typically dispatched within 24–48 business hours via courier partners across India.' },
    refund: { title: 'Refund & Return Policy', body: tenant.refundPolicy || 'Contact us on WhatsApp within 7 days of delivery with your order number for assistance with damaged or wrong items.' },
    privacy: { title: 'Privacy Policy', body: tenant.privacyPolicy || 'Your contact and shipping details are used exclusively to fulfill your orders and send delivery updates.' },
    terms: { title: 'Terms & Conditions', body: tenant.termsPolicy || 'All prices are listed in INR. Orders may be cancelled before dispatch by contacting store support.' },
  };

  return (
    <div className={`min-h-screen flex flex-col ${pageBg}`}>
      {/* Trial Notice Bar */}
      {tenant.billingStatus === 'trial' && (
        <div className="bg-amber-900 px-4 py-1.5 text-center text-[11px] font-semibold text-amber-50">
          Preview Mode (10-Day Free Trial) — Storefront is live to explore; live checkout unlocks once the store owner activates a plan.
        </div>
      )}

      {/* Running Announcement Bar (from imaginarygifts/website #homepageNoteBar) */}
      {tenant.announcementText && (
        <div className="w-full overflow-hidden bg-gradient-to-r from-[#1c1917] via-[#2d2621] to-[#1c1917] border-b border-[#c88a2b]/30 py-2 text-[#f9e6ba] text-xs font-semibold tracking-wide">
          <p className="mx-auto max-w-7xl px-4 text-center truncate">{tenant.announcementText}</p>
        </div>
      )}

      {/* Sticky Topbar */}
      <header className={`sticky top-0 z-30 border-b backdrop-blur-md ${topbarBg}`}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              className="rounded-xl p-2 hover:bg-black/5 cursor-pointer shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => navGo('home')}
              className="flex items-center gap-2.5 min-w-0 cursor-pointer"
            >
              {tenant.logoUrl ? (
                <img
                  src={tenant.logoUrl}
                  alt={tenant.businessName}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-lg object-contain shrink-0"
                />
              ) : (
                <Store className="h-6 w-6 text-[#d62976] shrink-0" />
              )}
              <span className="truncate font-serif text-lg font-bold tracking-tight">{tenant.businessName}</span>
            </button>
          </div>

          <div className={`hidden md:flex flex-1 max-w-md items-center gap-2 rounded-full border px-4 py-1.5 text-xs ${softBg}`}>
            <Search className={`h-4 w-4 shrink-0 ${mutedText}`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (view !== 'shop') setView('shop');
              }}
              placeholder="Search products..."
              className="w-full bg-transparent outline-none"
            />
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navGo('shop')}
              className="hidden sm:inline-flex rounded-xl px-3 py-2 text-xs font-semibold hover:bg-black/5 cursor-pointer"
            >
              Shop
            </button>
            <button
              type="button"
              onClick={() => navGo('wishlist')}
              aria-label="Wishlist"
              className="relative rounded-xl p-2 hover:bg-black/5 cursor-pointer"
            >
              <Heart className="h-5 w-5" />
              {wishlist.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[10px] font-bold text-white">
                  {wishlist.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label="Shopping cart"
              className="relative rounded-xl p-2 hover:bg-black/5 cursor-pointer"
            >
              <ShoppingBag className="h-5 w-5" />
              {cartCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-r from-[#e11d48] to-[#c026d3] text-[10px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onGoAdminLogin(tenant.subdomain)}
              className={`hidden sm:inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer ${softBg}`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Admin
            </button>
          </div>
        </div>
      </header>

      {/* Slide-out Navigation Sidebar */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setSidebarOpen(false)} />
          <div className={`relative z-10 flex w-72 flex-col justify-between p-6 shadow-2xl ${isDark ? 'bg-[#111116] text-white' : 'bg-[#fffdfa] text-[#1c1917]'}`}>
            <div>
              <div className="flex items-center justify-between border-b pb-4 border-current/10">
                <span className="font-serif text-lg font-bold truncate">{tenant.businessName}</span>
                <button type="button" onClick={() => setSidebarOpen(false)} className="p-1 cursor-pointer">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="mt-5 space-y-1 text-sm font-semibold">
                {[
                  { label: 'Home', v: 'home' as StoreView },
                  { label: 'Shop All Products', v: 'shop' as StoreView },
                  { label: `Wishlist (${wishlist.length})`, v: 'wishlist' as StoreView },
                  { label: 'About Us', v: 'about' as StoreView },
                  { label: 'Contact Us', v: 'contact' as StoreView },
                  { label: 'Shipping Policy', v: 'shipping' as StoreView },
                  { label: 'Refund Policy', v: 'refund' as StoreView },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navGo(item.v)}
                    className="block w-full rounded-xl px-3 py-2.5 text-left hover:bg-black/5 cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
                {categories.length > 0 && (
                  <div className="pt-4 mt-4 border-t border-current/10">
                    <p className={`px-3 text-[11px] font-bold uppercase tracking-wider ${mutedText}`}>Categories</p>
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => navGo('shop', cat)}
                        className="block w-full rounded-xl px-3 py-2 text-left text-xs font-medium hover:bg-black/5 cursor-pointer"
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => onGoAdminLogin(tenant.subdomain)}
              className={`w-full rounded-xl py-2.5 text-xs font-bold cursor-pointer ${ctaGradient}`}
            >
              Store Admin Login
            </button>
          </div>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="flex-1">
        {view === 'home' && (
          <div>
            {sections.length > 0 ? (
              sections.map(renderSection)
            ) : (
              <section className="mx-auto max-w-7xl px-6 py-16 text-center space-y-4">
                <h1 className="font-serif text-4xl font-bold">{tenant.businessName}</h1>
                <p className={`text-sm ${mutedText}`}>{tenant.storeTagline || 'Explore our latest products below.'}</p>
                <button type="button" onClick={() => navGo('shop')} className={`rounded-xl px-6 py-3 text-sm font-bold cursor-pointer ${ctaGradient}`}>
                  Shop All Products
                </button>
              </section>
            )}
            {!sections.some((s) => s.sectionType === 'productCarousel') && products.length > 0 && (
              <section className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
                <h2 className="font-serif text-2xl sm:text-3xl font-bold mb-6">Featured Products</h2>
                <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {products.slice(0, 8).map(renderProductCard)}
                </div>
              </section>
            )}
          </div>
        )}

        {view === 'shop' && (
          <section className="mx-auto max-w-7xl px-4 sm:px-6 py-10 space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="font-serif text-3xl font-bold">All Products</h1>
                <p className={`mt-1 text-xs ${mutedText}`}>{filteredProducts.length} items available</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${surfaceBg}`}
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="discount">Biggest Discount</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                  activeCategory === 'all' ? ctaGradient : `border ${surfaceBg}`
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                    activeCategory === cat ? ctaGradient : `border ${surfaceBg}`
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
              {filteredProducts.map(renderProductCard)}
            </div>
          </section>
        )}

        {view === 'wishlist' && (
          <section className="mx-auto max-w-7xl px-4 sm:px-6 py-10 space-y-6">
            <h1 className="font-serif text-3xl font-bold">Your Wishlist</h1>
            {wishlist.length === 0 ? (
              <p className={`text-sm ${mutedText}`}>No saved items yet. Tap the heart icon on any product to save it here.</p>
            ) : (
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
                {products.filter((p) => wishlist.includes(p.id)).map(renderProductCard)}
              </div>
            )}
          </section>
        )}

        {view === 'checkout' && (
          <section className="mx-auto max-w-5xl px-4 sm:px-6 py-10">
            <h1 className="font-serif text-3xl font-bold mb-6">Secure Checkout</h1>
            {orderDone ? (
              <div className={`rounded-2xl border p-8 text-center space-y-3 ${surfaceBg}`}>
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h2 className="font-serif text-2xl font-bold">Order Confirmed!</h2>
                <p className={`text-sm ${mutedText}`}>
                  Order <span className="font-mono font-bold text-current">{orderDone.orderNumber}</span> placed for{' '}
                  <span className="font-mono font-bold text-current">{formatInr(orderDone.totalAmount)}</span> ({orderDone.paymentStatus}).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOrderDone(null);
                    navGo('home');
                  }}
                  className={`mt-2 rounded-xl px-6 py-2.5 text-xs font-bold cursor-pointer ${ctaGradient}`}
                >
                  Continue Shopping
                </button>
              </div>
            ) : cart.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center space-y-3 ${surfaceBg}`}>
                <p className={`text-sm ${mutedText}`}>Your cart is empty.</p>
                <button type="button" onClick={() => navGo('shop')} className={`rounded-xl px-5 py-2.5 text-xs font-bold cursor-pointer ${ctaGradient}`}>
                  Browse Products
                </button>
              </div>
            ) : (
              <form onSubmit={handleCheckoutSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className={`lg:col-span-7 rounded-2xl border p-6 space-y-4 ${surfaceBg}`}>
                  <h2 className="font-serif text-lg font-bold">Delivery Details</h2>
                  <input required value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Full Name" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softBg}`} />
                  <input required type="tel" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="10-digit WhatsApp Phone" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono ${softBg}`} />
                  <textarea required rows={3} value={custAddress} onChange={(e) => setCustAddress(e.target.value)} placeholder="Full Shipping Address, City, State" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softBg}`} />
                  <input required value={custPincode} onChange={(e) => setCustPincode(e.target.value)} placeholder="PIN Code (6 digits)" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono ${softBg}`} />

                  <h3 className="font-serif text-lg font-bold pt-2">Payment Method</h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setPayChoice('online')}
                      className={`rounded-xl border py-3 px-3 cursor-pointer ${payChoice === 'online' ? 'border-[#d62976] bg-[#d62976]/10' : softBg}`}
                    >
                      Online (Razorpay)
                    </button>
                    {tenant.codEnabled && (
                      <button
                        type="button"
                        onClick={() => setPayChoice('cod')}
                        className={`rounded-xl border py-3 px-3 cursor-pointer ${payChoice === 'cod' ? 'border-[#d62976] bg-[#d62976]/10' : softBg}`}
                      >
                        Cash on Delivery
                      </button>
                    )}
                    {tenant.advancePaymentEnabled && (
                      <button
                        type="button"
                        onClick={() => setPayChoice('advance')}
                        className={`rounded-xl border py-3 px-3 cursor-pointer ${payChoice === 'advance' ? 'border-[#d62976] bg-[#d62976]/10' : softBg}`}
                      >
                        Partial Advance
                      </button>
                    )}
                  </div>

                  {checkoutError && (
                    <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                      {checkoutError}
                    </p>
                  )}
                </div>

                <div className={`lg:col-span-5 rounded-2xl border p-6 space-y-4 h-fit ${surfaceBg}`}>
                  <h2 className="font-serif text-lg font-bold">Order Summary</h2>
                  <div className="divide-y divide-current/10 text-xs">
                    {cart.map((item) => (
                      <div key={item.product.id} className="py-2.5 flex justify-between gap-2">
                        <span>{item.quantity}x {item.product.name}</span>
                        <span className="font-mono tabular-nums">{formatInr(item.product.price * item.quantity)}</span>
                      </div>
                    ))}
                  </div>

                  {/* Coupon Input */}
                  <div className="space-y-2 pt-2 border-t border-current/10">
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="Coupon code"
                        className={`flex-1 rounded-xl border px-3 py-2 text-xs font-mono ${softBg}`}
                      />
                      <button type="button" onClick={handleApplyCoupon} className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${softBg}`}>
                        Apply
                      </button>
                    </div>
                    {couponMsg && <p className="text-[11px] font-medium text-emerald-700">{couponMsg}</p>}
                    {coupons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {coupons.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setCouponInput(c.code)}
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono cursor-pointer ${softBg}`}
                          >
                            {c.code}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 border-t border-current/10 pt-3 text-xs tabular-nums">
                    <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatInr(subtotal)}</span></div>
                    {couponDiscount > 0 && (
                      <div className="flex justify-between text-emerald-600"><span>Coupon ({appliedCoupon})</span><span className="font-mono">-{formatInr(couponDiscount)}</span></div>
                    )}
                    <div className="flex justify-between"><span>Shipping</span><span className="font-mono">{shippingFee === 0 ? 'FREE' : formatInr(shippingFee)}</span></div>
                    <div className="flex justify-between border-t border-current/10 pt-2 text-base font-bold">
                      <span>Total</span>
                      <span className="font-mono">{formatInr(finalTotal)}</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={checkoutBusy}
                    className={`w-full rounded-xl py-3 text-sm font-bold disabled:opacity-50 cursor-pointer ${ctaGradient}`}
                  >
                    {checkoutBusy ? 'Placing Order...' : `Place Order · ${formatInr(finalTotal)}`}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {view === 'contact' && (
          <section className="mx-auto max-w-3xl px-4 sm:px-6 py-12 space-y-6">
            <h1 className="font-serif text-3xl font-bold">Contact {tenant.businessName}</h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await apiFetch(`/api/sites/${encodeURIComponent(subdomain)}/enquiries`, {
                  method: 'POST',
                  body: JSON.stringify({ name: enqName, phone: enqPhone, email: enqEmail, message: enqMsg }),
                });
                setEnqDone('Message sent! We will reply on WhatsApp shortly.');
                setEnqName('');
                setEnqPhone('');
                setEnqEmail('');
                setEnqMsg('');
              }}
              className={`rounded-2xl border p-6 space-y-4 ${surfaceBg}`}
            >
              <input required value={enqName} onChange={(e) => setEnqName(e.target.value)} placeholder="Your Name" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softBg}`} />
              <input required value={enqPhone} onChange={(e) => setEnqPhone(e.target.value)} placeholder="WhatsApp Number" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono ${softBg}`} />
              <input type="email" value={enqEmail} onChange={(e) => setEnqEmail(e.target.value)} placeholder="Email (optional)" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softBg}`} />
              <textarea required rows={4} value={enqMsg} onChange={(e) => setEnqMsg(e.target.value)} placeholder="How can we help you?" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softBg}`} />
              {enqDone && <p className="text-xs font-semibold text-emerald-700">{enqDone}</p>}
              <button type="submit" className={`rounded-xl px-6 py-2.5 text-sm font-bold cursor-pointer ${ctaGradient}`}>Send Message</button>
            </form>
          </section>
        )}

        {['about', 'shipping', 'refund', 'privacy', 'terms'].includes(view) && (
          <section className="mx-auto max-w-3xl px-4 sm:px-6 py-12 space-y-4">
            <h1 className="font-serif text-3xl font-bold">{policyContent[view].title}</h1>
            <div className={`rounded-2xl border p-6 text-sm leading-relaxed whitespace-pre-line ${surfaceBg}`}>
              {policyContent[view].body}
            </div>
          </section>
        )}
      </main>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className={`relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border shadow-2xl ${surfaceBg}`}>
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              className="absolute right-4 top-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-stone-900 shadow cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="aspect-square bg-stone-200/40">
                {selectedProduct.imageUrl ? (
                  <img src={selectedProduct.imageUrl} alt={selectedProduct.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center"><Store className={`h-10 w-10 ${mutedText}`} /></div>
                )}
              </div>
              <div className="p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <p className={`text-xs font-medium ${mutedText}`}>{selectedProduct.category} · SKU: {selectedProduct.sku}</p>
                  <h2 className="font-serif text-2xl font-bold">{selectedProduct.name}</h2>
                  <div className="flex items-baseline gap-2.5 tabular-nums">
                    <span className="text-2xl font-bold">{formatInr(selectedProduct.price)}</span>
                    {selectedProduct.compareAtPrice > selectedProduct.price && (
                      <span className={`text-sm line-through ${mutedText}`}>{formatInr(selectedProduct.compareAtPrice)}</span>
                    )}
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedText}`}>{selectedProduct.description || 'Quality assured product shipped directly across India.'}</p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold">Qty:</span>
                    <div className={`inline-flex items-center rounded-xl border ${softBg}`}>
                      <button type="button" onClick={() => setModalQty((q) => Math.max(1, q - 1))} className="p-2 cursor-pointer"><Minus className="h-3.5 w-3.5" /></button>
                      <span className="w-8 text-center font-mono text-xs font-bold">{modalQty}</span>
                      <button type="button" onClick={() => setModalQty((q) => q + 1)} className="p-2 cursor-pointer"><Plus className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(selectedProduct, modalQty, true);
                        setSelectedProduct(null);
                      }}
                      className={`rounded-xl py-2.5 text-xs font-bold cursor-pointer ${ctaGradient}`}
                    >
                      Add to Cart
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        addToCart(selectedProduct, modalQty, false);
                        setSelectedProduct(null);
                        navGo('checkout');
                      }}
                      className={`rounded-xl border py-2.5 text-xs font-bold cursor-pointer ${softBg}`}
                    >
                      Buy Now
                    </button>
                  </div>
                  {waNumber && (
                    <a
                      href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Hi ${tenant.businessName}, I have a question about "${selectedProduct.name}" (${formatInr(selectedProduct.price)}).`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold text-emerald-700 ${softBg}`}
                    >
                      <MessageCircle className="h-4 w-4" />
                      Order / Ask on WhatsApp
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cart Slide-out Sidebar */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setCartOpen(false)} />
          <div className={`relative z-10 flex w-full max-w-sm flex-col justify-between p-6 shadow-2xl ${isDark ? 'bg-[#111116] text-white' : 'bg-[#fffdfa] text-[#1c1917]'}`}>
            <div className="flex items-center justify-between border-b pb-4 border-current/10">
              <h3 className="font-serif text-lg font-bold">Your Cart ({cartCount})</h3>
              <button type="button" onClick={() => setCartOpen(false)} className="cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 space-y-4">
              {cart.length === 0 ? (
                <p className={`text-sm ${mutedText}`}>Your shopping cart is empty.</p>
              ) : (
                cart.map((item) => (
                  <div key={item.product.id} className="flex gap-3">
                    {item.product.imageUrl && (
                      <img src={item.product.imageUrl} alt={item.product.name} referrerPolicy="no-referrer" className="h-16 w-16 rounded-xl object-cover shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-xs font-semibold">{item.product.name}</p>
                      <p className="mt-0.5 font-mono text-xs font-bold">{formatInr(item.product.price)}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className={`inline-flex items-center rounded-lg border ${softBg}`}>
                          <button type="button" onClick={() => updateCartQty(item.product.id, -1)} className="p-1 cursor-pointer"><Minus className="h-3 w-3" /></button>
                          <span className="w-6 text-center font-mono text-xs">{item.quantity}</span>
                          <button type="button" onClick={() => updateCartQty(item.product.id, 1)} className="p-1 cursor-pointer"><Plus className="h-3 w-3" /></button>
                        </div>
                        <button type="button" onClick={() => updateCartQty(item.product.id, -item.quantity)} className="text-red-500 cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            {cart.length > 0 && (
              <div className="border-t pt-4 space-y-3 border-current/10">
                <div className="flex justify-between text-sm font-bold tabular-nums">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatInr(subtotal)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    navGo('checkout');
                  }}
                  className={`w-full rounded-xl py-3 text-sm font-bold cursor-pointer ${ctaGradient}`}
                >
                  Proceed to Checkout
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Write Review Modal */}
      {reviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className={`relative w-full max-w-md rounded-2xl border p-6 space-y-4 ${surfaceBg}`}>
            <button type="button" onClick={() => setReviewOpen(false)} className="absolute right-4 top-4 cursor-pointer"><X className="h-4 w-4" /></button>
            <h3 className="font-serif text-xl font-bold">Write a Review</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setRevBusy(true);
                await apiFetch(`/api/sites/${encodeURIComponent(subdomain)}/reviews`, {
                  method: 'POST',
                  body: JSON.stringify({ customerName: revName, rating: revRating, comment: revComment }),
                });
                setRevDone('Thank you! Your review has been published.');
                setRevName('');
                setRevComment('');
                setRevBusy(false);
                loadStore();
              }}
              className="space-y-3"
            >
              <input required value={revName} onChange={(e) => setRevName(e.target.value)} placeholder="Your Name" className={`w-full rounded-xl border px-3 py-2 text-sm ${softBg}`} />
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRevRating(n)} className="cursor-pointer">
                    <Star className={`h-6 w-6 ${n <= revRating ? 'fill-amber-500 text-amber-500' : 'text-stone-300'}`} />
                  </button>
                ))}
              </div>
              <textarea required rows={3} value={revComment} onChange={(e) => setRevComment(e.target.value)} placeholder="Share your experience..." className={`w-full rounded-xl border px-3 py-2 text-sm ${softBg}`} />
              {revDone && <p className="text-xs font-semibold text-emerald-700">{revDone}</p>}
              <button type="submit" disabled={revBusy} className={`w-full rounded-xl py-2.5 text-sm font-bold cursor-pointer ${ctaGradient}`}>
                {revBusy ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Boutique Footer (synced with store logo, name, WhatsApp, email, policies & socials) */}
      <footer className={`mt-12 border-t ${isDark ? 'bg-[#0d0d11] border-[#2b2b34]' : 'bg-[#f2ece3] border-[#e9e2d6]'}`}>
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid grid-cols-1 gap-8 md:grid-cols-4 text-xs">
          <div className="space-y-3 md:col-span-2">
            <div className="flex items-center gap-2.5">
              {tenant.logoUrl && <img src={tenant.logoUrl} alt={tenant.businessName} referrerPolicy="no-referrer" className="h-8 w-8 rounded-lg object-contain" />}
              <span className="font-serif text-lg font-bold">{tenant.businessName}</span>
            </div>
            <p className={`max-w-md leading-relaxed ${mutedText}`}>{tenant.aboutUs || tenant.storeTagline}</p>
            <div className="flex items-center gap-3 pt-1">
              {tenant.instagramUrl && <a href={tenant.instagramUrl} target="_blank" rel="noreferrer"><Instagram className="h-4 w-4" /></a>}
              {tenant.youtubeUrl && <a href={tenant.youtubeUrl} target="_blank" rel="noreferrer"><Youtube className="h-4 w-4" /></a>}
              {tenant.facebookUrl && <a href={tenant.facebookUrl} target="_blank" rel="noreferrer"><Facebook className="h-4 w-4" /></a>}
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-bold uppercase tracking-wider">Quick Links</p>
            <ul className={`space-y-1.5 ${mutedText}`}>
              <li><button type="button" onClick={() => navGo('shop')} className="hover:underline cursor-pointer">Shop All</button></li>
              <li><button type="button" onClick={() => navGo('about')} className="hover:underline cursor-pointer">About Us</button></li>
              <li><button type="button" onClick={() => navGo('contact')} className="hover:underline cursor-pointer">Contact Us</button></li>
              <li><button type="button" onClick={() => navGo('shipping')} className="hover:underline cursor-pointer">Shipping Policy</button></li>
              <li><button type="button" onClick={() => navGo('refund')} className="hover:underline cursor-pointer">Refund Policy</button></li>
              <li><button type="button" onClick={() => navGo('privacy')} className="hover:underline cursor-pointer">Privacy Policy</button></li>
              <li><button type="button" onClick={() => navGo('terms')} className="hover:underline cursor-pointer">Terms &amp; Conditions</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-bold uppercase tracking-wider">Get in Touch</p>
            <div className={`space-y-1.5 ${mutedText}`}>
              {waNumber && (
                <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:underline">
                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                  +{waNumber}
                </a>
              )}
              {tenant.supportEmail && (
                <a href={`mailto:${tenant.supportEmail}`} className="flex items-center gap-1.5 hover:underline">
                  <Mail className="h-3.5 w-3.5" />
                  {tenant.supportEmail}
                </a>
              )}
              <button type="button" onClick={() => onGoAdminLogin(tenant.subdomain)} className="block pt-2 font-semibold text-[#d62976] hover:underline cursor-pointer">
                Store Admin Login →
              </button>
            </div>
          </div>
        </div>
        <div className={`border-t border-current/10 py-4 text-center text-[11px] ${mutedText}`}>
          © {new Date().getFullYear()} {tenant.businessName} · Powered by{' '}
          <button type="button" onClick={onBackShopCom} className="font-semibold hover:underline cursor-pointer">
            ShopCom (shopcom.in)
          </button>
        </div>
      </footer>
    </div>
  );
};
