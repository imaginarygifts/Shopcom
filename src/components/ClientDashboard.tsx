import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Folder,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plug,
  Plus,
  PlusSquare,
  RefreshCw,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  Star,
  Tag,
  TicketPercent,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AccountingEntry,
  ClientAccount,
  ClientCategory,
  ClientCoupon,
  ClientOrder,
  ClientProduct,
  ClientReview,
  FrontendTheme,
  HomepageSection,
  HomepageSectionType,
  Milestone,
  Plan,
  PlatformSettings,
  WalletTransaction,
} from '../types';
import { apiFetch, formatInr } from '../lib/api';

export type StoreAdminPage =
  | 'dashboard'
  | 'analytics'
  | 'customers'
  | 'notifications'
  | 'seo'
  | 'homepage-builder'
  | 'orders'
  | 'products'
  | 'add-product'
  | 'gallery'
  | 'categories'
  | 'tags'
  | 'review'
  | 'blogs'
  | 'coupons'
  | 'excel'
  | 'api-integrations'
  | 'cleanup'
  | 'accounting'
  | 'wallet'
  | 'settings';

const VALID_PAGES = new Set<StoreAdminPage>([
  'dashboard',
  'analytics',
  'customers',
  'notifications',
  'seo',
  'homepage-builder',
  'orders',
  'products',
  'add-product',
  'gallery',
  'categories',
  'tags',
  'review',
  'blogs',
  'coupons',
  'excel',
  'api-integrations',
  'cleanup',
  'accounting',
  'wallet',
  'settings',
]);

function normalizeAdminPage(raw?: string): StoreAdminPage {
  if (!raw) return 'dashboard';
  const slug = raw.toLowerCase().replace(/\.html$/i, '').replace(/\/+$/, '');
  if (slug === 'reviews') return 'review';
  if (slug === 'overview' || slug === '' || slug === 'index') return 'dashboard';
  if (slug === 'store' || slug === 'builder') return 'homepage-builder';
  if (slug === 'marketing') return 'coupons';
  if (slug === 'apis') return 'api-integrations';
  if (slug === 'blog') return 'blogs';
  return VALID_PAGES.has(slug as StoreAdminPage) ? (slug as StoreAdminPage) : 'dashboard';
}

interface DashboardPayload {
  client: ClientAccount;
  products: ClientProduct[];
  categories?: ClientCategory[];
  sections: HomepageSection[];
  coupons?: ClientCoupon[];
  reviews?: ClientReview[];
  milestones: Milestone[];
  accounting: AccountingEntry[];
  transactions: WalletTransaction[];
  orders: ClientOrder[];
  platformSettings: PlatformSettings;
}

interface ClientDashboardProps {
  token: string;
  clientId: string;
  plans: Plan[];
  initialPage?: string;
  onPageChange?: (page: StoreAdminPage) => void;
  onBackToWebsite: () => void;
  onBackToPortal?: () => void;
  onOpenStorefront: (subdomain: string) => void;
  onSignOut: () => void;
}

const PAGE_META: Record<StoreAdminPage, { title: string; subtitle: string }> = {
  dashboard: { title: 'Commerce Dashboard', subtitle: 'Live store overview' },
  analytics: { title: 'Analytics', subtitle: 'Sales, revenue & catalog performance' },
  customers: { title: 'Customers', subtitle: 'Shoppers from your store orders' },
  notifications: { title: 'Notifications', subtitle: 'Store announcement bar & live preview' },
  seo: { title: 'SEO Settings', subtitle: 'Search appearance, domain & social links' },
  'homepage-builder': { title: 'Page Builder', subtitle: 'Manage your 7-type storefront homepage' },
  orders: { title: 'Orders', subtitle: 'Manage customer orders & dispatch' },
  products: { title: 'Products', subtitle: 'Manage your store product catalog' },
  'add-product': { title: 'Add Product', subtitle: 'Create a new product listing' },
  gallery: { title: 'Image Gallery', subtitle: 'Product & category images' },
  categories: { title: 'Categories', subtitle: 'Organize products into collections' },
  tags: { title: 'Tags', subtitle: 'Filter catalog labels & categories' },
  review: { title: 'Reviews', subtitle: 'Approve, hide or delete customer reviews' },
  blogs: { title: 'Blogs', subtitle: 'Editorial & brand story content' },
  coupons: { title: 'Coupons', subtitle: 'Discount codes for checkout' },
  excel: { title: 'Bulk Excel', subtitle: 'Export or import products & orders (CSV)' },
  'api-integrations': { title: 'API Integrations', subtitle: 'Razorpay, Shiprocket & WhatsApp APIs' },
  cleanup: { title: 'Storage Cleanup', subtitle: 'Hosting quota & traffic usage' },
  accounting: { title: 'Accounting', subtitle: 'Debtors receivable & creditors payable' },
  wallet: { title: 'Wallet & Payouts', subtitle: 'Shipping balance & bank withdrawals' },
  settings: { title: 'Store Settings', subtitle: 'Branding, login password, DNS & policies' },
};

function statusDotColor(status: string): string {
  const s = (status || '').toLowerCase();
  if (s === 'delivered' || s === 'completed' || s === 'paid' || s === 'verified' || s === 'active') return 'bg-[#10b981]';
  if (s === 'shipped' || s === 'processing' || s === 'confirmed' || s === 'dispatched') return 'bg-[#38bdf8]';
  if (s === 'cancelled' || s === 'canceled' || s === 'failed' || s === 'rejected') return 'bg-[#f43f5e]';
  return 'bg-[#f59e0b]';
}

function formatRelative(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function downloadCsv(filename: string, rows: Array<Array<string | number>>) {
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          const str = String(cell ?? '');
          return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
        })
        .join(',')
    )
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const inputCls =
  'w-full rounded-lg border border-white/[0.08] bg-[#0f141d] px-3 py-2 text-[13px] text-[#f1f5f9] placeholder:text-[#64748b] outline-none focus:border-[#38bdf8] transition-colors';
const labelCls = 'block text-[12.5px] font-semibold text-[#94a3b8] mb-1.5';
const panelCls = 'rounded-xl border border-white/[0.08] bg-[#131822] overflow-hidden';
const panelHeaderCls = 'flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4';
const btnPrimaryCls =
  'inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#10b981] px-3.5 h-9 text-[13px] font-semibold text-[#032219] hover:bg-[#34d399] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap';
const btnGhostCls =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131822] px-3.5 h-9 text-[13px] font-semibold text-[#f1f5f9] hover:bg-[#181f2c] hover:border-white/[0.16] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap';
const btnDangerCls =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#f43f5e]/30 bg-[#f43f5e]/12 px-3.5 h-9 text-[13px] font-semibold text-[#fda4af] hover:bg-[#f43f5e]/22 hover:text-white disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap';
const thCls =
  'bg-[#0f141d] border-b border-white/[0.08] px-4 py-2.5 text-left text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#64748b] whitespace-nowrap';
const tdCls = 'border-b border-white/[0.08] px-4 py-3 text-[13px] text-[#f1f5f9] align-middle';

export const ClientDashboard: React.FC<ClientDashboardProps> = ({
  token,
  clientId,
  plans,
  initialPage,
  onPageChange,
  onBackToWebsite,
  onBackToPortal,
  onOpenStorefront,
  onSignOut,
}) => {
  const [page, setPageState] = useState<StoreAdminPage>(() => normalizeAdminPage(initialPage));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [hoverDayIdx, setHoverDayIdx] = useState<number | null>(null);

  // Filters / search
  const [productSearch, setProductSearch] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<'all' | 'pending' | 'shipped' | 'delivered'>('all');
  const [selectedTag, setSelectedTag] = useState<string>('all');

  // Products & Categories
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCompare, setProdCompare] = useState('');
  const [prodStock, setProdStock] = useState('10');
  const [prodCat, setProdCat] = useState('General');
  const [prodDesc, setProdDesc] = useState('');
  const [prodImgUrl, setProdImgUrl] = useState('');
  const [prodImgData, setProdImgData] = useState('');
  const [catName, setCatName] = useState('');
  const [catImgUrl, setCatImgUrl] = useState('');

  // DNS verification
  const [dnsBusy, setDnsBusy] = useState(false);
  const [dnsMessage, setDnsMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Homepage builder
  const [secType, setSecType] = useState<HomepageSectionType>('banner');
  const [secTitle, setSecTitle] = useState('');
  const [secSubtitle, setSecSubtitle] = useState('');
  const [secCta, setSecCta] = useState('Shop Now');
  const [secBadge, setSecBadge] = useState('');
  const [secImageUrl, setSecImageUrl] = useState('');
  const [secMultiUrls, setSecMultiUrls] = useState('');
  const [secHeight, setSecHeight] = useState('48');
  const [secLimit, setSecLimit] = useState('8');

  // Coupons
  const [cpnCode, setCpnCode] = useState('');
  const [cpnTitle, setCpnTitle] = useState('');
  const [cpnType, setCpnType] = useState<'percent' | 'flat'>('percent');
  const [cpnValue, setCpnValue] = useState('10');
  const [cpnMin, setCpnMin] = useState('0');

  // Orders
  const [ordCust, setOrdCust] = useState('');
  const [ordPhone, setOrdPhone] = useState('');
  const [ordItems, setOrdItems] = useState('');
  const [ordTotal, setOrdTotal] = useState('');
  const [ordDispatch, setOrdDispatch] = useState(true);

  // Accounting
  const [accType, setAccType] = useState<'invoice_debtor' | 'bill_creditor'>('invoice_debtor');
  const [accParty, setAccParty] = useState('');
  const [accAmount, setAccAmount] = useState('');
  const [accTax, setAccTax] = useState('0');
  const [accRef, setAccRef] = useState('');

  // Wallet
  const [rechargeAmt, setRechargeAmt] = useState('1000');
  const [withdrawAmt, setWithdrawAmt] = useState('');

  // API Integrations
  const [rzpKeyId, setRzpKeyId] = useState('');
  const [rzpKeySecret, setRzpKeySecret] = useState('');
  const [srEmail, setSrEmail] = useState('');
  const [srPass, setSrPass] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');
  const [waToken, setWaToken] = useState('');

  // Settings / SEO / Notifications
  const [businessName, setBusinessName] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoDataUrl, setLogoDataUrl] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [pickupAddress, setPickupAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAcct, setBankAcct] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [upiId, setUpiId] = useState('');
  const [frontendTheme, setFrontendTheme] = useState<FrontendTheme>('dark');
  const [announcementText, setAnnouncementText] = useState('');
  const [aboutUs, setAboutUs] = useState('');
  const [shippingPolicy, setShippingPolicy] = useState('');
  const [refundPolicy, setRefundPolicy] = useState('');
  const [privacyPolicy, setPrivacyPolicy] = useState('');
  const [termsPolicy, setTermsPolicy] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [facebookUrl, setFacebookUrl] = useState('');
  const [codEnabled, setCodEnabled] = useState(true);
  const [advanceEnabled, setAdvanceEnabled] = useState(false);
  const [shippingFee, setShippingFee] = useState('0');
  const [freeShipAbove, setFreeShipAbove] = useState('999');
  const csvFileRef = useRef<HTMLInputElement | null>(null);
  const [bulkStatus, setBulkStatus] = useState('');

  const go = useCallback(
    (next: StoreAdminPage) => {
      setPageState(next);
      setSidebarOpen(false);
      onPageChange?.(next);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [onPageChange]
  );

  useEffect(() => {
    if (initialPage) {
      setPageState(normalizeAdminPage(initialPage));
    }
  }, [initialPage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<DashboardPayload>(`/api/clients/${clientId}/dashboard`, {}, token);
      setData(res);
      setBusinessName(res.client.businessName || '');
      setBusinessEmail(res.client.email || '');
      setLogoUrl(res.client.logoUrl || '');
      setLogoDataUrl('');
      setFrontendTheme(res.client.frontendTheme === 'light' ? 'light' : 'dark');
      setAnnouncementText(res.client.announcementText || '');
      setAboutUs(res.client.aboutUs || '');
      setShippingPolicy(res.client.shippingPolicy || '');
      setRefundPolicy(res.client.refundPolicy || '');
      setPrivacyPolicy(res.client.privacyPolicy || '');
      setTermsPolicy(res.client.termsPolicy || '');
      setInstagramUrl(res.client.instagramUrl || '');
      setYoutubeUrl(res.client.youtubeUrl || '');
      setFacebookUrl(res.client.facebookUrl || '');
      setCodEnabled(Boolean(res.client.codEnabled));
      setAdvanceEnabled(Boolean(res.client.advancePaymentEnabled));
      setShippingFee(String(res.client.shippingFlatFee ?? 0));
      setFreeShipAbove(String(res.client.freeShippingAbove ?? 999));
      setCustomDomain(res.client.customDomain || '');
      setPickupAddress(res.client.pickupAddress || '');
      setGstin(res.client.gstin || '');
      setBankName(res.client.bankAccountName || '');
      setBankIfsc(res.client.bankIfsc || '');
      setUpiId(res.client.upiId || '');
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Failed to load dashboard.' });
    } finally {
      setLoading(false);
    }
  }, [clientId, token]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn: () => Promise<void>, okMsg: string) => {
    setNotice(null);
    try {
      await fn();
      setNotice({ type: 'ok', text: okMsg });
      await load();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const copyText = (key: string, value: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1600);
  };

  const handleVerifyDns = async () => {
    setDnsBusy(true);
    setDnsMessage(null);
    try {
      const res = await apiFetch<{ verified: boolean; message: string }>(
        `/api/clients/${clientId}/domain/verify`,
        { method: 'POST' },
        token
      );
      setDnsMessage({ ok: res.verified, text: res.message });
      await load();
    } catch (err) {
      setDnsMessage({ ok: false, text: err instanceof Error ? err.message : 'DNS check failed.' });
    } finally {
      setDnsBusy(false);
    }
  };

  const saveSettingsPayload = () =>
    act(
      () =>
        apiFetch(
          `/api/clients/${clientId}/store-settings`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              businessName,
              email: businessEmail,
              logoUrl,
              logoDataUrl: logoDataUrl || undefined,
              newPassword: newPassword || undefined,
              frontendTheme,
              announcementText,
              aboutUs,
              shippingPolicy,
              refundPolicy,
              privacyPolicy,
              termsPolicy,
              instagramUrl,
              youtubeUrl,
              facebookUrl,
              codEnabled,
              advancePaymentEnabled: advanceEnabled,
              shippingFlatFee: Number(shippingFee || 0),
              freeShippingAbove: Number(freeShipAbove || 0),
              customDomain,
              pickupAddress,
              gstin,
              bankAccountName: bankName,
              bankAccountNumber: bankAcct,
              bankIfsc: bankIfsc,
              upiId,
            }),
          },
          token
        ).then(() => {
          setBankAcct('');
          setNewPassword('');
          setLogoDataUrl('');
        }),
      'Settings saved successfully.'
    );

  // Derived real metrics (zero fake data)
  const metrics = useMemo(() => {
    const orders = data?.orders || [];
    const products = data?.products || [];
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    let todaySale = 0;
    let todayOrders = 0;
    let pendingOrders = 0;
    let totalRevenue = 0;

    // 7-day trend buckets
    const days: Array<{ key: string; label: string; revenue: number; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      days.push({
        key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
        label: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }),
        revenue: 0,
        count: 0,
      });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));

    const customerMap = new Map<
      string,
      { name: string; phone: string; orders: number; spent: number; lastOrderAt: string }
    >();

    for (const o of orders) {
      const dt = new Date(o.createdAt);
      const k = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`;
      const status = (o.shippingStatus || '').toLowerCase();
      if (status !== 'cancelled' && status !== 'canceled') {
        totalRevenue += o.totalAmount;
      }
      if (status === 'pending' || status === 'processing' || status === 'unfulfilled' || !status) {
        pendingOrders += 1;
      }
      if (k === todayKey) {
        todayOrders += 1;
        todaySale += o.totalAmount;
      }
      const bucket = dayMap.get(k);
      if (bucket) {
        bucket.revenue += o.totalAmount;
        bucket.count += 1;
      }

      const custKey = (o.customerPhone || o.customerName || o.id).trim().toLowerCase();
      const existing = customerMap.get(custKey);
      if (existing) {
        existing.orders += 1;
        existing.spent += o.totalAmount;
        if (o.createdAt > existing.lastOrderAt) existing.lastOrderAt = o.createdAt;
      } else {
        customerMap.set(custKey, {
          name: o.customerName,
          phone: o.customerPhone,
          orders: 1,
          spent: o.totalAmount,
          lastOrderAt: o.createdAt,
        });
      }
    }

    const weekRevenue = days.reduce((s, d) => s + d.revenue, 0);
    const weekOrders = days.reduce((s, d) => s + d.count, 0);
    const maxDayRev = Math.max(1, ...days.map((d) => d.revenue));

    const customers = Array.from(customerMap.values()).sort((a, b) => b.spent - a.spent);
    const tagCounts = new Map<string, number>();
    for (const p of products) {
      const cat = (p.category || 'General').trim() || 'General';
      tagCounts.set(cat, (tagCounts.get(cat) || 0) + 1);
    }

    return {
      todaySale,
      todayOrders,
      pendingOrders,
      totalRevenue,
      days,
      weekRevenue,
      weekOrders,
      maxDayRev,
      customers,
      tagCounts: Array.from(tagCounts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [data]);

  const handleBulkCsvImport = async (file: File) => {
    setBulkStatus('Reading CSV file...');
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        setBulkStatus('CSV needs a header row and at least 1 product row.');
        return;
      }
      let added = 0;
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
        const name = cols[0];
        const category = cols[1] || 'General';
        const price = Number(cols[2] || 0);
        const compareAtPrice = Number(cols[3] || 0);
        const stock = Number(cols[4] || 10);
        const imageUrl = cols[5] || '';
        const description = cols[6] || '';
        if (!name || price <= 0) continue;
        await apiFetch(
          `/api/clients/${clientId}/products`,
          {
            method: 'POST',
            body: JSON.stringify({ name, category, price, compareAtPrice, stock, imageUrl, description }),
          },
          token
        );
        added += 1;
      }
      setBulkStatus(`Imported ${added} product${added === 1 ? '' : 's'} into your catalog.`);
      await load();
    } catch (err) {
      setBulkStatus(err instanceof Error ? err.message : 'Failed to import CSV.');
    }
  };

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b0e14] text-sm text-[#94a3b8]">
        Loading store admin panel...
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#0b0e14] text-sm text-[#fda4af]">
        <p>{notice?.text || 'Unable to load store admin panel.'}</p>
        <button type="button" onClick={onBackToWebsite} className={btnGhostCls}>
          Back to Storefront
        </button>
      </div>
    );
  }

  const { client, products, sections, accounting, transactions, orders, platformSettings } = data;
  const categories = data.categories || [];
  const coupons = data.coupons || [];
  const reviews = data.reviews || [];
  const isTrial = client.billingStatus === 'trial';
  const debtorsDue = accounting
    .filter((a) => a.entryType === 'invoice_debtor' && a.status !== 'paid')
    .reduce((s, a) => s + a.amount, 0);
  const creditorsDue = accounting
    .filter((a) => a.entryType === 'bill_creditor' && a.status !== 'paid')
    .reduce((s, a) => s + a.amount, 0);

  const manageNav: Array<{ key: StoreAdminPage; label: string; icon: React.ReactNode }> = [
    { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-[18px] w-[18px]" /> },
    { key: 'analytics', label: 'Analytics', icon: <BarChart3 className="h-[18px] w-[18px]" /> },
    { key: 'customers', label: 'Customers', icon: <Users className="h-[18px] w-[18px]" /> },
    { key: 'notifications', label: 'Notifications', icon: <Bell className="h-[18px] w-[18px]" /> },
    { key: 'seo', label: 'SEO Settings', icon: <Search className="h-[18px] w-[18px]" /> },
    { key: 'homepage-builder', label: 'Page Builder', icon: <Layers className="h-[18px] w-[18px]" /> },
    { key: 'orders', label: 'Orders', icon: <ShoppingBag className="h-[18px] w-[18px]" /> },
    { key: 'products', label: 'Products', icon: <Package className="h-[18px] w-[18px]" /> },
    { key: 'add-product', label: 'Add Product', icon: <PlusSquare className="h-[18px] w-[18px]" /> },
    { key: 'gallery', label: 'Image Gallery', icon: <ImageIcon className="h-[18px] w-[18px]" /> },
    { key: 'categories', label: 'Categories', icon: <Folder className="h-[18px] w-[18px]" /> },
    { key: 'tags', label: 'Tags', icon: <Tag className="h-[18px] w-[18px]" /> },
    { key: 'review', label: 'Reviews', icon: <Star className="h-[18px] w-[18px]" /> },
    { key: 'blogs', label: 'Blogs', icon: <BookOpen className="h-[18px] w-[18px]" /> },
    { key: 'coupons', label: 'Coupons', icon: <TicketPercent className="h-[18px] w-[18px]" /> },
    { key: 'excel', label: 'Bulk Excel', icon: <FileSpreadsheet className="h-[18px] w-[18px]" /> },
    { key: 'api-integrations', label: 'API Integrations', icon: <Plug className="h-[18px] w-[18px]" /> },
    { key: 'cleanup', label: 'Storage Cleanup', icon: <Trash2 className="h-[18px] w-[18px]" /> },
  ];

  const financeNav: Array<{ key: StoreAdminPage; label: string; icon: React.ReactNode }> = [
    { key: 'accounting', label: 'Accounting', icon: <BookOpen className="h-[18px] w-[18px]" /> },
    { key: 'wallet', label: 'Wallet & Payouts', icon: <Wallet className="h-[18px] w-[18px]" /> },
  ];

  const todaySubtitle = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const filteredProducts = products.filter((p) => {
    const q = productSearch.trim().toLowerCase();
    if (selectedTag !== 'all' && (p.category || 'General') !== selectedTag) return false;
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
  });

  const filteredOrders = orders.filter((o) => {
    const s = (o.shippingStatus || '').toLowerCase();
    if (orderFilter === 'pending' && s !== 'pending' && s !== 'processing' && s !== '') return false;
    if (orderFilter === 'shipped' && s !== 'shipped' && s !== 'dispatched') return false;
    if (orderFilter === 'delivered' && s !== 'delivered' && s !== 'completed') return false;
    const q = orderSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerPhone.toLowerCase().includes(q)
    );
  });

  const galleryImages = [
    ...(client.logoUrl ? [{ label: `${client.businessName} Logo`, url: client.logoUrl, type: 'Logo' }] : []),
    ...products.filter((p) => p.imageUrl).map((p) => ({ label: p.name, url: p.imageUrl, type: 'Product' })),
    ...categories.filter((c) => c.imageUrl).map((c) => ({ label: c.name, url: c.imageUrl, type: 'Category' })),
  ];

  return (
    <div
      className="min-h-screen bg-[#0b0e14] text-[#f1f5f9] antialiased"
      style={{ fontFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif' }}
    >
      {/* Slide-out Navigation Overlay */}
      <div
        onClick={() => setSidebarOpen(false)}
        className={`fixed inset-0 z-[9990] bg-black/60 backdrop-blur-[4px] transition-opacity duration-200 ${
          sidebarOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Exact Slide-out Admin Sidebar Drawer (#101116, 280px) */}
      <aside
        aria-label="Admin Navigation"
        className={`fixed top-0 left-0 z-[9995] flex h-dvh w-[280px] max-w-[84vw] flex-col border-r border-white/10 bg-[#101116] text-[#f5f5f7] transition-transform duration-200 ease-out ${
          sidebarOpen ? 'translate-x-0 shadow-[18px_0_48px_rgba(0,0,0,0.55)]' : '-translate-x-[105%]'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between gap-2.5 border-b border-white/[0.08] px-4 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {client.logoUrl && (
              <img
                src={client.logoUrl}
                alt={client.businessName}
                referrerPolicy="no-referrer"
                className="h-8 w-8 shrink-0 rounded-lg border border-white/15 bg-white object-contain p-0.5"
              />
            )}
            <div className="min-w-0">
              <div className="truncate text-[15px] font-bold leading-tight text-white">
                {client.businessName} Admin
              </div>
              <div className="mt-0.5 truncate text-[12px] text-[#9ca3af]">{client.email}</div>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[9px] border border-white/10 bg-white/[0.06] text-[#e5e7eb] hover:bg-white/[0.14] hover:text-white cursor-pointer"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-[3px] overflow-y-auto px-2.5 py-3 no-scrollbar">
          <div className="px-3 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#6b7280]">
            Manage Store
          </div>
          {manageNav.map((item) => {
            const active = page === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => go(item.key)}
                className={`flex w-full items-center gap-[11px] rounded-[10px] border px-3 py-2.5 text-left text-[14px] leading-tight transition-colors cursor-pointer ${
                  active
                    ? 'border-[#d62976]/35 font-semibold text-white'
                    : 'border-transparent font-medium text-[#d1d5db] hover:bg-white/[0.07] hover:text-white'
                }`}
                style={
                  active
                    ? {
                        background:
                          'linear-gradient(135deg, rgba(150, 47, 191, 0.28), rgba(214, 41, 118, 0.2))',
                      }
                    : undefined
                }
              >
                <span className={active ? 'opacity-100' : 'opacity-85'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}

          <div className="mt-3 px-3 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#6b7280]">
            Finance
          </div>
          {financeNav.map((item) => {
            const active = page === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => go(item.key)}
                className={`flex w-full items-center gap-[11px] rounded-[10px] border px-3 py-2.5 text-left text-[14px] leading-tight transition-colors cursor-pointer ${
                  active
                    ? 'border-[#d62976]/35 font-semibold text-white'
                    : 'border-transparent font-medium text-[#d1d5db] hover:bg-white/[0.07] hover:text-white'
                }`}
                style={
                  active
                    ? {
                        background:
                          'linear-gradient(135deg, rgba(150, 47, 191, 0.28), rgba(214, 41, 118, 0.2))',
                      }
                    : undefined
                }
              >
                <span className={active ? 'opacity-100' : 'opacity-85'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex shrink-0 flex-col gap-1 border-t border-white/[0.08] p-2.5">
          <button
            type="button"
            onClick={() => go('settings')}
            className={`flex w-full items-center gap-[11px] rounded-[10px] border px-3 py-2.5 text-left text-[14px] transition-colors cursor-pointer ${
              page === 'settings'
                ? 'border-[#d62976]/35 font-semibold text-white'
                : 'border-transparent font-medium text-[#d1d5db] hover:bg-white/[0.07] hover:text-white'
            }`}
            style={
              page === 'settings'
                ? {
                    background:
                      'linear-gradient(135deg, rgba(150, 47, 191, 0.28), rgba(214, 41, 118, 0.2))',
                  }
                : undefined
            }
          >
            <Settings className="h-[18px] w-[18px]" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenStorefront(client.subdomain)}
            className="flex w-full items-center gap-[11px] rounded-[10px] px-3 py-2 text-left text-[13px] font-medium text-[#94a3b8] hover:bg-white/[0.07] hover:text-white cursor-pointer"
          >
            <ExternalLink className="h-[16px] w-[16px]" />
            <span>View Shop ({client.subdomain}.shopcom.in)</span>
          </button>

          {onBackToPortal && (
            <button
              type="button"
              onClick={onBackToPortal}
              className="flex w-full items-center gap-[11px] rounded-[10px] px-3 py-2 text-left text-[13px] font-medium text-[#38bdf8] hover:bg-white/[0.07] cursor-pointer"
            >
              <ArrowLeft className="h-[16px] w-[16px]" />
              <span>My Websites Portal</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center gap-[11px] rounded-[10px] border border-[#ef4444]/25 bg-[#ef4444]/12 px-3 py-2.5 text-left text-[14px] font-semibold text-[#fca5a5] hover:bg-[#ef4444]/22 hover:text-white cursor-pointer"
          >
            <LogOut className="h-[18px] w-[18px]" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Sticky Topbar (60px, exact match to suite-topbar) */}
      <header className="sticky top-0 z-50 flex h-[60px] items-center justify-between gap-4 border-b border-white/[0.08] bg-[#0b0e14]/90 px-3.5 sm:px-6 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3.5">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setSidebarOpen(true)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-white/[0.14] bg-white/[0.08] text-white hover:bg-white/[0.15] hover:border-white/[0.24] active:scale-95 transition cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-col">
            <h1 className="truncate text-[16px] font-bold tracking-[-0.02em] text-[#f1f5f9]">
              {PAGE_META[page].title}
            </h1>
            <span className="hidden truncate text-[12px] text-[#64748b] sm:block">
              {page === 'dashboard'
                ? `${todaySubtitle} · ${client.subdomain}.shopcom.in`
                : `${PAGE_META[page].subtitle} · ${client.subdomain}.shopcom.in`}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => onOpenStorefront(client.subdomain)}
            className={`${btnGhostCls} hidden md:inline-flex`}
          >
            View Shop
          </button>
          {page === 'dashboard' && (
            <button
              type="button"
              onClick={() => go('notifications')}
              className={`${btnGhostCls} hidden lg:inline-flex`}
            >
              Send Notification
            </button>
          )}
          <button
            type="button"
            onClick={() => go('add-product')}
            className={btnPrimaryCls}
          >
            <Plus className="h-4 w-4" />
            <span>Add Product</span>
          </button>
          <button
            type="button"
            aria-label="Settings"
            title="Settings"
            onClick={() => go('settings')}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-white/[0.14] bg-white/[0.08] text-white hover:bg-white/[0.15] hover:border-white/[0.24] active:scale-95 transition cursor-pointer"
          >
            <Settings className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className={`${btnDangerCls} hidden sm:inline-flex`}
          >
            Logout
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-[1380px] px-3.5 pb-14 pt-5 sm:px-6 sm:pt-6 space-y-5">
        {notice && (
          <div
            className={`flex items-center justify-between gap-3 rounded-[10px] border px-4 py-3 text-[13px] ${
              notice.type === 'ok'
                ? 'border-[#10b981]/30 bg-[#10b981]/10 text-[#a7f3d0]'
                : 'border-[#f43f5e]/30 bg-[#f43f5e]/10 text-[#fecdd3]'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {isTrial && (
          <div className="flex flex-col justify-between gap-3 rounded-[10px] border border-[#f59e0b]/30 bg-[#f59e0b]/[0.08] px-4 py-3 text-[13px] text-[#fde68a] sm:flex-row sm:items-center">
            <p>
              <span className="font-semibold">10-Day Free Trial Active</span> — Build products, categories, coupons &amp; homepage freely. Live orders and API keys unlock when you upgrade.
            </p>
            <button
              type="button"
              onClick={() =>
                act(
                  () =>
                    apiFetch(
                      `/api/clients/${clientId}/upgrade-plan`,
                      { method: 'POST', body: JSON.stringify({ planId: client.planId }) },
                      token
                    ).then(() => undefined),
                  'Plan upgraded! Live orders & API integrations are now unlocked.'
                )
              }
              className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-[#f59e0b] px-3 text-xs font-bold text-[#1f1300] hover:bg-[#fbbf24] cursor-pointer whitespace-nowrap"
            >
              Activate Paid Plan
            </button>
          </div>
        )}

        {/* ================= DASHBOARD ================= */}
        {page === 'dashboard' && (
          <>
            {/* 6-column KPI Strip */}
            <section className="grid grid-cols-2 gap-3.5 md:grid-cols-3 xl:grid-cols-6">
              {[
                { label: "Today's Sale", value: formatInr(metrics.todaySale), meta: `${metrics.todayOrders} order${metrics.todayOrders === 1 ? '' : 's'} today`, tone: 'text-[#10b981]', onClick: () => go('orders') },
                { label: 'Pending Orders', value: String(metrics.pendingOrders), meta: 'Needs dispatch', tone: 'text-[#f59e0b]', onClick: () => go('orders') },
                { label: 'Total Revenue', value: formatInr(metrics.totalRevenue), meta: `${orders.length} total orders`, tone: 'text-[#10b981]', onClick: () => go('analytics') },
                { label: 'Products', value: String(products.length), meta: 'Active in catalog', tone: 'text-[#f1f5f9]', onClick: () => go('products') },
                { label: 'Categories', value: String(categories.length), meta: 'Store collections', tone: 'text-[#38bdf8]', onClick: () => go('categories') },
                { label: 'ShopCom Wallet', value: formatInr(client.walletBalance), meta: 'Shipping & payouts', tone: 'text-[#f1f5f9]', onClick: () => go('wallet') },
              ].map((kpi) => (
                <button
                  key={kpi.label}
                  type="button"
                  onClick={kpi.onClick}
                  className="flex flex-col justify-between gap-2.5 rounded-[10px] border border-white/[0.08] bg-[#131822] px-4 py-4 text-left transition-colors hover:border-white/[0.16] hover:bg-[#181f2c] cursor-pointer"
                >
                  <span className="text-[12px] font-medium text-[#94a3b8]">{kpi.label}</span>
                  <span className={`font-mono text-[22px] sm:text-[24px] font-bold leading-tight tracking-[-0.03em] tabular-nums ${kpi.tone}`}>
                    {kpi.value}
                  </span>
                  <span className="truncate text-[12px] text-[#64748b]">{kpi.meta}</span>
                </button>
              ))}
            </section>

            {/* Main Workspace Grid */}
            <section className="grid grid-cols-1 gap-5 xl:grid-cols-[1.65fr_1fr] items-start">
              {/* Left Stack */}
              <div className="flex min-w-0 flex-col gap-5">
                {/* 7-Day Revenue SVG Chart */}
                <div className={panelCls}>
                  <div className={panelHeaderCls}>
                    <div>
                      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#f1f5f9]">
                        Revenue &amp; Orders Trend
                      </h2>
                      <p className="text-[12px] text-[#64748b]">
                        Last 7 days gross sales from store orders
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => go('orders')}
                      className="text-[12.5px] font-semibold text-[#38bdf8] hover:opacity-80 cursor-pointer"
                    >
                      All Orders →
                    </button>
                  </div>
                  <div className="p-5">
                    <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
                      <div>
                        <div className="font-mono text-[26px] font-bold tracking-[-0.03em] text-[#f1f5f9] tabular-nums">
                          {hoverDayIdx !== null
                            ? formatInr(metrics.days[hoverDayIdx].revenue)
                            : formatInr(metrics.weekRevenue)}
                        </div>
                        <div className="text-[12.5px] text-[#94a3b8]">
                          {hoverDayIdx !== null
                            ? `${metrics.days[hoverDayIdx].label} · ${metrics.days[hoverDayIdx].count} order${metrics.days[hoverDayIdx].count === 1 ? '' : 's'}`
                            : 'Hover or tap a day bar to inspect daily sales'}
                        </div>
                      </div>
                      <div className="font-mono text-[12.5px] text-[#94a3b8] tabular-nums">
                        {metrics.weekOrders} order{metrics.weekOrders === 1 ? '' : 's'} in 7d
                      </div>
                    </div>

                    <div className="h-[220px] w-full">
                      <svg viewBox="0 0 640 200" className="h-full w-full block" role="img" aria-label="7-day revenue bar chart">
                        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                          const y = 165 - frac * 140;
                          return (
                            <g key={frac}>
                              <line x1="48" x2="626" y1={y} y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
                              <text x="42" y={y + 4} textAnchor="end" fill="#64748b" fontSize="10" fontFamily="JetBrains Mono, monospace">
                                {formatInr(metrics.maxDayRev * frac)}
                              </text>
                            </g>
                          );
                        })}
                        {metrics.days.map((d, idx) => {
                          const slot = (626 - 58) / 7;
                          const x = 58 + idx * slot + slot * 0.2;
                          const barW = slot * 0.6;
                          const barH = Math.max(d.revenue > 0 ? 8 : 3, (d.revenue / metrics.maxDayRev) * 140);
                          const y = 165 - barH;
                          const active = hoverDayIdx === idx;
                          return (
                            <g
                              key={d.key}
                              onMouseEnter={() => setHoverDayIdx(idx)}
                              onMouseLeave={() => setHoverDayIdx(null)}
                              onClick={() => setHoverDayIdx(idx)}
                              className="cursor-pointer"
                            >
                              <rect
                                x={x}
                                y={y}
                                width={barW}
                                height={barH}
                                rx="5"
                                fill={
                                  d.revenue === 0
                                    ? 'rgba(255,255,255,0.08)'
                                    : active
                                      ? '#34d399'
                                      : 'rgba(16, 185, 129, 0.78)'
                                }
                              />
                              <text
                                x={x + barW / 2}
                                y="186"
                                textAnchor="middle"
                                fill={active ? '#f1f5f9' : '#64748b'}
                                fontSize="11"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {d.label}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Recent Orders Table */}
                <div className={panelCls}>
                  <div className={panelHeaderCls}>
                    <div>
                      <h2 className="text-[15px] font-semibold text-[#f1f5f9]">Recent Orders</h2>
                      <p className="text-[12px] text-[#64748b]">Latest orders placed on your storefront</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => go('orders')}
                      className="text-[12.5px] font-semibold text-[#38bdf8] hover:opacity-80 cursor-pointer"
                    >
                      Manage Orders →
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr>
                          <th className={thCls}>Order</th>
                          <th className={thCls}>Customer</th>
                          <th className={thCls}>Status</th>
                          <th className={`${thCls} text-right`}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-5 py-10 text-center text-[13.5px] text-[#64748b]">
                              No orders received yet. Share <span className="font-mono text-[#38bdf8]">{client.subdomain}.shopcom.in</span> to start getting orders.
                            </td>
                          </tr>
                        ) : (
                          orders.slice(0, 6).map((o) => (
                            <tr
                              key={o.id}
                              onClick={() => go('orders')}
                              className="cursor-pointer hover:bg-white/[0.025]"
                            >
                              <td className={`${tdCls} font-mono font-semibold`}>{o.orderNumber}</td>
                              <td className={tdCls}>
                                <div className="font-medium text-[#f1f5f9]">{o.customerName}</div>
                                <div className="text-[12px] text-[#64748b]">{formatRelative(o.createdAt)}</div>
                              </td>
                              <td className={tdCls}>
                                <span className="inline-flex items-center gap-1.5 text-[12.5px] font-medium capitalize text-[#e2e8f0]">
                                  <span className={`h-[7px] w-[7px] rounded-full ${statusDotColor(o.shippingStatus)}`} />
                                  {o.shippingStatus || 'pending'}
                                </span>
                              </td>
                              <td className={`${tdCls} text-right font-mono font-semibold tabular-nums`}>
                                {formatInr(o.totalAmount)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Right Stack */}
              <div className="flex min-w-0 flex-col gap-5">
                {/* Catalog Products Overview */}
                <div className={panelCls}>
                  <div className={panelHeaderCls}>
                    <div>
                      <h2 className="text-[15px] font-semibold text-[#f1f5f9]">Catalog Products</h2>
                      <p className="text-[12px] text-[#64748b]">Live items shown on your storefront</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => go('products')}
                      className="text-[12.5px] font-semibold text-[#38bdf8] hover:opacity-80 cursor-pointer"
                    >
                      All Products →
                    </button>
                  </div>
                  {products.length === 0 ? (
                    <div className="px-5 py-10 text-center text-[13px] text-[#64748b] space-y-3">
                      <p>No products added yet.</p>
                      <button type="button" onClick={() => go('add-product')} className={btnPrimaryCls}>
                        <Plus className="h-4 w-4" />
                        Add First Product
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.08]">
                      {products.slice(0, 5).map((p, i) => (
                        <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-white/[0.025]">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className={`w-6 font-mono text-[12.5px] font-bold ${i < 3 ? 'text-[#10b981]' : 'text-[#64748b]'}`}>
                              #{i + 1}
                            </span>
                            {p.imageUrl ? (
                              <img src={p.imageUrl} alt={p.name} referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-[7px] border border-white/[0.08] bg-[#0f141d] object-cover" />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px] border border-white/[0.08] bg-[#0f141d] text-[#64748b]">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="truncate text-[13.5px] font-semibold text-[#f1f5f9]">{p.name}</div>
                              <div className="truncate text-[12px] text-[#64748b]">
                                {p.category} · {p.stock} in stock
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[13.5px] font-bold text-[#10b981] tabular-nums">
                            {formatInr(p.price)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Store & Financial Signals */}
                <div className={panelCls}>
                  <div className={panelHeaderCls}>
                    <div>
                      <h2 className="text-[15px] font-semibold text-[#f1f5f9]">Store &amp; Finance Signals</h2>
                      <p className="text-[12px] text-[#64748b]">Plan, billing &amp; storefront health</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => go('settings')}
                      className="text-[12.5px] font-semibold text-[#38bdf8] hover:opacity-80 cursor-pointer"
                    >
                      Settings →
                    </button>
                  </div>
                  <div className="divide-y divide-white/[0.08]">
                    {[
                      { title: 'Current Plan', sub: `${client.billingStatus} · ${client.planName || client.planId}`, right: client.billingStatus === 'active' ? 'Active' : 'Trial', onClick: () => go('settings') },
                      { title: 'Customers', sub: 'Unique buyers from orders', right: String(metrics.customers.length), onClick: () => go('customers') },
                      { title: 'Debtors Receivable', sub: 'Unpaid customer invoices', right: formatInr(debtorsDue), onClick: () => go('accounting') },
                      { title: 'Creditors Payable', sub: 'Pending supplier bills', right: formatInr(creditorsDue), onClick: () => go('accounting') },
                      { title: 'Active Coupons', sub: 'Available checkout discounts', right: String(coupons.length), onClick: () => go('coupons') },
                      { title: 'Storage Used', sub: `${(client.storageUsedMb / 1024).toFixed(2)} / ${(client.storageLimitMb / 1024).toFixed(0)} GB`, right: `${client.trafficUsedGb}/${client.trafficLimitGb} GB`, onClick: () => go('cleanup') },
                    ].map((s) => (
                      <button
                        key={s.title}
                        type="button"
                        onClick={s.onClick}
                        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-white/[0.025] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-[#f1f5f9]">{s.title}</div>
                          <div className="truncate text-[12px] text-[#64748b]">{s.sub}</div>
                        </div>
                        <span className="shrink-0 font-mono text-[14px] font-bold text-[#f1f5f9] tabular-nums">
                          {s.right}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* Quick Workspace Navigation Grid */}
            <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {[
                { key: 'analytics' as StoreAdminPage, label: 'Analytics', icon: <BarChart3 className="h-[17px] w-[17px]" /> },
                { key: 'customers' as StoreAdminPage, label: 'Customers', icon: <Users className="h-[17px] w-[17px]" /> },
                { key: 'notifications' as StoreAdminPage, label: 'Notifications', icon: <Bell className="h-[17px] w-[17px]" /> },
                { key: 'products' as StoreAdminPage, label: 'Products', icon: <Package className="h-[17px] w-[17px]" /> },
                { key: 'orders' as StoreAdminPage, label: 'Orders', icon: <ShoppingBag className="h-[17px] w-[17px]" /> },
                { key: 'excel' as StoreAdminPage, label: 'Bulk Excel', icon: <FileSpreadsheet className="h-[17px] w-[17px]" /> },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => go(item.key)}
                  className="flex items-center gap-2.5 rounded-[10px] border border-white/[0.08] bg-[#131822] px-3.5 py-3 text-[13px] font-semibold text-[#94a3b8] transition-colors hover:border-white/[0.16] hover:bg-[#181f2c] hover:text-[#f1f5f9] cursor-pointer"
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </section>
          </>
        )}

        {/* ================= ANALYTICS ================= */}
        {page === 'analytics' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
              {[
                { label: 'Total Revenue', val: formatInr(metrics.totalRevenue), tone: 'text-[#10b981]' },
                { label: 'Avg. Order Value', val: formatInr(orders.length ? metrics.totalRevenue / orders.length : 0), tone: 'text-[#38bdf8]' },
                { label: '7-Day Sales', val: formatInr(metrics.weekRevenue), tone: 'text-[#f1f5f9]' },
                { label: 'Unique Customers', val: String(metrics.customers.length), tone: 'text-[#f59e0b]' },
              ].map((m) => (
                <div key={m.label} className="rounded-[10px] border border-white/[0.08] bg-[#131822] p-4">
                  <div className="text-[12px] text-[#94a3b8]">{m.label}</div>
                  <div className={`mt-2 font-mono text-[24px] font-bold tabular-nums ${m.tone}`}>{m.val}</div>
                </div>
              ))}
            </div>
            <div className={panelCls}>
              <div className={panelHeaderCls}>
                <div>
                  <h2 className="text-[15px] font-semibold">Category Distribution</h2>
                  <p className="text-[12px] text-[#64748b]">Real product counts across your catalog</p>
                </div>
              </div>
              <div className="p-5 space-y-3">
                {metrics.tagCounts.length === 0 ? (
                  <p className="text-[13px] text-[#64748b]">Add products to see category analytics.</p>
                ) : (
                  metrics.tagCounts.map(([cat, count]) => (
                    <div key={cat} className="space-y-1.5">
                      <div className="flex justify-between text-[13px]">
                        <span className="font-medium text-[#f1f5f9]">{cat}</span>
                        <span className="font-mono text-[#94a3b8] tabular-nums">{count} products</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full bg-[#10b981]"
                          style={{ width: `${Math.min(100, (count / Math.max(1, products.length)) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= CUSTOMERS ================= */}
        {page === 'customers' && (
          <div className={panelCls}>
            <div className={panelHeaderCls}>
              <div>
                <h2 className="text-[15px] font-semibold">Customers ({metrics.customers.length})</h2>
                <p className="text-[12px] text-[#64748b]">Compiled automatically from real orders placed on your store</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className={thCls}>Customer</th>
                    <th className={thCls}>Phone</th>
                    <th className={`${thCls} text-right`}>Orders</th>
                    <th className={`${thCls} text-right`}>Total Spent</th>
                    <th className={thCls}>Last Order</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.customers.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-[13.5px] text-[#64748b]">
                        No customers yet. Customers appear here automatically after their first order.
                      </td>
                    </tr>
                  ) : (
                    metrics.customers.map((c) => (
                      <tr key={c.phone || c.name} className="hover:bg-white/[0.025]">
                        <td className={`${tdCls} font-semibold`}>{c.name}</td>
                        <td className={`${tdCls} font-mono text-[#94a3b8]`}>{c.phone || '—'}</td>
                        <td className={`${tdCls} text-right font-mono tabular-nums`}>{c.orders}</td>
                        <td className={`${tdCls} text-right font-mono font-semibold text-[#10b981] tabular-nums`}>
                          {formatInr(c.spent)}
                        </td>
                        <td className={`${tdCls} text-[#94a3b8]`}>{formatRelative(c.lastOrderAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= NOTIFICATIONS ================= */}
        {page === 'notifications' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveSettingsPayload();
              }}
              className={`${panelCls} p-5 space-y-4`}
            >
              <div>
                <h2 className="text-[15px] font-semibold">Running Announcement Bar</h2>
                <p className="text-[12px] text-[#64748b]">
                  Updates the scrolling marquee bar at the top of your live storefront.
                </p>
              </div>
              <div>
                <label className={labelCls}>Announcement Message</label>
                <textarea
                  rows={3}
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder="Free Shipping on Orders Above ₹999 · Use WELCOME10"
                  className={inputCls}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  'Free shipping on prepaid orders above ₹999',
                  'Festive Sale Live — Extra 10% OFF with code WELCOME10',
                  'Express dispatch within 24 hours across India',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAnnouncementText(preset)}
                    className="rounded-lg border border-white/[0.08] bg-[#0f141d] px-2.5 py-1.5 text-[11.5px] text-[#94a3b8] hover:border-[#38bdf8] hover:text-white cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <button type="submit" className={btnPrimaryCls}>
                Save &amp; Publish Announcement
              </button>
            </form>

            <div className={`${panelCls} p-5 space-y-4`}>
              <div>
                <h2 className="text-[15px] font-semibold">Live Notification Preview</h2>
                <p className="text-[12px] text-[#64748b]">How shoppers see your store alert</p>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-white/[0.12] bg-[#1b2230] p-4">
                <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[10px] bg-[#10b981]/15 text-[#10b981]">
                  <Bell className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-bold text-[#f1f5f9]">{client.businessName}</p>
                  <p className="mt-1 text-[12.5px] text-[#94a3b8] break-words">
                    {announcementText || 'Your scrolling announcement message will appear here.'}
                  </p>
                  <p className="mt-1.5 font-mono text-[11.5px] text-[#64748b]">
                    https://{client.customDomain || `${client.subdomain}.shopcom.in`}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= SEO SETTINGS ================= */}
        {page === 'seo' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveSettingsPayload();
            }}
            className={`${panelCls} p-5 space-y-5`}
          >
            <div>
              <h2 className="text-[15px] font-semibold">SEO &amp; Social Presence</h2>
              <p className="text-[12px] text-[#64748b]">
                Configure how your store appears in Google search results and social links.
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-[#0f141d] p-4 space-y-1">
              <p className="font-mono text-[12px] text-[#10b981]">
                https://{client.customDomain || `${client.subdomain}.shopcom.in`}
              </p>
              <p className="text-[17px] font-semibold text-[#38bdf8]">
                {businessName || client.businessName} — Online Store
              </p>
              <p className="text-[13px] text-[#94a3b8]">
                {aboutUs || client.storeTagline || `Shop curated products from ${client.businessName}.`}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Store Brand Title</label>
                <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Custom Domain</label>
                <input value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder="mybrand.in" className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className={labelCls}>Instagram URL</label>
                <input type="url" value={instagramUrl} onChange={(e) => setInstagramUrl(e.target.value)} placeholder="https://instagram.com/..." className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>YouTube URL</label>
                <input type="url" value={youtubeUrl} onChange={(e) => setYoutubeUrl(e.target.value)} placeholder="https://youtube.com/..." className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Facebook URL</label>
                <input type="url" value={facebookUrl} onChange={(e) => setFacebookUrl(e.target.value)} placeholder="https://facebook.com/..." className={inputCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Meta Description / About Us</label>
                <textarea rows={3} value={aboutUs} onChange={(e) => setAboutUs(e.target.value)} className={inputCls} />
              </div>
            </div>
            <button type="submit" className={btnPrimaryCls}>Save SEO Settings</button>
          </form>
        )}

        {/* ================= PAGE BUILDER ================= */}
        {page === 'homepage-builder' && (
          <div className="space-y-5">
            <div className={`${panelCls} p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold">Homepage Builder (7 Section Types)</h2>
                  <p className="text-[12px] text-[#64748b]">Build banners, carousels, YouTube Shorts, and reviews for your storefront.</p>
                </div>
                <button type="button" onClick={() => onOpenStorefront(client.subdomain)} className={btnGhostCls}>
                  Preview Storefront →
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const config: Record<string, unknown> = {};
                  if (secType === 'banner') {
                    if (secBadge.trim()) config.badge = secBadge.trim();
                    if (secImageUrl.trim()) config.imageUrl = secImageUrl.trim();
                  }
                  if (secType === 'productCarousel') config.limit = Number(secLimit || 8);
                  if (secType === 'reviewCarousel') config.limit = Number(secLimit || 6);
                  if (secType === 'spacer') config.height = Number(secHeight || 48);
                  if (secType === 'imageCarousel') {
                    config.autoPlay = true;
                    config.slides = secMultiUrls
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .map((imageUrl) => ({ imageUrl, title: secTitle, subtitle: secSubtitle }));
                  }
                  if (secType === 'youtubeCarousel') {
                    config.youtubeUrls = secMultiUrls
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean);
                  }
                  if (secType === 'heading') config.align = 'center';

                  act(
                    () =>
                      apiFetch(
                        `/api/clients/${clientId}/sections`,
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            sectionType: secType,
                            title: secTitle || (secType === 'spacer' ? 'Spacer' : 'New Section'),
                            subtitle: secSubtitle,
                            ctaLabel: secCta,
                            config,
                          }),
                        },
                        token
                      ).then(() => {
                        setSecTitle('');
                        setSecSubtitle('');
                        setSecBadge('');
                        setSecImageUrl('');
                        setSecMultiUrls('');
                      }),
                    'Homepage section added.'
                  );
                }}
                className="grid grid-cols-1 gap-3 sm:grid-cols-4"
              >
                <select value={secType} onChange={(e) => setSecType(e.target.value as HomepageSectionType)} className={inputCls}>
                  <option value="banner">Banner Hero</option>
                  <option value="heading">Heading Block</option>
                  <option value="productCarousel">Product Carousel</option>
                  <option value="imageCarousel">Image Slide Carousel</option>
                  <option value="youtubeCarousel">YouTube Video Carousel</option>
                  <option value="reviewCarousel">Customer Reviews Carousel</option>
                  <option value="spacer">Vertical Spacer</option>
                </select>
                <input required={secType !== 'spacer'} value={secTitle} onChange={(e) => setSecTitle(e.target.value)} placeholder="Section Title" className={inputCls} />
                <input value={secSubtitle} onChange={(e) => setSecSubtitle(e.target.value)} placeholder="Subtitle" className={inputCls} />
                <input value={secCta} onChange={(e) => setSecCta(e.target.value)} placeholder="Button Label" className={inputCls} />

                {secType === 'banner' && (
                  <>
                    <input value={secBadge} onChange={(e) => setSecBadge(e.target.value)} placeholder="Badge (e.g. New Launch)" className={inputCls} />
                    <input type="url" value={secImageUrl} onChange={(e) => setSecImageUrl(e.target.value)} placeholder="Banner Image URL (https://...)" className={`${inputCls} sm:col-span-3`} />
                  </>
                )}
                {(secType === 'imageCarousel' || secType === 'youtubeCarousel') && (
                  <textarea
                    rows={3}
                    value={secMultiUrls}
                    onChange={(e) => setSecMultiUrls(e.target.value)}
                    placeholder={secType === 'youtubeCarousel' ? 'Paste YouTube URLs / Shorts (one per line)' : 'Paste image URLs (one per line)'}
                    className={`${inputCls} sm:col-span-4 font-mono`}
                  />
                )}
                {(secType === 'productCarousel' || secType === 'reviewCarousel') && (
                  <input type="number" value={secLimit} onChange={(e) => setSecLimit(e.target.value)} placeholder="Max items (e.g. 8)" className={`${inputCls} font-mono`} />
                )}
                {secType === 'spacer' && (
                  <input type="number" value={secHeight} onChange={(e) => setSecHeight(e.target.value)} placeholder="Height px (e.g. 48)" className={`${inputCls} font-mono`} />
                )}
                <button type="submit" className={`${btnPrimaryCls} sm:col-span-4`}>
                  Add Section to Storefront Homepage
                </button>
              </form>
            </div>

            <div className={panelCls}>
              <div className={panelHeaderCls}>
                <h3 className="text-[15px] font-semibold">Active Sections ({sections.length})</h3>
              </div>
              <div className="divide-y divide-white/[0.08]">
                {sections.length === 0 ? (
                  <p className="px-5 py-10 text-center text-[13px] text-[#64748b]">No custom sections added yet.</p>
                ) : (
                  sections.map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
                      <div>
                        <p className="text-[13.5px] font-semibold text-[#f1f5f9]">
                          <span className="mr-2 font-mono text-[11px] uppercase text-[#38bdf8]">{s.sectionType}</span>
                          {s.title}
                        </p>
                        <p className="text-[12px] text-[#64748b]">{s.subtitle || '—'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            act(
                              () =>
                                apiFetch(
                                  `/api/clients/${clientId}/sections/${s.id}`,
                                  { method: 'PATCH', body: JSON.stringify({ isVisible: !s.isVisible }) },
                                  token
                                ).then(() => undefined),
                              s.isVisible ? 'Section hidden.' : 'Section shown.'
                            )
                          }
                          className={`${btnGhostCls} !h-8 !px-3 !text-xs`}
                        >
                          {s.isVisible ? 'Hide' : 'Show'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            act(
                              () => apiFetch(`/api/clients/${clientId}/sections/${s.id}`, { method: 'DELETE' }, token).then(() => undefined),
                              'Section removed.'
                            )
                          }
                          className={`${btnDangerCls} !h-8 !px-3 !text-xs`}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= ORDERS ================= */}
        {page === 'orders' && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  () =>
                    apiFetch(
                      `/api/clients/${clientId}/orders`,
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          customerName: ordCust,
                          customerPhone: ordPhone,
                          itemsSummary: ordItems || 'Store Order',
                          totalAmount: Number(ordTotal),
                          dispatchNow: ordDispatch,
                        }),
                      },
                      token
                    ).then(() => {
                      setOrdCust('');
                      setOrdPhone('');
                      setOrdItems('');
                      setOrdTotal('');
                    }),
                  'Order created.'
                );
              }}
              className={`${panelCls} p-5 space-y-3`}
            >
              <h2 className="text-[15px] font-semibold">Create Manual Order</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
                <input required value={ordCust} onChange={(e) => setOrdCust(e.target.value)} placeholder="Customer Name" className={inputCls} />
                <input required value={ordPhone} onChange={(e) => setOrdPhone(e.target.value)} placeholder="Phone" className={`${inputCls} font-mono`} />
                <input value={ordItems} onChange={(e) => setOrdItems(e.target.value)} placeholder="Items" className={inputCls} />
                <input required type="number" value={ordTotal} onChange={(e) => setOrdTotal(e.target.value)} placeholder="Total (₹)" className={`${inputCls} font-mono`} />
                <button type="submit" disabled={isTrial} className={btnPrimaryCls}>
                  {isTrial ? 'Locked on Trial' : 'Place Order'}
                </button>
              </div>
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[#94a3b8]">
                <input type="checkbox" checked={ordDispatch} onChange={(e) => setOrdDispatch(e.target.checked)} className="accent-[#38bdf8]" />
                Dispatch immediately with Shiprocket (when enabled)
              </label>
            </form>

            <div className={panelCls}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-3.5">
                <div className="inline-flex flex-wrap items-center gap-1 rounded-[9px] border border-white/[0.08] bg-[#0f141d] p-1">
                  {(['all', 'pending', 'shipped', 'delivered'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setOrderFilter(f)}
                      className={`rounded-md px-3 py-1.5 text-[12.5px] font-semibold capitalize cursor-pointer ${
                        orderFilter === f ? 'bg-[#20293a] text-[#f1f5f9]' : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <input
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Search order # or customer..."
                  className={`${inputCls} sm:w-64`}
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <th className={thCls}>Order</th>
                      <th className={thCls}>Customer</th>
                      <th className={thCls}>Payment</th>
                      <th className={thCls}>Shipping / AWB</th>
                      <th className={`${thCls} text-right`}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-5 py-10 text-center text-[13px] text-[#64748b]">
                          No matching orders found.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-white/[0.025]">
                          <td className={`${tdCls} font-mono font-semibold`}>{o.orderNumber}</td>
                          <td className={tdCls}>
                            <div>{o.customerName}</div>
                            <div className="font-mono text-[12px] text-[#64748b]">{o.customerPhone}</div>
                          </td>
                          <td className={`${tdCls} font-mono text-[12.5px] text-[#94a3b8]`}>
                            {o.paymentMethod} · {o.paymentStatus}
                          </td>
                          <td className={tdCls}>
                            <span className="inline-flex items-center gap-1.5 text-[12.5px] capitalize">
                              <span className={`h-[7px] w-[7px] rounded-full ${statusDotColor(o.shippingStatus)}`} />
                              {o.shippingStatus || 'pending'}
                              {o.awbNumber ? <span className="font-mono text-[#64748b]">· {o.awbNumber}</span> : null}
                            </span>
                          </td>
                          <td className={`${tdCls} text-right font-mono font-semibold text-[#10b981] tabular-nums`}>
                            {formatInr(o.totalAmount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= PRODUCTS ================= */}
        {page === 'products' && (
          <div className={panelCls}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
              <div>
                <h2 className="text-[15px] font-semibold">Products ({filteredProducts.length})</h2>
                <p className="text-[12px] text-[#64748b]">All items published on {client.subdomain}.shopcom.in</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search product..."
                  className={`${inputCls} w-48 sm:w-56`}
                />
                <button type="button" onClick={() => go('add-product')} className={btnPrimaryCls}>
                  <Plus className="h-4 w-4" />
                  Add Product
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className={thCls}>Product</th>
                    <th className={thCls}>Category</th>
                    <th className={`${thCls} text-right`}>Price / MRP</th>
                    <th className={`${thCls} text-right`}>Stock</th>
                    <th className={`${thCls} text-right`}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-[13px] text-[#64748b]">
                        No products yet. Click Add Product to create your first item.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-white/[0.025]">
                        <td className={tdCls}>
                          <div className="flex items-center gap-3">
                            {p.imageUrl ? (
                              <img src={p.imageUrl} alt={p.name} referrerPolicy="no-referrer" className="h-10 w-10 shrink-0 rounded-[7px] border border-white/[0.08] bg-[#0f141d] object-cover" />
                            ) : (
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px] border border-white/[0.08] bg-[#0f141d] text-[#64748b]">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                            <span className="font-semibold">{p.name}</span>
                          </div>
                        </td>
                        <td className={`${tdCls} text-[#94a3b8]`}>{p.category}</td>
                        <td className={`${tdCls} text-right font-mono tabular-nums`}>
                          <span className="text-[#10b981] font-semibold">{formatInr(p.price)}</span>
                          {p.compareAtPrice > p.price ? (
                            <span className="ml-1.5 text-[#64748b] line-through">{formatInr(p.compareAtPrice)}</span>
                          ) : null}
                        </td>
                        <td className={`${tdCls} text-right font-mono tabular-nums`}>{p.stock}</td>
                        <td className={`${tdCls} text-right`}>
                          <button
                            type="button"
                            onClick={() =>
                              act(
                                () => apiFetch(`/api/clients/${clientId}/products/${p.id}`, { method: 'DELETE' }, token).then(() => undefined),
                                'Product removed.'
                              )
                            }
                            className={`${btnDangerCls} !h-8 !px-2.5 !text-xs`}
                            title="Delete product"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ================= ADD PRODUCT ================= */}
        {page === 'add-product' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act(
                () =>
                  apiFetch(
                    `/api/clients/${clientId}/products`,
                    {
                      method: 'POST',
                      body: JSON.stringify({
                        name: prodName,
                        price: Number(prodPrice),
                        compareAtPrice: Number(prodCompare || 0),
                        stock: Number(prodStock),
                        category: prodCat,
                        description: prodDesc,
                        imageUrl: prodImgUrl,
                        imageDataUrl: prodImgData || undefined,
                      }),
                    },
                    token
                  ).then(() => {
                    setProdName('');
                    setProdPrice('');
                    setProdCompare('');
                    setProdDesc('');
                    setProdImgUrl('');
                    setProdImgData('');
                  }),
                'Product added to your live storefront.'
              );
            }}
            className={`${panelCls} max-w-3xl p-5 sm:p-6 space-y-4`}
          >
            <div>
              <h2 className="text-[16px] font-semibold">Add New Product</h2>
              <p className="text-[12px] text-[#64748b]">Published immediately on {client.subdomain}.shopcom.in</p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelCls}>Product Name</label>
                <input required value={prodName} onChange={(e) => setProdName(e.target.value)} placeholder="e.g. Personalized LED Photo Frame" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Category</label>
                <input list="store-categories-list" value={prodCat} onChange={(e) => setProdCat(e.target.value)} placeholder="General" className={inputCls} />
                <datalist id="store-categories-list">
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className={labelCls}>Stock Quantity</label>
                <input type="number" value={prodStock} onChange={(e) => setProdStock(e.target.value)} className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className={labelCls}>Selling Price (₹)</label>
                <input required type="number" value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} placeholder="799" className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className={labelCls}>MRP / Compare Price (₹)</label>
                <input type="number" value={prodCompare} onChange={(e) => setProdCompare(e.target.value)} placeholder="1299" className={`${inputCls} font-mono`} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Product Description</label>
                <textarea rows={3} value={prodDesc} onChange={(e) => setProdDesc(e.target.value)} placeholder="Write key features, material & delivery details..." className={inputCls} />
              </div>
              <div className="sm:col-span-2 space-y-2">
                <label className={labelCls}>Product Image</label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input type="url" value={prodImgUrl} onChange={(e) => setProdImgUrl(e.target.value)} placeholder="Paste Image URL (https://...)" className={`${inputCls} flex-1`} />
                  <label className={`${btnGhostCls} shrink-0`}>
                    <Upload className="h-4 w-4" />
                    {prodImgData ? 'Photo Ready' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') setProdImgData(reader.result);
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                </div>
                {(prodImgData || prodImgUrl) && (
                  <img src={prodImgData || prodImgUrl} alt="Product preview" referrerPolicy="no-referrer" className="h-24 w-24 rounded-lg border border-white/10 object-cover bg-[#0f141d]" />
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 pt-2">
              <button type="submit" className={btnPrimaryCls}>Publish Product</button>
              <button type="button" onClick={() => go('products')} className={btnGhostCls}>View All Products</button>
            </div>
          </form>
        )}

        {/* ================= GALLERY ================= */}
        {page === 'gallery' && (
          <div className={panelCls}>
            <div className={panelHeaderCls}>
              <div>
                <h2 className="text-[15px] font-semibold">Image Gallery ({galleryImages.length})</h2>
                <p className="text-[12px] text-[#64748b]">All uploaded and linked images across your store</p>
              </div>
            </div>
            {galleryImages.length === 0 ? (
              <div className="px-5 py-12 text-center text-[13px] text-[#64748b]">
                No images yet. Upload a logo or product photo to populate your gallery.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-5">
                {galleryImages.map((img, i) => (
                  <div key={`${img.url}-${i}`} className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#0f141d]">
                    <img src={img.url} alt={img.label} referrerPolicy="no-referrer" className="aspect-square w-full object-cover" />
                    <div className="flex items-center justify-between gap-2 p-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[12px] font-semibold text-[#f1f5f9]">{img.label}</p>
                        <p className="text-[11px] text-[#64748b]">{img.type}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(`img-${i}`, img.url)}
                        className="shrink-0 rounded-md border border-white/10 p-1.5 text-[#94a3b8] hover:text-white cursor-pointer"
                        title="Copy URL"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= CATEGORIES ================= */}
        {page === 'categories' && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  () =>
                    apiFetch(
                      `/api/clients/${clientId}/categories`,
                      { method: 'POST', body: JSON.stringify({ name: catName, imageUrl: catImgUrl }) },
                      token
                    ).then(() => {
                      setCatName('');
                      setCatImgUrl('');
                    }),
                  'Category added to your store.'
                );
              }}
              className={`${panelCls} p-5 space-y-3`}
            >
              <div className="flex items-center gap-2">
                <FolderPlus className="h-4 w-4 text-[#10b981]" />
                <h2 className="text-[15px] font-semibold">Add Category</h2>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <input required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Category name (e.g. Gift Boxes)" className={inputCls} />
                <input type="url" value={catImgUrl} onChange={(e) => setCatImgUrl(e.target.value)} placeholder="Image URL (optional)" className={`${inputCls} sm:col-span-2`} />
                <button type="submit" className={btnPrimaryCls}>Add Category</button>
              </div>
            </form>

            <div className={panelCls}>
              <div className={panelHeaderCls}>
                <h3 className="text-[15px] font-semibold">Store Categories ({categories.length})</h3>
              </div>
              <div className="divide-y divide-white/[0.08]">
                {categories.length === 0 ? (
                  <p className="px-5 py-10 text-center text-[13px] text-[#64748b]">No categories created yet.</p>
                ) : (
                  categories.map((cat) => (
                    <div key={cat.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="flex items-center gap-3">
                        {cat.imageUrl ? (
                          <img src={cat.imageUrl} alt={cat.name} referrerPolicy="no-referrer" className="h-9 w-9 rounded-lg border border-white/[0.08] object-cover" />
                        ) : (
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0f141d] text-[#64748b]">
                            <Folder className="h-4 w-4" />
                          </div>
                        )}
                        <span className="font-semibold text-[13.5px]">{cat.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          act(
                            () => apiFetch(`/api/clients/${clientId}/categories/${cat.id}`, { method: 'DELETE' }, token).then(() => undefined),
                            'Category removed.'
                          )
                        }
                        className={`${btnDangerCls} !h-8 !px-3 !text-xs`}
                      >
                        Delete
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAGS ================= */}
        {page === 'tags' && (
          <div className={panelCls}>
            <div className={panelHeaderCls}>
              <div>
                <h2 className="text-[15px] font-semibold">Product Tags &amp; Labels</h2>
                <p className="text-[12px] text-[#64748b]">Click a tag to filter matching products</p>
              </div>
            </div>
            <div className="p-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedTag('all');
                  go('products');
                }}
                className={`${btnGhostCls} !h-8 !text-xs`}
              >
                All Products ({products.length})
              </button>
              {metrics.tagCounts.map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setSelectedTag(tag);
                    go('products');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0f141d] px-3 py-1.5 text-[12.5px] font-medium text-[#e2e8f0] hover:border-[#38bdf8] cursor-pointer"
                >
                  <Tag className="h-3.5 w-3.5 text-[#38bdf8]" />
                  <span>{tag}</span>
                  <span className="font-mono text-[#64748b] tabular-nums">({count})</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ================= REVIEWS ================= */}
        {page === 'review' && (
          <div className={panelCls}>
            <div className={panelHeaderCls}>
              <div>
                <h2 className="text-[15px] font-semibold">Customer Reviews ({reviews.length})</h2>
                <p className="text-[12px] text-[#64748b]">Moderate reviews submitted on your storefront</p>
              </div>
            </div>
            <div className="divide-y divide-white/[0.08]">
              {reviews.length === 0 ? (
                <p className="px-5 py-10 text-center text-[13px] text-[#64748b]">No customer reviews submitted yet.</p>
              ) : (
                reviews.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5">
                    <div>
                      <p className="text-[13.5px] font-semibold text-[#f1f5f9]">
                        {r.customerName}{' '}
                        <span className="ml-1 font-mono text-[#f59e0b]">{r.rating}/5 ★</span>
                        <span className={`ml-2 text-[12px] font-normal ${r.isApproved ? 'text-[#10b981]' : 'text-[#f59e0b]'}`}>
                          {r.isApproved ? 'Published' : 'Hidden'}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[13px] text-[#94a3b8]">{r.comment}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          act(
                            () =>
                              apiFetch(
                                `/api/clients/${clientId}/reviews/${r.id}`,
                                { method: 'PATCH', body: JSON.stringify({ isApproved: !r.isApproved }) },
                                token
                              ).then(() => undefined),
                            r.isApproved ? 'Review hidden.' : 'Review published.'
                          )
                        }
                        className={`${btnGhostCls} !h-8 !px-3 !text-xs`}
                      >
                        {r.isApproved ? 'Hide' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          act(
                            () => apiFetch(`/api/clients/${clientId}/reviews/${r.id}`, { method: 'DELETE' }, token).then(() => undefined),
                            'Review deleted.'
                          )
                        }
                        className={`${btnDangerCls} !h-8 !px-3 !text-xs`}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ================= BLOGS ================= */}
        {page === 'blogs' && (
          <div className={`${panelCls} p-8 text-center space-y-3`}>
            <Sparkles className="mx-auto h-7 w-7 text-[#38bdf8]" />
            <h2 className="text-[16px] font-semibold">Brand Story &amp; Blog Pages</h2>
            <p className="mx-auto max-w-md text-[13px] text-[#94a3b8]">
              Edit your live About Us story, Shipping Policy, Refund Policy, Privacy Policy, and Terms directly in Store Settings.
            </p>
            <button type="button" onClick={() => go('settings')} className={btnPrimaryCls}>
              Open Brand Story &amp; Policies
            </button>
          </div>
        )}

        {/* ================= COUPONS ================= */}
        {page === 'coupons' && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  () =>
                    apiFetch(
                      `/api/clients/${clientId}/coupons`,
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          code: cpnCode,
                          title: cpnTitle || cpnCode,
                          discountType: cpnType,
                          discountValue: Number(cpnValue),
                          minOrderAmount: Number(cpnMin || 0),
                        }),
                      },
                      token
                    ).then(() => {
                      setCpnCode('');
                      setCpnTitle('');
                    }),
                  'Coupon created for checkout.'
                );
              }}
              className={`${panelCls} p-5 space-y-3`}
            >
              <h2 className="text-[15px] font-semibold">Create Checkout Coupon</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <input required value={cpnCode} onChange={(e) => setCpnCode(e.target.value.toUpperCase())} placeholder="SAVE10" className={`${inputCls} font-mono uppercase`} />
                <input value={cpnTitle} onChange={(e) => setCpnTitle(e.target.value)} placeholder="Description" className={`${inputCls} sm:col-span-2`} />
                <select value={cpnType} onChange={(e) => setCpnType(e.target.value as 'percent' | 'flat')} className={inputCls}>
                  <option value="percent">% Off</option>
                  <option value="flat">Flat ₹ Off</option>
                </select>
                <input required type="number" value={cpnValue} onChange={(e) => setCpnValue(e.target.value)} placeholder="Value" className={`${inputCls} font-mono`} />
                <input type="number" value={cpnMin} onChange={(e) => setCpnMin(e.target.value)} placeholder="Min Order ₹" className={`${inputCls} font-mono`} />
                <button type="submit" className={`${btnPrimaryCls} sm:col-span-6`}>Create Coupon</button>
              </div>
            </form>

            <div className={panelCls}>
              <div className={panelHeaderCls}>
                <h3 className="text-[15px] font-semibold">Active Coupons ({coupons.length})</h3>
              </div>
              <div className="divide-y divide-white/[0.08]">
                {coupons.length === 0 ? (
                  <p className="px-5 py-10 text-center text-[13px] text-[#64748b]">No coupons created yet.</p>
                ) : (
                  coupons.map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                      <div className="text-[13.5px]">
                        <span className="font-mono font-bold text-[#10b981]">{c.code}</span>
                        <span className="mx-2 text-[#64748b]">·</span>
                        <span>{c.title}</span>
                        <span className="ml-2 text-[12px] text-[#94a3b8]">
                          ({c.discountType === 'flat' ? formatInr(c.discountValue) : `${c.discountValue}%`} off, min {formatInr(c.minOrderAmount)})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          act(
                            () => apiFetch(`/api/clients/${clientId}/coupons/${c.id}`, { method: 'DELETE' }, token).then(() => undefined),
                            'Coupon deleted.'
                          )
                        }
                        className={`${btnDangerCls} !h-8 !px-3 !text-xs`}
                      >
                        Delete
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= BULK EXCEL (CSV) ================= */}
        {page === 'excel' && (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className={`${panelCls} p-5 space-y-4`}>
              <h2 className="text-[15px] font-semibold">Export Store Data (CSV / Excel)</h2>
              <p className="text-[13px] text-[#94a3b8]">Download real spreadsheets of your current catalog and orders.</p>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(`${client.subdomain}-products.csv`, [
                      ['Name', 'Category', 'Price', 'MRP', 'Stock', 'ImageURL', 'Description'],
                      ...products.map((p) => [p.name, p.category, p.price, p.compareAtPrice, p.stock, p.imageUrl, p.description]),
                    ])
                  }
                  className={btnPrimaryCls}
                >
                  <Download className="h-4 w-4" />
                  Export Products ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(`${client.subdomain}-orders.csv`, [
                      ['OrderNo', 'Customer', 'Phone', 'Items', 'Total', 'Payment', 'Status', 'CreatedAt'],
                      ...orders.map((o) => [o.orderNumber, o.customerName, o.customerPhone, o.itemsSummary, o.totalAmount, o.paymentMethod, o.shippingStatus, o.createdAt]),
                    ])
                  }
                  className={btnGhostCls}
                >
                  <Download className="h-4 w-4" />
                  Export Orders ({orders.length})
                </button>
              </div>
            </div>

            <div className={`${panelCls} p-5 space-y-4`}>
              <h2 className="text-[15px] font-semibold">Bulk Import Products (CSV)</h2>
              <p className="text-[13px] text-[#94a3b8]">
                Columns: <span className="font-mono text-[12px] text-[#38bdf8]">Name, Category, Price, MRP, Stock, ImageURL, Description</span>
              </p>
              <input
                ref={csvFileRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleBulkCsvImport(f);
                  e.target.value = '';
                }}
              />
              <button type="button" onClick={() => csvFileRef.current?.click()} className={btnGhostCls}>
                <Upload className="h-4 w-4" />
                Upload CSV File
              </button>
              {bulkStatus && <p className="text-[12.5px] text-[#10b981]">{bulkStatus}</p>}
            </div>
          </div>
        )}

        {/* ================= API INTEGRATIONS ================= */}
        {page === 'api-integrations' && (
          <div className="space-y-4">
            {[
              {
                label: 'Razorpay Payments',
                field: 'razorpayMode',
                current: client.razorpayMode,
                allowed: client.allowShopcomRazorpay,
                rate: `${platformSettings.razorpayPlatformFeePercent}% platform fee`,
                hasOwn: client.hasOwnRazorpay,
                ownInputs: (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input value={rzpKeyId} onChange={(e) => setRzpKeyId(e.target.value)} placeholder="Own Razorpay Key ID" className={`${inputCls} font-mono`} />
                    <input type="password" value={rzpKeySecret} onChange={(e) => setRzpKeySecret(e.target.value)} placeholder="Own Razorpay Key Secret" className={`${inputCls} font-mono`} />
                  </div>
                ),
                extraPayload: { ownRazorpayKeyId: rzpKeyId, ownRazorpayKeySecret: rzpKeySecret },
              },
              {
                label: 'Shiprocket Shipping',
                field: 'shiprocketMode',
                current: client.shiprocketMode,
                allowed: client.allowShopcomShiprocket,
                rate: `+${platformSettings.shiprocketMarkupPercent}% handling markup from Wallet`,
                hasOwn: client.hasOwnShiprocket,
                ownInputs: (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input value={srEmail} onChange={(e) => setSrEmail(e.target.value)} placeholder="Own Shiprocket Email" className={inputCls} />
                    <input type="password" value={srPass} onChange={(e) => setSrPass(e.target.value)} placeholder="Own Shiprocket Password" className={inputCls} />
                  </div>
                ),
                extraPayload: { ownShiprocketEmail: srEmail, ownShiprocketPassword: srPass },
              },
              {
                label: 'WhatsApp Cloud API',
                field: 'whatsappMode',
                current: client.whatsappMode,
                allowed: client.allowShopcomWhatsapp,
                rate: `₹${platformSettings.whatsappMessageRateInr.toFixed(2)} per message from Wallet`,
                hasOwn: client.hasOwnWhatsapp,
                ownInputs: (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input value={waPhoneId} onChange={(e) => setWaPhoneId(e.target.value)} placeholder="Own Phone Number ID" className={`${inputCls} font-mono`} />
                    <input type="password" value={waToken} onChange={(e) => setWaToken(e.target.value)} placeholder="Own Access Token" className={`${inputCls} font-mono`} />
                  </div>
                ),
                extraPayload: { ownWhatsappPhoneId: waPhoneId, ownWhatsappToken: waToken },
              },
            ].map((api) => (
              <div key={api.field} className={`${panelCls} p-5 space-y-3.5`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[15px] font-semibold">{api.label}</h3>
                    <p className="text-[12px] text-[#94a3b8]">
                      ShopCom Managed: {api.rate} ·{' '}
                      <span className={api.allowed ? 'text-[#10b981]' : 'text-[#fda4af]'}>
                        {api.allowed ? 'Approved' : 'Locked by Admin'}
                      </span>
                    </p>
                  </div>
                  <span className="font-mono text-[12px] text-[#38bdf8]">Mode: {api.current}</span>
                </div>
                {api.ownInputs}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isTrial}
                    onClick={() =>
                      act(
                        () => apiFetch(`/api/clients/${clientId}/integrations`, { method: 'PATCH', body: JSON.stringify({ [api.field]: 'disabled' }) }, token).then(() => undefined),
                        `${api.label} disabled.`
                      )
                    }
                    className={btnGhostCls}
                  >
                    Disable
                  </button>
                  <button
                    type="button"
                    disabled={isTrial || !api.allowed}
                    onClick={() =>
                      act(
                        () => apiFetch(`/api/clients/${clientId}/integrations`, { method: 'PATCH', body: JSON.stringify({ [api.field]: 'shopcom' }) }, token).then(() => undefined),
                        `${api.label} switched to ShopCom Managed.`
                      )
                    }
                    className={btnPrimaryCls}
                  >
                    Use ShopCom API
                  </button>
                  <button
                    type="button"
                    disabled={isTrial}
                    onClick={() =>
                      act(
                        () => apiFetch(`/api/clients/${clientId}/integrations`, { method: 'PATCH', body: JSON.stringify({ [api.field]: 'own', ...api.extraPayload }) }, token).then(() => undefined),
                        `${api.label} switched to your own credentials.`
                      )
                    }
                    className="inline-flex h-9 items-center justify-center rounded-lg bg-[#38bdf8] px-3.5 text-[13px] font-semibold text-[#082032] hover:bg-[#7dd3fc] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    Save &amp; Use Own API {api.hasOwn ? '(Saved)' : ''}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ================= STORAGE CLEANUP ================= */}
        {page === 'cleanup' && (
          <div className="space-y-5">
            <div className={`${panelCls} p-5 space-y-4`}>
              <h2 className="text-[15px] font-semibold">Hosting &amp; Traffic Quota</h2>
              <div className="space-y-3.5 text-[13px] tabular-nums">
                <div>
                  <div className="flex justify-between">
                    <span className="text-[#94a3b8]">Storage Used</span>
                    <span className="font-mono">{(client.storageUsedMb / 1024).toFixed(2)} / {(client.storageLimitMb / 1024).toFixed(0)} GB</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="h-full bg-[#10b981]" style={{ width: `${Math.min(100, (client.storageUsedMb / Math.max(1, client.storageLimitMb)) * 100)}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between">
                    <span className="text-[#94a3b8]">Annual Traffic</span>
                    <span className="font-mono">{client.trafficUsedGb} / {client.trafficLimitGb} GB</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                    <div className="h-full bg-[#38bdf8]" style={{ width: `${Math.min(100, (client.trafficUsedGb / Math.max(1, client.trafficLimitGb)) * 100)}%` }} />
                  </div>
                </div>
              </div>
            </div>
            <div className={`${panelCls} p-5`}>
              <h3 className="text-[15px] font-semibold mb-3">Media Inventory ({galleryImages.length} assets)</h3>
              <p className="text-[13px] text-[#94a3b8]">
                Manage product &amp; category images from <button type="button" onClick={() => go('gallery')} className="text-[#38bdf8] hover:underline cursor-pointer">Image Gallery</button> or delete unused products to free storage.
              </p>
            </div>
          </div>
        )}

        {/* ================= ACCOUNTING ================= */}
        {page === 'accounting' && (
          <div className="space-y-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  () =>
                    apiFetch(
                      `/api/clients/${clientId}/accounting`,
                      {
                        method: 'POST',
                        body: JSON.stringify({ entryType: accType, partyName: accParty, amount: Number(accAmount), taxAmount: Number(accTax), referenceNo: accRef }),
                      },
                      token
                    ).then(() => {
                      setAccParty('');
                      setAccAmount('');
                      setAccTax('0');
                      setAccRef('');
                    }),
                  'Ledger entry recorded.'
                );
              }}
              className={`${panelCls} p-5 space-y-3`}
            >
              <h2 className="text-[15px] font-semibold">Billing &amp; Accounting (Debtors &amp; Creditors)</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <select value={accType} onChange={(e) => setAccType(e.target.value as 'invoice_debtor' | 'bill_creditor')} className={inputCls}>
                  <option value="invoice_debtor">Debtor (Receivable)</option>
                  <option value="bill_creditor">Creditor (Payable)</option>
                </select>
                <input required value={accParty} onChange={(e) => setAccParty(e.target.value)} placeholder="Party / Customer" className={inputCls} />
                <input value={accRef} onChange={(e) => setAccRef(e.target.value)} placeholder="Invoice / Bill #" className={`${inputCls} font-mono`} />
                <input required type="number" value={accAmount} onChange={(e) => setAccAmount(e.target.value)} placeholder="Amount (₹)" className={`${inputCls} font-mono`} />
                <input type="number" value={accTax} onChange={(e) => setAccTax(e.target.value)} placeholder="GST (₹)" className={`${inputCls} font-mono`} />
                <button type="submit" className={btnPrimaryCls}>Save Entry</button>
              </div>
            </form>

            <div className={panelCls}>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <th className={thCls}>Type</th>
                      <th className={thCls}>Party</th>
                      <th className={thCls}>Ref</th>
                      <th className={`${thCls} text-right`}>Amount</th>
                      <th className={`${thCls} text-right`}>GST</th>
                      <th className={`${thCls} text-right`}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounting.length === 0 ? (
                      <tr><td colSpan={6} className="px-5 py-10 text-center text-[13px] text-[#64748b]">No ledger entries yet.</td></tr>
                    ) : (
                      accounting.map((a) => (
                        <tr key={a.id} className="hover:bg-white/[0.025]">
                          <td className={tdCls}>{a.entryType === 'invoice_debtor' ? 'Debtor' : 'Creditor'}</td>
                          <td className={`${tdCls} font-semibold`}>{a.partyName}</td>
                          <td className={`${tdCls} font-mono text-[#94a3b8]`}>{a.referenceNo || '—'}</td>
                          <td className={`${tdCls} text-right font-mono tabular-nums`}>{formatInr(a.amount)}</td>
                          <td className={`${tdCls} text-right font-mono tabular-nums text-[#94a3b8]`}>{formatInr(a.taxAmount)}</td>
                          <td className={`${tdCls} text-right`}>
                            {a.status === 'paid' ? (
                              <span className="font-mono text-[#10b981]">paid</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  act(
                                    () => apiFetch(`/api/clients/${clientId}/accounting/${a.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'paid' }) }, token).then(() => undefined),
                                    'Marked as paid.'
                                  )
                                }
                                className={`${btnGhostCls} !h-7 !px-2.5 !text-xs`}
                              >
                                Mark Paid
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= WALLET ================= */}
        {page === 'wallet' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    () => apiFetch(`/api/clients/${clientId}/wallet/recharge`, { method: 'POST', body: JSON.stringify({ amount: Number(rechargeAmt) }) }, token).then(() => undefined),
                    'Wallet recharged successfully.'
                  );
                }}
                className={`${panelCls} p-5 space-y-3`}
              >
                <h3 className="text-[15px] font-semibold">Recharge Wallet</h3>
                <p className="text-[12.5px] text-[#94a3b8]">
                  Current Balance: <span className="font-mono font-bold text-[#10b981]">{formatInr(client.walletBalance)}</span>
                </p>
                <div className="flex gap-2">
                  <input type="number" min={100} value={rechargeAmt} onChange={(e) => setRechargeAmt(e.target.value)} className={`${inputCls} font-mono`} />
                  <button type="submit" className={btnPrimaryCls}>Add Funds</button>
                </div>
              </form>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  act(
                    () => apiFetch(`/api/clients/${clientId}/wallet/withdraw`, { method: 'POST', body: JSON.stringify({ amount: Number(withdrawAmt) }) }, token).then(() => setWithdrawAmt('')),
                    'Withdrawal request sent to ShopCom Admin.'
                  );
                }}
                className={`${panelCls} p-5 space-y-3`}
              >
                <h3 className="text-[15px] font-semibold">Withdraw to Bank</h3>
                <p className="text-[12.5px] text-[#94a3b8]">
                  Destination: <span className="font-mono text-[#f1f5f9]">{client.bankAccountNumberMasked || client.upiId || 'Set bank details in Settings'}</span>
                </p>
                <div className="flex gap-2">
                  <input type="number" min={100} value={withdrawAmt} onChange={(e) => setWithdrawAmt(e.target.value)} placeholder="Amount (₹)" className={`${inputCls} font-mono`} />
                  <button type="submit" className={btnGhostCls}>Request Payout</button>
                </div>
              </form>
            </div>

            <div className={panelCls}>
              <div className={panelHeaderCls}>
                <h3 className="text-[15px] font-semibold">Wallet Ledger</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr>
                      <th className={thCls}>Description</th>
                      <th className={thCls}>Ref</th>
                      <th className={`${thCls} text-right`}>Amount</th>
                      <th className={`${thCls} text-right`}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.length === 0 ? (
                      <tr><td colSpan={4} className="px-5 py-10 text-center text-[13px] text-[#64748b]">No transactions yet.</td></tr>
                    ) : (
                      transactions.map((t) => (
                        <tr key={t.id} className="hover:bg-white/[0.025]">
                          <td className={tdCls}>{t.description}</td>
                          <td className={`${tdCls} font-mono text-[#94a3b8]`}>{t.referenceId}</td>
                          <td className={`${tdCls} text-right font-mono font-semibold tabular-nums ${t.direction === 'credit' ? 'text-[#10b981]' : 'text-[#fda4af]'}`}>
                            {t.direction === 'credit' ? '+' : '-'}{formatInr(t.amount)}
                          </td>
                          <td className={`${tdCls} text-right font-mono text-[#94a3b8]`}>{t.status}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= SETTINGS ================= */}
        {page === 'settings' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveSettingsPayload();
            }}
            className={`${panelCls} p-5 sm:p-6 space-y-6`}
          >
            <div>
              <h2 className="text-[16px] font-semibold">Store, Branding, Password, DNS &amp; Bank Settings</h2>
              <p className="mt-1 text-[12.5px] text-[#94a3b8]">
                Dedicated Admin Login URL:{' '}
                <span className="font-mono text-[#38bdf8]">https://{client.subdomain}.shopcom.in/admin/</span>
              </p>
            </div>

            {/* Brand Logo */}
            <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#0f141d] p-4 sm:flex-row sm:items-center">
              {logoDataUrl || logoUrl ? (
                <img
                  src={logoDataUrl || logoUrl}
                  alt="Brand logo"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 shrink-0 rounded-lg border border-white/10 bg-white object-contain p-1"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/20 text-[10px] text-[#64748b]">
                  No Logo
                </div>
              )}
              <div className="flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className={`${btnGhostCls} !h-8 !text-xs`}>
                    Upload New Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') setLogoDataUrl(reader.result);
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  {(logoDataUrl || logoUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoDataUrl('');
                        setLogoUrl('');
                      }}
                      className="text-xs text-[#fda4af] hover:underline cursor-pointer"
                    >
                      Remove Logo
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  value={logoUrl}
                  onChange={(e) => {
                    setLogoUrl(e.target.value);
                    if (e.target.value) setLogoDataUrl('');
                  }}
                  placeholder="Or paste brand logo URL (https://...)"
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}>Business Name</label>
                <input value={businessName} onChange={(e) => setBusinessName(e.target.value)} required className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Business Email</label>
                <input type="email" value={businessEmail} onChange={(e) => setBusinessEmail(e.target.value)} required className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>New Admin Password (optional)</label>
                <input type="password" minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Leave blank to keep current" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Custom Domain (optional)</label>
                <input value={customDomain} onChange={(e) => setCustomDomain(e.target.value)} placeholder="mybrand.in" className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className={labelCls}>GSTIN</label>
                <input value={gstin} onChange={(e) => setGstin(e.target.value)} placeholder="29ABCDE1234F1Z5" className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className={labelCls}>Storefront Theme</label>
                <select value={frontendTheme} onChange={(e) => setFrontendTheme(e.target.value as FrontendTheme)} className={inputCls}>
                  <option value="dark">Dark Premium (Default)</option>
                  <option value="light">Warm Boutique Luxury (Light)</option>
                </select>
              </div>

              {/* GitHub-Style Custom Domain DNS Setup */}
              <div className="sm:col-span-2 rounded-xl border border-white/[0.08] bg-[#0f141d] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[14px] font-semibold flex items-center gap-2">
                      <Globe className="h-4 w-4 text-[#38bdf8]" />
                      Custom Domain DNS Settings (GitHub Pages style)
                    </h3>
                    <p className="mt-0.5 text-[12px] text-[#94a3b8]">
                      Your live subdomain <span className="font-mono text-[#38bdf8]">{client.subdomain}.shopcom.in</span> is active now. To link your own domain, add either DNS record below and click Verify DNS.
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase text-[#10b981]">
                    {client.domainStatus === 'verified' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {client.domainStatus || 'subdomain_active'}
                  </span>
                </div>

                {client.customDomain ? (
                  <>
                    <div className="overflow-x-auto rounded-lg border border-white/[0.08]">
                      <table className="w-full border-collapse text-left text-[12px]">
                        <thead>
                          <tr>
                            <th className={thCls}>Type</th>
                            <th className={thCls}>Host / Name</th>
                            <th className={thCls}>Target / Value</th>
                            <th className={`${thCls} text-right`}>Copy</th>
                          </tr>
                        </thead>
                        <tbody className="font-mono">
                          <tr>
                            <td className={`${tdCls} text-[#38bdf8] font-bold`}>CNAME</td>
                            <td className={tdCls}>{client.customDomain}</td>
                            <td className={tdCls}>shopcom.in</td>
                            <td className={`${tdCls} text-right`}>
                              <button type="button" onClick={() => copyText('cname', 'shopcom.in')} className={`${btnGhostCls} !h-7 !px-2.5 !text-[11px]`}>
                                <Copy className="h-3 w-3" />
                                {copiedKey === 'cname' ? 'Copied' : 'Copy'}
                              </button>
                            </td>
                          </tr>
                          <tr>
                            <td className={`${tdCls} text-[#c084fc] font-bold`}>TXT</td>
                            <td className={tdCls}>_shopcom.{client.customDomain}</td>
                            <td className={`${tdCls} break-all`}>{client.dnsVerifyToken || 'Save settings to generate token'}</td>
                            <td className={`${tdCls} text-right`}>
                              {client.dnsVerifyToken && (
                                <button type="button" onClick={() => copyText('txt', client.dnsVerifyToken || '')} className={`${btnGhostCls} !h-7 !px-2.5 !text-[11px]`}>
                                  <Copy className="h-3 w-3" />
                                  {copiedKey === 'txt' ? 'Copied' : 'Copy'}
                                </button>
                              )}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button type="button" disabled={dnsBusy} onClick={handleVerifyDns} className={btnGhostCls}>
                        <RefreshCw className={`h-3.5 w-3.5 ${dnsBusy ? 'animate-spin' : ''}`} />
                        {dnsBusy ? 'Checking DNS...' : 'Verify DNS Now'}
                      </button>
                      {dnsMessage && (
                        <span className={`text-[12px] font-medium ${dnsMessage.ok ? 'text-[#10b981]' : 'text-[#fde68a]'}`}>
                          {dnsMessage.text}
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-[12px] text-[#64748b]">
                    Enter your domain above (for example <span className="font-mono text-[#e2e8f0]">mybrand.in</span>) and click Save Settings to generate CNAME &amp; TXT records.
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className={labelCls}>Shiprocket Pickup Address</label>
                <input value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} placeholder="Full warehouse / shop address with PIN" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Bank Account Holder Name</label>
                <input value={bankName} onChange={(e) => setBankName(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Bank Account Number {client.bankAccountNumberMasked ? `(Saved: ${client.bankAccountNumberMasked})` : ''}</label>
                <input value={bankAcct} onChange={(e) => setBankAcct(e.target.value)} placeholder="Enter to update" className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className={labelCls}>IFSC Code</label>
                <input value={bankIfsc} onChange={(e) => setBankIfsc(e.target.value)} className={`${inputCls} font-mono`} />
              </div>
              <div>
                <label className={labelCls}>UPI ID</label>
                <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="store@upi" className={`${inputCls} font-mono`} />
              </div>

              <div className="sm:col-span-2 border-t border-white/[0.08] pt-4">
                <h3 className="text-[14px] font-semibold">Shipping, Payment &amp; Store Policies</h3>
              </div>
              <div>
                <label className={labelCls}>Running Announcement Bar</label>
                <input value={announcementText} onChange={(e) => setAnnouncementText(e.target.value)} placeholder="Free shipping above ₹999 · Use WELCOME10" className={inputCls} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Flat Shipping (₹)</label>
                  <input type="number" value={shippingFee} onChange={(e) => setShippingFee(e.target.value)} className={`${inputCls} font-mono`} />
                </div>
                <div>
                  <label className={labelCls}>Free Above (₹)</label>
                  <input type="number" value={freeShipAbove} onChange={(e) => setFreeShipAbove(e.target.value)} className={`${inputCls} font-mono`} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-[13px] text-[#e2e8f0]">
                <input type="checkbox" checked={codEnabled} onChange={(e) => setCodEnabled(e.target.checked)} className="accent-[#10b981]" />
                Enable Cash on Delivery (COD)
              </label>
              <label className="flex items-center gap-2 text-[13px] text-[#e2e8f0]">
                <input type="checkbox" checked={advanceEnabled} onChange={(e) => setAdvanceEnabled(e.target.checked)} className="accent-[#10b981]" />
                Enable Partial Advance Payment
              </label>
              <textarea rows={2} value={aboutUs} onChange={(e) => setAboutUs(e.target.value)} placeholder="About Us text" className={`${inputCls} sm:col-span-2`} />
              <textarea rows={2} value={shippingPolicy} onChange={(e) => setShippingPolicy(e.target.value)} placeholder="Shipping Policy" className={inputCls} />
              <textarea rows={2} value={refundPolicy} onChange={(e) => setRefundPolicy(e.target.value)} placeholder="Refund Policy" className={inputCls} />
              <textarea rows={2} value={privacyPolicy} onChange={(e) => setPrivacyPolicy(e.target.value)} placeholder="Privacy Policy" className={inputCls} />
              <textarea rows={2} value={termsPolicy} onChange={(e) => setTermsPolicy(e.target.value)} placeholder="Terms & Conditions" className={inputCls} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button type="submit" className={btnPrimaryCls}>Save All Settings</button>
              <p className="text-[12px] text-[#64748b]">Available plans: {plans.map((p) => p.name).join(' · ')}</p>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};
