import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Facebook,
  Heart,
  Info,
  Instagram,
  Layers,
  Lock,
  Mail,
  Menu,
  MessageCircle,
  Minus,
  Phone,
  Play,
  Plus,
  RefreshCcw,
  Search,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Star,
  Store,
  Trash2,
  Truck,
  X,
  Youtube,
  FileText,
  Home,
} from 'lucide-react';
import type { ClientProduct, FrontendTheme, HomepageSection, HomepageSlide, StorefrontPayload } from '../types';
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
  previewData?: StorefrontPayload;
  themeOverride?: FrontendTheme;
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

function formatPhoneDisplay(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 12 && d.startsWith('91')) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  if (d.length === 10) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  return `+${d}`;
}

const HorizontalCarouselStage: React.FC<{
  isDark: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ isDark, className = '', children }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const scrollTrack = (dir: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(260, el.clientWidth * 0.72), behavior: 'smooth' });
  };

  const arrowCls = isDark
    ? 'border-white/20 bg-[#0b0b10]/80 text-white hover:bg-[#181822]'
    : 'border-[#d6cbb9] bg-[#fffdfa]/95 text-[#1c1917] hover:bg-[#1c1917] hover:text-white hover:border-[#1c1917]';

  return (
    <div className="relative w-full">
      <button
        type="button"
        onClick={() => scrollTrack(-1)}
        aria-label="Scroll left"
        className={`hidden md:flex absolute -left-3 top-1/2 -translate-y-1/2 z-10 h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md shadow-lg transition cursor-pointer ${arrowCls}`}
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <div
        ref={trackRef}
        className={`flex flex-nowrap overflow-x-auto scroll-smooth no-scrollbar ${className}`}
      >
        {children}
      </div>
      <button
        type="button"
        onClick={() => scrollTrack(1)}
        aria-label="Scroll right"
        className={`hidden md:flex absolute -right-3 top-1/2 -translate-y-1/2 z-10 h-10 w-10 items-center justify-center rounded-full border backdrop-blur-md shadow-lg transition cursor-pointer ${arrowCls}`}
      >
        <ChevronRight className="h-5 w-5" />
      </button>
    </div>
  );
};

export const EcommerceStorefront: React.FC<EcommerceStorefrontProps> = ({
  subdomain,
  previewData,
  themeOverride,
  onGoAdminLogin,
  onBackShopCom,
}) => {
  const [data, setData] = useState<StorefrontPayload | null>(previewData || null);
  const [loading, setLoading] = useState(!previewData);
  const [error, setError] = useState('');

  const [view, setView] = useState<StoreView>('home');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [sortBy, setSortBy] = useState<'featured' | 'price_asc' | 'price_desc' | 'discount'>('featured');
  const [selectedProduct, setSelectedProduct] = useState<ClientProduct | null>(null);
  const [modalQty, setModalQty] = useState(1);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [addedFlashId, setAddedFlashId] = useState<string | null>(null);

  const [slideIdx, setSlideIdx] = useState<Record<string, number>>({});
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);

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
  const [revProductId, setRevProductId] = useState('');
  const [revBusy, setRevBusy] = useState(false);
  const [revDone, setRevDone] = useState('');

  // Contact form state
  const [enqName, setEnqName] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqEmail, setEnqEmail] = useState('');
  const [enqMsg, setEnqMsg] = useState('');
  const [enqDone, setEnqDone] = useState('');

  const loadStore = useCallback(async () => {
    if (previewData) {
      setData(previewData);
      setLoading(false);
      return;
    }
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
  }, [previewData, subdomain]);

  useEffect(() => {
    loadStore();
  }, [loadStore]);

  // Auto-advance multi-slide banner sections
  useEffect(() => {
    if (!data) return;
    const bannerSections = data.sections.filter(
      (s) => s.sectionType === 'banner' && (s.config?.slides?.length || 0) > 1
    );
    if (bannerSections.length === 0) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => {
        const next = { ...prev };
        for (const s of bannerSections) {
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
    setAddedFlashId(product.id);
    window.setTimeout(() => setAddedFlashId((id) => (id === product.id ? null : id)), 1200);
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

  const searchResults = useMemo(() => {
    if (!data || !searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return data.products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [data, searchQuery]);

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
      <div className="flex min-h-screen items-center justify-center bg-[#08080b] text-sm text-zinc-400">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-700 border-t-pink-500" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#08080b] px-6 text-center text-white">
        <Store className="h-10 w-10 text-zinc-500" />
        <p className="text-base font-semibold">{error || 'Storefront not found.'}</p>
        <button
          type="button"
          onClick={onBackShopCom}
          className="rounded-xl ig-gradient px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
        >
          Back to ShopCom
        </button>
      </div>
    );
  }

  const { tenant, products, categories, sections, coupons, reviews } = data;
  const effectiveTheme: FrontendTheme = themeOverride || (tenant.frontendTheme === 'light' ? 'light' : 'dark');
  const isDark = effectiveTheme === 'dark';

  const waDigits = (tenant.supportPhone || '').replace(/\D/g, '');
  const waNumber = waDigits.length === 10 ? `91${waDigits}` : waDigits;

  // Dual theme tokens directly mapped from imaginarygifts/website css/homepage.css & css/frontend-theme.css
  const pageCls = isDark
    ? 'bg-[#08080b] text-white'
    : 'bg-[#f8f5f0] text-[#1c1917]';
  const cardCls = isDark
    ? 'bg-[#17171d] border-[#2b2b34] text-white'
    : 'bg-white border-[#e9e2d6] text-[#1c1917] shadow-[0_6px_20px_rgba(45,31,16,0.05)]';
  const softCls = isDark
    ? 'bg-[#0d0d11] border-[#2b2b34] text-white'
    : 'bg-[#faf7f2] border-[#d6cbb9] text-[#1c1917]';
  const mutedCls = isDark ? 'text-[#a5a5ae]' : 'text-[#6b6258]';
  const priceAccentCls = isDark ? 'text-[#00f59b]' : 'text-[#047857]';
  const topbarCls = isDark
    ? 'bg-[#050505] border-white/12 text-white'
    : 'bg-[#fffdfa]/92 border-[#e9e2d6] text-[#1c1917] backdrop-blur-md shadow-[0_4px_20px_rgba(45,31,16,0.04)]';

  const navGo = (next: StoreView, cat?: string) => {
    setView(next);
    if (cat !== undefined) setActiveCategory(cat);
    setSidebarOpen(false);
    setSearchOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Exact product card design from imaginarygifts/website css/homepage.css
  const renderProductCard = (p: ClientProduct, isCarouselCard = false) => {
    const discountPct =
      p.compareAtPrice > p.price ? Math.round(((p.compareAtPrice - p.price) / p.compareAtPrice) * 100) : 0;
    const wished = wishlist.includes(p.id);
    const addedFlash = addedFlashId === p.id;
    const outOfStock = p.stock <= 0;

    return (
      <div
        key={p.id}
        className={`relative overflow-hidden border transition-all duration-200 hover:-translate-y-0.5 ${
          isDark ? 'rounded-[22px] hover:border-[#3b3b46]' : 'rounded-[16px] hover:border-[#d6cbb9] hover:shadow-[0_14px_32px_rgba(45,31,16,0.1)]'
        } ${cardCls} ${isCarouselCard ? 'flex-none w-[170px] sm:w-[250px]' : 'flex flex-col justify-between'}`}
      >
        <div className={`relative w-full aspect-square overflow-hidden ${isDark ? 'bg-[#202027]' : 'bg-[#f2ece3]'}`}>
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
                className="h-full w-full object-cover"
              />
            ) : (
              <div className={`flex h-full w-full items-center justify-center text-xs ${mutedCls}`}>
                <Store className="h-8 w-8 opacity-40" />
              </div>
            )}
          </button>

          {discountPct > 0 && (
            <span
              className={`absolute left-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full text-[9px] font-black leading-none text-center shadow ${
                isDark
                  ? 'bg-[#00f59b] text-[#001b12]'
                  : 'bg-gradient-to-br from-[#065f46] to-[#047857] text-white'
              }`}
            >
              -{discountPct}%
            </span>
          )}

          <button
            type="button"
            onClick={() => toggleWishlist(p.id)}
            aria-label="Toggle wishlist"
            className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#333] shadow-[0_4px_14px_rgba(0,0,0,0.18)] cursor-pointer"
          >
            <Heart className={`h-4 w-4 ${wished ? 'fill-[#e91e63] text-[#e91e63]' : 'text-zinc-700'}`} />
          </button>
        </div>

        <div className={`p-3 ${isDark ? 'bg-[#17171d]' : 'bg-white'}`}>
          <button
            type="button"
            onClick={() => {
              setSelectedProduct(p);
              setModalQty(1);
            }}
            className="block w-full text-left line-clamp-2 min-h-[42px] sm:min-h-[48px] text-[14px] sm:text-[16px] font-bold leading-snug hover:underline cursor-pointer"
          >
            {p.name}
          </button>

          <div className="mt-2 flex flex-wrap items-center gap-2 tabular-nums">
            <span className="text-[17px] sm:text-[19px] font-black">{formatInr(p.price)}</span>
            {p.compareAtPrice > p.price && (
              <span className={`text-[13px] line-through ${isDark ? 'text-[#777780]' : 'text-[#8c8277]'}`}>
                {formatInr(p.compareAtPrice)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() => addToCart(p, 1, true)}
            className={`mt-3 flex w-full min-h-[42px] items-center justify-center rounded-[12px] text-[11px] sm:text-[12px] font-black uppercase tracking-wider text-white transition cursor-pointer disabled:cursor-not-allowed disabled:bg-zinc-700 ${
              addedFlash
                ? 'bg-[#15803d] shadow-[0_5px_15px_rgba(21,128,61,0.3)]'
                : 'ig-gradient shadow-[0_5px_15px_rgba(214,41,118,0.22)] hover:opacity-95'
            }`}
          >
            {outOfStock ? 'Out of Stock' : addedFlash ? 'Added!' : 'Add to Cart'}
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
          <section key={sec.id} className="mx-auto max-w-[1280px] px-3 pt-8 pb-6 text-center">
            {cfg.badge && (
              <span
                className={`mb-2.5 inline-block rounded-full px-3.5 py-1.5 text-[11px] font-bold tracking-wider uppercase ${
                  isDark
                    ? 'bg-[#1d1d24] text-[#ff5fa2]'
                    : 'bg-[#fdf2f8] border border-[#fbcfe8] text-[#be185d]'
                }`}
              >
                {cfg.badge}
              </span>
            )}
            <h2
              className="text-[26px] sm:text-[32px] font-bold uppercase leading-tight"
              style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
            >
              {sec.title}
            </h2>
            {sec.subtitle && (
              <p className={`mx-auto mt-2 max-w-[650px] text-[13px] leading-relaxed ${mutedCls}`}>
                {sec.subtitle}
              </p>
            )}
          </section>
        );

      case 'banner': {
        const slides: HomepageSlide[] =
          cfg.slides && cfg.slides.length > 0
            ? cfg.slides
            : [{ imageUrl: cfg.imageUrl || '', title: sec.title, subtitle: sec.subtitle, ctaLabel: sec.ctaLabel }];
        const active = (slideIdx[sec.id] || 0) % slides.length;
        const current = slides[active];
        const align = cfg.align === 'left' ? 'items-start text-left' : 'items-center text-center';

        return (
          <section key={sec.id} className="mx-auto max-w-[1280px] px-3 pt-4 pb-7">
            <div
              className={`relative w-full overflow-hidden rounded-[22px] border ${
                isDark
                  ? 'bg-[#15151a] border-[#303038]'
                  : 'bg-[#f2ece3] border-[#e9e2d6] shadow-[0_18px_42px_rgba(45,31,16,0.12)]'
              }`}
            >
              <div className="relative w-full aspect-[16/10] sm:aspect-[16/7] overflow-hidden">
                {current.imageUrl ? (
                  <img
                    src={current.imageUrl}
                    alt={current.title || sec.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className={`flex h-full w-full items-center justify-center ${isDark ? 'bg-[#18181f]' : 'bg-[#f2ece3]'}`}>
                    <Store className={`h-14 w-14 opacity-30 ${mutedCls}`} />
                  </div>
                )}

                <div
                  className={`absolute inset-0 flex flex-col justify-center p-5 sm:p-10 text-white bg-gradient-to-t from-black/70 via-black/35 to-black/15 ${align}`}
                >
                  {cfg.badge && (
                    <span className="mb-2 inline-block rounded-full bg-white/15 backdrop-blur px-3 py-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-widest border border-white/25">
                      {cfg.badge}
                    </span>
                  )}
                  <h2
                    className="max-w-[85%] text-[22px] sm:text-[38px] lg:text-[44px] font-extrabold leading-tight drop-shadow"
                    style={!isDark ? { fontFamily: "'Playfair Display', Georgia, serif" } : undefined}
                  >
                    {current.title || sec.title}
                  </h2>
                  {(current.subtitle || sec.subtitle) && (
                    <p className="mt-2 max-w-[85%] sm:max-w-xl text-[12px] sm:text-[15px] text-white/90 leading-relaxed">
                      {current.subtitle || sec.subtitle}
                    </p>
                  )}
                  {(current.ctaLabel || sec.ctaLabel) && (
                    <button
                      type="button"
                      onClick={() => navGo('shop')}
                      className="mt-4 inline-flex items-center justify-center rounded-[12px] ig-gradient px-5 py-2.5 text-[12px] font-extrabold text-white shadow-[0_5px_18px_rgba(214,41,118,0.3)] hover:opacity-95 cursor-pointer"
                    >
                      {current.ctaLabel || sec.ctaLabel}
                    </button>
                  )}
                </div>

                {slides.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setSlideIdx((p) => ({ ...p, [sec.id]: (active - 1 + slides.length) % slides.length }))}
                      aria-label="Previous slide"
                      className="absolute left-3 top-1/2 -translate-y-1/2 z-10 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-black/55 border border-white/20 text-white cursor-pointer"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlideIdx((p) => ({ ...p, [sec.id]: (active + 1) % slides.length }))}
                      aria-label="Next slide"
                      className="absolute right-3 top-1/2 -translate-y-1/2 z-10 flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-black/55 border border-white/20 text-white cursor-pointer"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex gap-1.5">
                      {slides.map((_, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setSlideIdx((p) => ({ ...p, [sec.id]: i }))}
                          aria-label={`Go to slide ${i + 1}`}
                          className={`h-[7px] rounded-full transition-all cursor-pointer ${
                            i === active ? 'w-[18px] bg-white' : 'w-[7px] bg-white/60'
                          }`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        );
      }

      case 'imageCarousel': {
        const slides = cfg.slides && cfg.slides.length > 0 ? cfg.slides : [];
        if (slides.length === 0) return null;
        return (
          <section key={sec.id} className="mx-auto max-w-[1280px] px-3 pt-7 pb-8">
            <div className="mb-4 flex items-center justify-between px-1">
              <h2
                className="text-[22px] sm:text-[26px] font-bold"
                style={!isDark ? { fontFamily: "'Playfair Display', Georgia, serif" } : undefined}
              >
                {sec.title}
              </h2>
              {sec.ctaLabel && (
                <button
                  type="button"
                  onClick={() => navGo('shop')}
                  className="text-xs font-bold ig-gradient text-white px-3 py-1.5 rounded-full cursor-pointer"
                >
                  {sec.ctaLabel}
                </button>
              )}
            </div>
            <HorizontalCarouselStage isDark={isDark} className="gap-3.5 pb-1">
              {slides.map((sl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => navGo('shop')}
                  className="flex-none w-[44%] sm:w-[calc(25%-11px)] text-center cursor-pointer group"
                >
                  <div
                    className={`w-full aspect-square overflow-hidden rounded-[18px] border ${
                      isDark ? 'bg-[#18181e] border-[#2b2b34]' : 'bg-white border-[#e9e2d6] shadow-[0_6px_20px_rgba(45,31,16,0.05)]'
                    }`}
                  >
                    <img
                      src={sl.imageUrl}
                      alt={sl.title || sec.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  {(sl.title || sl.subtitle) && (
                    <p className={`mt-2 min-h-[30px] text-[12px] font-semibold leading-snug ${isDark ? 'text-white' : 'text-[#1c1917]'}`}>
                      {sl.title || sl.subtitle}
                    </p>
                  )}
                </button>
              ))}
            </HorizontalCarouselStage>
          </section>
        );
      }

      case 'productCarousel': {
        const limit = cfg.limit || 8;
        const list = (cfg.category ? products.filter((p) => p.category === cfg.category) : products).slice(0, limit);
        if (list.length === 0) return null;
        return (
          <section key={sec.id} className="mx-auto max-w-[1280px] px-3 pt-7 pb-9">
            {/* Signature gradient rounded-top header bar from imaginarygifts/website */}
            <div
              className={`rounded-t-[20px] px-4 py-5 text-center ${
                isDark
                  ? 'ig-gradient'
                  : 'light-carousel-heading shadow-[0_8px_24px_rgba(45,23,34,0.16)]'
              }`}
            >
              <h2 className="text-[20px] sm:text-[25px] font-black uppercase tracking-[1px] text-white">
                {sec.title}
              </h2>
            </div>

            <div
              className={`rounded-b-[20px] border border-t-0 p-2.5 sm:p-4 ${
                isDark
                  ? 'bg-[#0d0d11] border-[#26262d]'
                  : 'bg-white border-[#e9e2d6] shadow-[0_12px_34px_rgba(45,31,16,0.06)]'
              }`}
            >
              <HorizontalCarouselStage isDark={isDark} className="gap-3.5 py-1">
                {list.map((p) => renderProductCard(p, true))}
              </HorizontalCarouselStage>
            </div>
          </section>
        );
      }

      case 'youtubeCarousel': {
        const vids = (cfg.youtubeUrls || []).map(getYouTubeEmbedId).filter((v): v is string => Boolean(v));
        if (vids.length === 0) return null;
        return (
          <section key={sec.id} className="mx-auto max-w-[1280px] px-3 pt-8 pb-10">
            <div className="mb-4 text-center sm:text-left px-1">
              <h2
                className="text-[22px] sm:text-[28px] font-bold"
                style={!isDark ? { fontFamily: "'Playfair Display', Georgia, serif" } : undefined}
              >
                {sec.title}
              </h2>
              {sec.subtitle && <p className={`mt-1 text-[13px] ${mutedCls}`}>{sec.subtitle}</p>}
            </div>

            <HorizontalCarouselStage isDark={isDark} className="gap-2.5 pb-1">
              {vids.map((vid, i) => {
                const key = `${sec.id}_${vid}_${i}`;
                const isPlaying = playingVideoId === key;
                return (
                  <div
                    key={key}
                    className={`relative flex-none w-[70%] sm:w-[31%] lg:w-[23.5%] aspect-[9/16] overflow-hidden rounded-[18px] bg-black border ${
                      isDark ? 'border-[#222]' : 'border-[#e9e2d6] shadow-[0_6px_20px_rgba(45,31,16,0.08)]'
                    }`}
                  >
                    {isPlaying ? (
                      <iframe
                        src={`https://www.youtube.com/embed/${vid}?autoplay=1&rel=0`}
                        title={`${sec.title} video ${i + 1}`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="h-full w-full"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPlayingVideoId(key)}
                        className="group relative block h-full w-full cursor-pointer"
                        aria-label={`Play video ${i + 1}`}
                      >
                        <img
                          src={`https://img.youtube.com/vi/${vid}/hqdefault.jpg`}
                          alt={`${sec.title} thumbnail ${i + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/40 transition">
                          <span className="flex h-14 w-14 items-center justify-center rounded-full ig-gradient text-white shadow-xl">
                            <Play className="h-6 w-6 fill-white ml-0.5" />
                          </span>
                        </div>
                      </button>
                    )}
                  </div>
                );
              })}
            </HorizontalCarouselStage>
          </section>
        );
      }

      case 'reviewCarousel': {
        const list = reviews.slice(0, cfg.limit || 6);
        return (
          <section key={sec.id} className="mx-auto max-w-[1280px] px-3 pt-8 pb-10">
            <div className="mb-4 text-center px-1">
              <h2
                className="text-[24px] sm:text-[30px] font-bold"
                style={!isDark ? { fontFamily: "'Playfair Display', Georgia, serif" } : undefined}
              >
                {sec.title}
              </h2>
              {sec.subtitle && <p className={`mt-1 text-[13px] ${mutedCls}`}>{sec.subtitle}</p>}
            </div>

            {list.length > 0 && (
              <HorizontalCarouselStage isDark={isDark} className="gap-4 py-2 pb-4">
                {list.map((r) => {
                  const linkedProduct = r.productId ? products.find((p) => p.id === r.productId) : null;
                  const initial = (r.customerName || 'C').charAt(0).toUpperCase();
                  return (
                    <div
                      key={r.id}
                      className={`flex-none w-[86%] sm:w-[390px] max-w-[420px] rounded-[24px] border p-6 ${
                        isDark
                          ? 'bg-[#17161d] border-[#28272f] text-white'
                          : 'bg-white border-[#e9e2d6] text-[#1c1917] shadow-[0_6px_20px_rgba(45,31,16,0.05)]'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 mb-4">
                        <div
                          className={`flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full text-2xl font-bold ${
                            isDark
                              ? 'bg-[#292731] text-white'
                              : 'bg-gradient-to-br from-[#f3e8d8] to-[#ebe0d0] text-[#1c1917] border border-[#d6cbb9]'
                          }`}
                        >
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[18px] font-bold">{r.customerName}</p>
                          <div className="mt-1 flex items-center gap-0.5 text-[#ffc400]">
                            {Array.from({ length: 5 }).map((_, idx) => (
                              <Star key={idx} className={`h-4 w-4 ${idx < r.rating ? 'fill-[#ffc400]' : 'opacity-25'}`} />
                            ))}
                          </div>
                        </div>
                      </div>

                      <p className={`text-[15px] sm:text-[16px] leading-relaxed ${isDark ? 'text-[#eee]' : 'text-[#44403c]'}`}>
                        “{r.comment}”
                      </p>

                      {linkedProduct && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProduct(linkedProduct);
                            setModalQty(1);
                          }}
                          className={`mt-4 flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition cursor-pointer group ${
                            isDark
                              ? 'bg-[#201f29] border-[#323140] hover:bg-[#262532] hover:border-[#4b4960]'
                              : 'bg-[#faf7f2] border-[#e9e2d6] hover:bg-[#f5efe6] hover:border-[#d6cbb9]'
                          }`}
                        >
                          {linkedProduct.imageUrl ? (
                            <img
                              src={linkedProduct.imageUrl}
                              alt={linkedProduct.name}
                              referrerPolicy="no-referrer"
                              className="h-[52px] w-[52px] rounded-[10px] object-cover shrink-0"
                            />
                          ) : (
                            <div className="flex h-[52px] w-[52px] items-center justify-center rounded-[10px] bg-black/10 shrink-0">
                              <Store className="h-5 w-5 opacity-40" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <span className={`block text-[10px] font-bold uppercase tracking-wider ${mutedCls}`}>
                              Reviewed Product
                            </span>
                            <p className="truncate text-[13px] font-bold">{linkedProduct.name}</p>
                            <div className={`mt-0.5 flex items-center gap-2 text-[13px] font-extrabold tabular-nums ${priceAccentCls}`}>
                              <span>{formatInr(linkedProduct.price)}</span>
                              {linkedProduct.compareAtPrice > linkedProduct.price && (
                                <del className={`text-[11px] font-medium ${mutedCls}`}>
                                  {formatInr(linkedProduct.compareAtPrice)}
                                </del>
                              )}
                            </div>
                          </div>
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition ${
                              isDark ? 'bg-white/10 text-white group-hover:bg-[#d62976]' : 'bg-[#e9e2d6] text-[#1c1917] group-hover:bg-[#1c1917] group-hover:text-white'
                            }`}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </HorizontalCarouselStage>
            )}

            <button
              type="button"
              onClick={() => {
                setReviewOpen(true);
                setRevDone('');
              }}
              className={`mx-auto mt-6 block rounded-full px-6 py-3 text-[15px] font-semibold shadow-lg transition hover:-translate-y-0.5 cursor-pointer ${
                isDark
                  ? 'bg-[#111] border border-white/15 text-white hover:bg-[#222]'
                  : 'bg-[#1c1917] border border-[#c88a2b]/35 text-[#fffdfa] hover:bg-[#2d2621]'
              }`}
            >
              {sec.ctaLabel || 'Write a Review'}
            </button>
          </section>
        );
      }

      case 'spacer':
        return <div key={sec.id} style={{ height: `${Math.max(12, Math.min(160, cfg.height || 40))}px` }} />;

      default:
        return null;
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (previewData) {
      setOrderDone({
        orderNumber: 'PREVIEW-ORD-1001',
        totalAmount: finalTotal,
        paymentStatus: 'preview_mode',
      });
      setCart([]);
      return;
    }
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
    <div
      className={`min-h-screen flex flex-col ${pageCls}`}
      style={!isDark ? { backgroundImage: 'radial-gradient(ellipse 95% 460px at 50% 0%, #fffdf9 0%, #f8f5f0 68%, #f3eee6 100%)' } : undefined}
    >
      {/* Trial Notice Bar (hidden in preview mode to keep preview pure) */}
      {!previewData && tenant.billingStatus === 'trial' && (
        <div className="bg-amber-900 px-4 py-1.5 text-center text-[11px] font-semibold text-amber-50">
          Free Trial Active — Live checkout unlocks once the store owner activates a paid plan.
        </div>
      )}

      {/* Running Note Marquee Bar (exact #homepageNoteBar from imaginarygifts/website) */}
      {tenant.announcementText && (
        <div
          className={`w-full h-[36px] sm:h-[38px] overflow-hidden relative flex items-center whitespace-nowrap ${
            isDark
              ? 'bg-[#FFD700] text-black'
              : 'bg-gradient-to-r from-[#1c1917] via-[#2d2621] to-[#1c1917] text-[#f9e6ba] border-b border-[#c88a2b]/25'
          }`}
        >
          <span className="storefront-marquee-track text-[14px] sm:text-[15px] font-bold leading-[38px]">
            {tenant.announcementText}
          </span>
        </div>
      )}

      {/* Exact 4-Slot Centered Topbar (.site-topbar 72px from imaginarygifts/website) */}
      <header className={`sticky top-0 z-30 h-[72px] border-b flex items-center justify-between px-3 sm:px-[18px] ${topbarCls}`}>
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          aria-label="Open menu"
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition cursor-pointer ${
            isDark ? 'hover:bg-white/10' : 'hover:bg-[#f5efe6]'
          }`}
        >
          <Menu className="h-6 w-6" />
        </button>

        <div className="flex-1 flex items-center justify-center min-w-0 px-2">
          <button
            type="button"
            onClick={() => navGo('home')}
            className="flex items-center justify-center gap-2.5 max-w-full cursor-pointer"
          >
            {tenant.logoUrl ? (
              <img
                src={tenant.logoUrl}
                alt={tenant.businessName}
                referrerPolicy="no-referrer"
                className="max-h-[40px] w-auto max-w-[190px] object-contain"
              />
            ) : (
              <span
                className="truncate text-[19px] sm:text-[21px] font-bold tracking-tight"
                style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
              >
                {tenant.businessName}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Search products"
            className={`flex h-12 w-12 items-center justify-center rounded-xl transition cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-[#f5efe6]'
            }`}
          >
            <Search className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label="Shopping Cart"
            className={`relative flex h-12 w-12 items-center justify-center rounded-xl transition cursor-pointer ${
              isDark ? 'hover:bg-white/10' : 'hover:bg-[#f5efe6]'
            }`}
          >
            <ShoppingCart className="h-5 w-5" />
            <span
              className={`absolute right-1.5 top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold text-white ${
                isDark
                  ? 'ig-gradient'
                  : 'bg-gradient-to-br from-[#e11d48] to-[#c026d3] border-2 border-[#fffdfa]'
              }`}
            >
              {cartCount}
            </span>
          </button>
        </div>
      </header>

      {/* Full-Screen Search Overlay (.search-overlay from imaginarygifts/website) */}
      {searchOpen && (
        <div
          className={`fixed inset-0 z-50 flex items-start justify-center p-4 overflow-y-auto ${
            isDark ? 'bg-black/80' : 'bg-[#1c1917]/45 backdrop-blur-sm'
          }`}
          onClick={() => setSearchOpen(false)}
        >
          <div
            className={`mt-2 w-full max-w-[700px] overflow-hidden rounded-[18px] border shadow-2xl ${
              isDark ? 'bg-[#17171c] border-white/15 text-white' : 'bg-white border-[#e9e2d6] text-[#1c1917]'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-[58px] items-center justify-between border-b border-current/10 px-4">
              <span
                className="text-[18px] font-bold"
                style={!isDark ? { fontFamily: "'Playfair Display', Georgia, serif" } : undefined}
              >
                Search Products
              </span>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className={`flex h-10 w-10 items-center justify-center rounded-full cursor-pointer ${
                  isDark ? 'bg-white/10 text-white' : 'bg-[#f2ece3] text-[#1c1917]'
                }`}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="m-3.5 flex h-[54px] items-center gap-2.5 rounded-[12px] bg-white border border-stone-300 px-3">
              <Search className="h-5 w-5 text-stone-500 shrink-0" />
              <input
                autoFocus
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for products..."
                className="flex-1 bg-transparent text-[16px] text-stone-900 outline-none placeholder:text-stone-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-200 text-stone-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="max-h-[65vh] overflow-y-auto px-3.5 pb-4">
              {!searchQuery.trim() ? (
                <div className={`py-10 text-center text-sm ${mutedCls}`}>Type a product name or category to search.</div>
              ) : searchResults.length === 0 ? (
                <div className={`py-10 text-center text-sm ${mutedCls}`}>No products matched “{searchQuery}”.</div>
              ) : (
                <div className="space-y-2">
                  {searchResults.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProduct(p);
                        setModalQty(1);
                        setSearchOpen(false);
                      }}
                      className={`flex w-full items-center gap-3 rounded-[12px] p-2.5 text-left transition cursor-pointer ${
                        isDark ? 'bg-white/5 hover:bg-white/10' : 'bg-[#faf7f2] hover:bg-[#f2ece3] border border-[#e9e2d6]'
                      }`}
                    >
                      <div className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[10px] bg-stone-800/30">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center"><Store className="h-5 w-5 opacity-40" /></div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[15px] font-semibold leading-snug">{p.name}</p>
                        <p className={`mt-0.5 text-sm font-bold tabular-nums ${priceAccentCls}`}>{formatInr(p.price)}</p>
                      </div>
                      <ChevronRight className={`h-4 w-4 shrink-0 ${mutedCls}`} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Slide-out Navigation Sidebar (.site-sidebar from imaginarygifts/website) */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className={`fixed inset-0 ${isDark ? 'bg-black/65' : 'bg-[#1c1917]/40 backdrop-blur-[3px]'}`}
            onClick={() => setSidebarOpen(false)}
          />
          <aside
            className={`relative z-10 flex w-[min(320px,86vw)] flex-col justify-between overflow-y-auto shadow-2xl ${
              isDark ? 'bg-[#15151a] text-white' : 'bg-[#fffdfa] text-[#1c1917] border-r border-[#e9e2d6]'
            }`}
          >
            <div>
              <div
                className={`flex min-h-[72px] items-center justify-between px-[18px] border-b ${
                  isDark ? 'border-white/10' : 'border-[#e9e2d6] bg-gradient-to-b from-[#faf6ef] to-[#fffdfa]'
                }`}
              >
                <strong
                  className="truncate text-[18px]"
                  style={!isDark ? { fontFamily: "'Playfair Display', Georgia, serif" } : undefined}
                >
                  {tenant.businessName}
                </strong>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Close menu"
                  className={`flex h-10 w-10 items-center justify-center rounded-full cursor-pointer ${
                    isDark ? 'text-white hover:bg-white/10' : 'bg-[#f2ece3] text-[#1c1917]'
                  }`}
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="text-[15px]">
                {[
                  { label: 'Home', v: 'home' as StoreView, icon: <Home className="h-[18px] w-[18px]" /> },
                  { label: 'Shop', v: 'shop' as StoreView, icon: <ShoppingBag className="h-[18px] w-[18px]" /> },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navGo(item.v)}
                    className={`flex w-full min-h-[54px] items-center gap-4 px-[18px] border-b transition cursor-pointer ${
                      isDark ? 'border-white/5 hover:bg-white/5' : 'border-[#f3ede4] hover:bg-[#f5efe6]'
                    }`}
                  >
                    <span className={isDark ? 'text-zinc-300' : 'text-[#8b7b6a]'}>{item.icon}</span>
                    <span className="font-medium">{item.label}</span>
                  </button>
                ))}

                {/* Expandable Categories */}
                {categories.length > 0 && (
                  <div className={`border-b ${isDark ? 'border-white/5' : 'border-[#f3ede4]'}`}>
                    <button
                      type="button"
                      onClick={() => setCategoriesOpen((o) => !o)}
                      className={`flex w-full min-h-[54px] items-center justify-between px-[18px] transition cursor-pointer ${
                        isDark ? 'hover:bg-white/5' : 'hover:bg-[#f5efe6]'
                      }`}
                    >
                      <span className="flex items-center gap-4 font-medium">
                        <Layers className={`h-[18px] w-[18px] ${isDark ? 'text-zinc-300' : 'text-[#8b7b6a]'}`} />
                        Categories
                      </span>
                      <ChevronDown className={`h-4 w-4 transition-transform ${categoriesOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {categoriesOpen && (
                      <div className={isDark ? 'bg-black/25' : 'bg-[#faf7f2]'}>
                        {categories.map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => navGo('shop', cat)}
                            className={`block w-full py-2.5 pl-[52px] pr-4 text-left text-[14px] cursor-pointer ${
                              isDark ? 'text-zinc-200 hover:bg-white/5' : 'text-[#292524] hover:bg-[#f5efe6]'
                            }`}
                          >
                            {cat}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {[
                  { label: `Wishlist (${wishlist.length})`, v: 'wishlist' as StoreView, icon: <Heart className="h-[18px] w-[18px]" /> },
                  { label: 'About Us', v: 'about' as StoreView, icon: <Info className="h-[18px] w-[18px]" /> },
                  { label: 'Contact Us', v: 'contact' as StoreView, icon: <Phone className="h-[18px] w-[18px]" /> },
                  { label: 'Terms & Conditions', v: 'terms' as StoreView, icon: <FileText className="h-[18px] w-[18px]" /> },
                  { label: 'Privacy Policy', v: 'privacy' as StoreView, icon: <Lock className="h-[18px] w-[18px]" /> },
                  { label: 'Refund Policy', v: 'refund' as StoreView, icon: <RefreshCcw className="h-[18px] w-[18px]" /> },
                  { label: 'Shipping Policy', v: 'shipping' as StoreView, icon: <Truck className="h-[18px] w-[18px]" /> },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navGo(item.v)}
                    className={`flex w-full min-h-[54px] items-center gap-4 px-[18px] border-b transition cursor-pointer ${
                      isDark ? 'border-white/5 hover:bg-white/5' : 'border-[#f3ede4] hover:bg-[#f5efe6]'
                    }`}
                  >
                    <span className={isDark ? 'text-zinc-300' : 'text-[#8b7b6a]'}>{item.icon}</span>
                    <span className="font-medium">{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>

            <div className="p-4 border-t border-current/10">
              <button
                type="button"
                onClick={() => onGoAdminLogin(tenant.subdomain)}
                className="flex w-full items-center justify-center gap-2 rounded-[12px] ig-gradient py-2.5 text-xs font-bold text-white cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                Store Admin Login
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* MAIN CONTENT */}
      <main className="flex-1">
        {view === 'home' && (
          <div>
            {sections.length > 0 ? (
              sections.map(renderSection)
            ) : (
              <section className="mx-auto max-w-[1280px] px-4 py-16 text-center space-y-4">
                <h1
                  className="text-4xl font-bold"
                  style={{ fontFamily: "'Playfair Display', Georgia, serif" }}
                >
                  {tenant.businessName}
                </h1>
                <p className={`text-sm ${mutedCls}`}>{tenant.storeTagline || 'Explore our latest products below.'}</p>
                <button
                  type="button"
                  onClick={() => navGo('shop')}
                  className="rounded-[12px] ig-gradient px-6 py-3 text-sm font-bold text-white cursor-pointer"
                >
                  Shop All Products
                </button>
              </section>
            )}
            {!sections.some((s) => s.sectionType === 'productCarousel') && products.length > 0 && (
              <section className="mx-auto max-w-[1280px] px-3 py-8">
                <div className={`rounded-t-[20px] px-4 py-5 text-center ${isDark ? 'ig-gradient' : 'light-carousel-heading'}`}>
                  <h2 className="text-[22px] sm:text-[25px] font-black uppercase tracking-[1px] text-white">
                    Featured Products
                  </h2>
                </div>
                <div className={`rounded-b-[20px] border border-t-0 p-3 sm:p-4 ${isDark ? 'bg-[#0d0d11] border-[#26262d]' : 'bg-white border-[#e9e2d6]'}`}>
                  <HorizontalCarouselStage isDark={isDark} className="gap-3.5 py-1">
                    {products.slice(0, 8).map((p) => renderProductCard(p, true))}
                  </HorizontalCarouselStage>
                </div>
              </section>
            )}
          </div>
        )}

        {view === 'shop' && (
          <section className="mx-auto max-w-[1280px] px-3 sm:px-6 py-10 space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
                  All Products
                </h1>
                <p className={`mt-1 text-xs ${mutedCls}`}>{filteredProducts.length} items available</p>
              </div>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className={`rounded-xl border px-3 py-2 text-xs font-medium ${cardCls}`}
              >
                <option value="featured">Sort: Featured</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="discount">Biggest Discount</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer ${
                  activeCategory === 'all' ? 'ig-gradient text-white' : `border ${cardCls}`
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
                    activeCategory === cat ? 'ig-gradient text-white' : `border ${cardCls}`
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-4">
              {filteredProducts.map((p) => renderProductCard(p, false))}
            </div>
          </section>
        )}

        {view === 'wishlist' && (
          <section className="mx-auto max-w-[1280px] px-3 sm:px-6 py-10 space-y-6">
            <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
              Your Wishlist
            </h1>
            {wishlist.length === 0 ? (
              <p className={`text-sm ${mutedCls}`}>No saved items yet. Tap the heart icon on any product to save it here.</p>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-4">
                {products.filter((p) => wishlist.includes(p.id)).map((p) => renderProductCard(p, false))}
              </div>
            )}
          </section>
        )}

        {view === 'checkout' && (
          <section className="mx-auto max-w-5xl px-4 py-10">
            <h1 className="text-3xl font-bold mb-6" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
              Secure Checkout
            </h1>
            {orderDone ? (
              <div className={`rounded-2xl border p-8 text-center space-y-3 ${cardCls}`}>
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
                <h2 className="text-2xl font-bold">Order Confirmed!</h2>
                <p className={`text-sm ${mutedCls}`}>
                  Order <span className="font-mono font-bold text-current">{orderDone.orderNumber}</span> placed for{' '}
                  <span className="font-mono font-bold text-current">{formatInr(orderDone.totalAmount)}</span> ({orderDone.paymentStatus}).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOrderDone(null);
                    navGo('home');
                  }}
                  className="mt-2 rounded-xl ig-gradient px-6 py-2.5 text-xs font-bold text-white cursor-pointer"
                >
                  Continue Shopping
                </button>
              </div>
            ) : cart.length === 0 ? (
              <div className={`rounded-2xl border p-8 text-center space-y-3 ${cardCls}`}>
                <p className={`text-sm ${mutedCls}`}>Your cart is empty.</p>
                <button type="button" onClick={() => navGo('shop')} className="rounded-xl ig-gradient px-5 py-2.5 text-xs font-bold text-white cursor-pointer">
                  Browse Products
                </button>
              </div>
            ) : (
              <form onSubmit={handleCheckoutSubmit} className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className={`lg:col-span-7 rounded-2xl border p-6 space-y-4 ${cardCls}`}>
                  <h2 className="text-lg font-bold">Delivery Details</h2>
                  <input required value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="Full Name" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softCls}`} />
                  <input required type="tel" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="10-digit WhatsApp Phone" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono ${softCls}`} />
                  <textarea required rows={3} value={custAddress} onChange={(e) => setCustAddress(e.target.value)} placeholder="Full Shipping Address, City, State" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softCls}`} />
                  <input required value={custPincode} onChange={(e) => setCustPincode(e.target.value)} placeholder="PIN Code (6 digits)" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono ${softCls}`} />

                  <h3 className="text-lg font-bold pt-2">Payment Method</h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setPayChoice('online')}
                      className={`rounded-xl border py-3 px-3 cursor-pointer ${payChoice === 'online' ? 'border-[#d62976] bg-[#d62976]/15' : softCls}`}
                    >
                      Online (Razorpay)
                    </button>
                    {tenant.codEnabled && (
                      <button
                        type="button"
                        onClick={() => setPayChoice('cod')}
                        className={`rounded-xl border py-3 px-3 cursor-pointer ${payChoice === 'cod' ? 'border-[#d62976] bg-[#d62976]/15' : softCls}`}
                      >
                        Cash on Delivery
                      </button>
                    )}
                    {tenant.advancePaymentEnabled && (
                      <button
                        type="button"
                        onClick={() => setPayChoice('advance')}
                        className={`rounded-xl border py-3 px-3 cursor-pointer ${payChoice === 'advance' ? 'border-[#d62976] bg-[#d62976]/15' : softCls}`}
                      >
                        Partial Advance
                      </button>
                    )}
                  </div>

                  {checkoutError && (
                    <p className="rounded-xl border border-red-400/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
                      {checkoutError}
                    </p>
                  )}
                </div>

                <div className={`lg:col-span-5 rounded-2xl border p-6 space-y-4 h-fit ${cardCls}`}>
                  <h2 className="text-lg font-bold">Order Summary</h2>
                  <div className="divide-y divide-current/10 text-xs">
                    {cart.map((item) => (
                      <div key={item.product.id} className="py-2.5 flex justify-between gap-2">
                        <span>{item.quantity}x {item.product.name}</span>
                        <span className="font-mono tabular-nums">{formatInr(item.product.price * item.quantity)}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-current/10">
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="Coupon code"
                        className={`flex-1 rounded-xl border px-3 py-2 text-xs font-mono ${softCls}`}
                      />
                      <button type="button" onClick={handleApplyCoupon} className={`rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer ${softCls}`}>
                        Apply
                      </button>
                    </div>
                    {couponMsg && <p className={`text-[11px] font-medium ${priceAccentCls}`}>{couponMsg}</p>}
                    {coupons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {coupons.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setCouponInput(c.code)}
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono cursor-pointer ${softCls}`}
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
                      <div className={`flex justify-between ${priceAccentCls}`}><span>Coupon ({appliedCoupon})</span><span className="font-mono">-{formatInr(couponDiscount)}</span></div>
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
                    className="w-full rounded-xl ig-gradient py-3 text-sm font-bold text-white disabled:opacity-50 cursor-pointer"
                  >
                    {checkoutBusy ? 'Placing Order...' : `Place Order · ${formatInr(finalTotal)}`}
                  </button>
                </div>
              </form>
            )}
          </section>
        )}

        {view === 'contact' && (
          <section className="mx-auto max-w-3xl px-4 py-12 space-y-6">
            <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
              Contact {tenant.businessName}
            </h1>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!previewData) {
                  await apiFetch(`/api/sites/${encodeURIComponent(subdomain)}/enquiries`, {
                    method: 'POST',
                    body: JSON.stringify({ name: enqName, phone: enqPhone, email: enqEmail, message: enqMsg }),
                  });
                }
                setEnqDone(previewData ? 'Preview mode: enquiry captured locally.' : 'Message sent! We will reply on WhatsApp shortly.');
                setEnqName('');
                setEnqPhone('');
                setEnqEmail('');
                setEnqMsg('');
              }}
              className={`rounded-2xl border p-6 space-y-4 ${cardCls}`}
            >
              <input required value={enqName} onChange={(e) => setEnqName(e.target.value)} placeholder="Your Name" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softCls}`} />
              <input required value={enqPhone} onChange={(e) => setEnqPhone(e.target.value)} placeholder="WhatsApp Number" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm font-mono ${softCls}`} />
              <input type="email" value={enqEmail} onChange={(e) => setEnqEmail(e.target.value)} placeholder="Email (optional)" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softCls}`} />
              <textarea required rows={4} value={enqMsg} onChange={(e) => setEnqMsg(e.target.value)} placeholder="How can we help you?" className={`w-full rounded-xl border px-3.5 py-2.5 text-sm ${softCls}`} />
              {enqDone && <p className={`text-xs font-semibold ${priceAccentCls}`}>{enqDone}</p>}
              <button type="submit" className="rounded-xl ig-gradient px-6 py-2.5 text-sm font-bold text-white cursor-pointer">
                Send Message
              </button>
            </form>
          </section>
        )}

        {['about', 'shipping', 'refund', 'privacy', 'terms'].includes(view) && (
          <section className="mx-auto max-w-3xl px-4 py-12 space-y-4">
            <h1 className="text-3xl font-bold" style={{ fontFamily: "'Playfair Display', Georgia, serif" }}>
              {policyContent[view].title}
            </h1>
            <div className={`rounded-2xl border p-6 text-sm leading-relaxed whitespace-pre-line ${cardCls}`}>
              {policyContent[view].body}
            </div>
          </section>
        )}
      </main>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className={`relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-[22px] border shadow-2xl ${cardCls}`}>
            <button
              type="button"
              onClick={() => setSelectedProduct(null)}
              className="absolute right-4 top-4 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-stone-900 shadow cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="aspect-square bg-stone-800/20">
                {selectedProduct.imageUrl ? (
                  <img src={selectedProduct.imageUrl} alt={selectedProduct.name} referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center"><Store className={`h-10 w-10 ${mutedCls}`} /></div>
                )}
              </div>
              <div className="p-6 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <p className={`text-xs font-medium ${mutedCls}`}>{selectedProduct.category} · SKU: {selectedProduct.sku}</p>
                  <h2 className="text-2xl font-bold">{selectedProduct.name}</h2>
                  <div className="flex items-baseline gap-2.5 tabular-nums">
                    <span className={`text-2xl font-black ${priceAccentCls}`}>{formatInr(selectedProduct.price)}</span>
                    {selectedProduct.compareAtPrice > selectedProduct.price && (
                      <span className={`text-sm line-through ${mutedCls}`}>{formatInr(selectedProduct.compareAtPrice)}</span>
                    )}
                  </div>
                  <p className={`text-xs leading-relaxed ${mutedCls}`}>{selectedProduct.description || 'Quality assured product shipped directly across India.'}</p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold">Qty:</span>
                    <div className={`inline-flex items-center rounded-xl border ${softCls}`}>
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
                      className="rounded-xl ig-gradient py-2.5 text-xs font-bold text-white cursor-pointer"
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
                      className={`rounded-xl border py-2.5 text-xs font-bold cursor-pointer ${softCls}`}
                    >
                      Buy Now
                    </button>
                  </div>
                  {waNumber && (
                    <a
                      href={`https://wa.me/${waNumber}?text=${encodeURIComponent(`Hi ${tenant.businessName}, I have a question about "${selectedProduct.name}" (${formatInr(selectedProduct.price)}).`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold text-emerald-500 ${softCls}`}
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
          <div className="fixed inset-0 bg-black/60 backdrop-blur-[2px]" onClick={() => setCartOpen(false)} />
          <div
            className={`relative z-10 flex w-full max-w-sm flex-col justify-between p-6 shadow-2xl ${
              isDark ? 'bg-[#111116] text-white border-l border-white/10' : 'bg-[#fffdfa] text-[#1c1917] border-l border-[#e9e2d6]'
            }`}
          >
            <div className="flex items-center justify-between border-b pb-4 border-current/10">
              <h3 className="text-lg font-bold">Your Cart ({cartCount})</h3>
              <button type="button" onClick={() => setCartOpen(false)} className="cursor-pointer"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 space-y-4">
              {cart.length === 0 ? (
                <p className={`text-sm ${mutedCls}`}>Your shopping cart is empty.</p>
              ) : (
                cart.map((item) => (
                  <div key={item.product.id} className="flex gap-3">
                    {item.product.imageUrl && (
                      <img src={item.product.imageUrl} alt={item.product.name} referrerPolicy="no-referrer" className="h-16 w-16 rounded-xl object-cover shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-xs font-semibold">{item.product.name}</p>
                      <p className={`mt-0.5 font-mono text-xs font-bold ${priceAccentCls}`}>{formatInr(item.product.price)}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className={`inline-flex items-center rounded-lg border ${softCls}`}>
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
                  className="w-full rounded-xl ig-gradient py-3 text-sm font-bold text-white cursor-pointer"
                >
                  Proceed to Checkout
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Write Review Popup (.review-popup from imaginarygifts/website) */}
      {reviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className={`relative w-full max-w-md rounded-2xl border p-6 space-y-4 ${cardCls}`}>
            <button type="button" onClick={() => setReviewOpen(false)} className="absolute right-4 top-4 cursor-pointer"><X className="h-5 w-5" /></button>
            <h3 className="text-xl font-bold">Write a Review</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setRevBusy(true);
                if (previewData) {
                  setData((prev) =>
                    prev
                      ? {
                          ...prev,
                          reviews: [
                            {
                              id: `pv_r_${Date.now()}`,
                              clientId: 'preview',
                              productId: revProductId || null,
                              customerName: revName,
                              rating: revRating,
                              comment: revComment,
                              isApproved: true,
                              createdAt: new Date().toISOString(),
                            },
                            ...prev.reviews,
                          ],
                        }
                      : prev
                  );
                  setRevDone('Review added to this live preview!');
                } else {
                  await apiFetch(`/api/sites/${encodeURIComponent(subdomain)}/reviews`, {
                    method: 'POST',
                    body: JSON.stringify({
                      customerName: revName,
                      rating: revRating,
                      comment: revComment,
                      productId: revProductId || undefined,
                    }),
                  });
                  setRevDone('Thank you! Your review has been published.');
                  loadStore();
                }
                setRevName('');
                setRevComment('');
                setRevBusy(false);
              }}
              className="space-y-3"
            >
              <input required value={revName} onChange={(e) => setRevName(e.target.value)} placeholder="Your Name" className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softCls}`} />
              {products.length > 0 && (
                <select value={revProductId} onChange={(e) => setRevProductId(e.target.value)} className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softCls}`}>
                  <option value="">Select Product (Optional)</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              )}
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRevRating(n)} className="cursor-pointer">
                    <Star className={`h-6 w-6 ${n <= revRating ? 'fill-[#ffc400] text-[#ffc400]' : 'text-zinc-500'}`} />
                  </button>
                ))}
              </div>
              <textarea required rows={3} value={revComment} onChange={(e) => setRevComment(e.target.value)} placeholder="Write your experience..." className={`w-full rounded-xl border px-3 py-2.5 text-sm ${softCls}`} />
              {revDone && <p className={`text-xs font-semibold ${priceAccentCls}`}>{revDone}</p>}
              <button type="submit" disabled={revBusy} className="w-full rounded-xl ig-gradient py-2.5 text-sm font-bold text-white cursor-pointer">
                {revBusy ? 'Submitting...' : 'Submit Review'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Exact 4-Column Storefront Footer (css/storefront-footer.css + js/storefront-footer.js) */}
      <footer
        className={`mt-14 w-full border-t ${
          isDark
            ? 'bg-[#0c0c0f] border-white/10 text-[#f4f4f6]'
            : 'bg-[#f6f4f0] border-black/10 text-[#18181b]'
        }`}
      >
        <div className="mx-auto max-w-[1220px] px-6 pt-[52px] pb-8">
          <div className="grid grid-cols-1 gap-9 sm:grid-cols-2 lg:grid-cols-[1.45fr_1fr_1fr_1fr]">
            {/* Brand Column */}
            <div className="flex flex-col gap-3.5 sm:col-span-2 lg:col-span-1">
              <button type="button" onClick={() => navGo('home')} className="inline-flex w-fit items-center gap-3 cursor-pointer">
                {tenant.logoUrl && (
                  <img src={tenant.logoUrl} alt={tenant.businessName} referrerPolicy="no-referrer" className="max-h-[44px] max-w-[190px] w-auto object-contain" />
                )}
                <span className="text-[19px] font-bold tracking-tight">{tenant.businessName}</span>
              </button>
              <p className={`max-w-[38ch] text-[14px] leading-relaxed ${isDark ? 'text-[#a1a1aa]' : 'text-[#52525b]'}`}>
                {tenant.aboutUs || tenant.storeTagline || `Shop curated and personalized products crafted to order from ${tenant.businessName}.`}
              </p>
              {tenant.announcementText && (
                <p className={`text-[13px] ${isDark ? 'text-[#d4d4d8]' : 'text-[#3f3f46]'}`}>
                  {tenant.announcementText}
                </p>
              )}
              <div className="flex items-center gap-3 pt-1">
                {tenant.instagramUrl && <a href={tenant.instagramUrl} target="_blank" rel="noreferrer" aria-label="Instagram"><Instagram className="h-4 w-4" /></a>}
                {tenant.youtubeUrl && <a href={tenant.youtubeUrl} target="_blank" rel="noreferrer" aria-label="YouTube"><Youtube className="h-4 w-4" /></a>}
                {tenant.facebookUrl && <a href={tenant.facebookUrl} target="_blank" rel="noreferrer" aria-label="Facebook"><Facebook className="h-4 w-4" /></a>}
              </div>
            </div>

            {/* Explore Column */}
            <div className="flex flex-col gap-3.5">
              <h3 className="text-[14px] font-bold">Explore</h3>
              <ul className={`space-y-2.5 text-[14px] ${isDark ? 'text-[#d4d4d8]' : 'text-[#3f3f46]'}`}>
                <li><button type="button" onClick={() => navGo('home')} className="hover:underline cursor-pointer">Home</button></li>
                <li><button type="button" onClick={() => navGo('shop')} className="hover:underline cursor-pointer">Shop All</button></li>
                <li><button type="button" onClick={() => navGo('wishlist')} className="hover:underline cursor-pointer">Wishlist</button></li>
              </ul>
            </div>

            {/* Customer Care Column */}
            <div className="flex flex-col gap-3.5">
              <h3 className="text-[14px] font-bold">Customer Care</h3>
              <ul className={`space-y-2.5 text-[14px] ${isDark ? 'text-[#d4d4d8]' : 'text-[#3f3f46]'}`}>
                <li><button type="button" onClick={() => navGo('about')} className="hover:underline cursor-pointer">About Us</button></li>
                <li><button type="button" onClick={() => navGo('contact')} className="hover:underline cursor-pointer">Contact Us</button></li>
                <li><button type="button" onClick={() => navGo('shipping')} className="hover:underline cursor-pointer">Shipping Policy</button></li>
                <li><button type="button" onClick={() => navGo('refund')} className="hover:underline cursor-pointer">Refund Policy</button></li>
                <li><button type="button" onClick={() => navGo('privacy')} className="hover:underline cursor-pointer">Privacy Policy</button></li>
                <li><button type="button" onClick={() => navGo('terms')} className="hover:underline cursor-pointer">Terms &amp; Conditions</button></li>
              </ul>
            </div>

            {/* Get in Touch Column */}
            <div className="flex flex-col gap-3.5">
              <h3 className="text-[14px] font-bold">Get in Touch</h3>
              <ul className="space-y-3 text-[14px]">
                {waNumber && (
                  <li>
                    <span className={`block text-[12px] ${isDark ? 'text-[#a1a1aa]' : 'text-[#52525b]'}`}>WhatsApp</span>
                    <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                      {formatPhoneDisplay(waNumber)}
                    </a>
                  </li>
                )}
                {tenant.supportEmail && (
                  <li>
                    <span className={`block text-[12px] ${isDark ? 'text-[#a1a1aa]' : 'text-[#52525b]'}`}>Email</span>
                    <a href={`mailto:${tenant.supportEmail}`} className="font-medium hover:underline break-all">
                      {tenant.supportEmail}
                    </a>
                  </li>
                )}
                <li>
                  <button
                    type="button"
                    onClick={() => onGoAdminLogin(tenant.subdomain)}
                    className={`text-xs font-semibold hover:underline cursor-pointer ${isDark ? 'text-amber-400' : 'text-[#b45309]'}`}
                  >
                    Store Admin Login →
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div
            className={`mt-10 pt-5 border-t flex flex-wrap items-center justify-between gap-3 text-[13px] ${
              isDark ? 'border-white/10 text-[#a1a1aa]' : 'border-black/10 text-[#52525b]'
            }`}
          >
            <p>© {new Date().getFullYear()} {tenant.businessName}. All rights reserved.</p>
            <p>
              Designed by{' '}
              <button
                type="button"
                onClick={onBackShopCom}
                className={`font-semibold border-b border-transparent hover:border-current cursor-pointer ${
                  isDark ? 'text-white' : 'text-[#18181b]'
                }`}
              >
                shopcom.in
              </button>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
