export type ProductType = string;

export type AppRoute =
  | 'home'
  | 'customer_login'
  | 'launch'
  | 'portal'
  | 'dashboard'
  | 'admin_login'
  | 'admin'
  | 'store_admin_login'
  | 'storefront'
  | 'template_preview';

export type FrontendTheme = 'light' | 'dark';

export type HomepageSectionType =
  | 'heading'
  | 'banner'
  | 'productCarousel'
  | 'imageCarousel'
  | 'youtubeCarousel'
  | 'reviewCarousel'
  | 'spacer';

export interface HomepageSlide {
  imageUrl: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaLink?: string;
}

export interface HomepageSectionConfig {
  badge?: string;
  imageUrl?: string;
  ctaLink?: string;
  limit?: number;
  autoPlay?: boolean;
  height?: number;
  slides?: HomepageSlide[];
  youtubeUrls?: string[];
  category?: string;
  align?: 'left' | 'center';
}

export interface SessionState {
  token: string;
  role: 'customer' | 'client' | 'owner';
  userId?: string;
  clientId?: string;
  email?: string;
  displayName: string;
  phone?: string;
  subdomain?: string;
}

export interface OnboardedInfo {
  subdomain: string;
  businessName: string;
  email: string;
  logoUrl?: string;
}

export interface ProductVideo {
  id: string;
  title: string;
  url: string;
  thumbnailUrl?: string;
}

export interface WebsiteTemplate {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  version: string;
  previewImageUrl: string;
  engine: 'builtin_ecommerce' | 'zip_static';
  zipMediaKey: string;
  zipSizeBytes: number;
  fileCount: number;
  manifest: Record<string, unknown>;
  isActive: boolean;
  linkedProductCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogProduct {
  id: string;
  slug: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  images: string[];
  videos: ProductVideo[];
  features: string[];
  templateId: string | null;
  templateSlug?: string | null;
  templateName?: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Plan {
  id: string;
  productId: string;
  name: string;
  productType: ProductType;
  audience: string;
  tagline: string;
  firstYearPrice: number;
  renewalPrice: number;
  storageLimitMb: number;
  trafficLimitGb: number;
  trialDays: number;
  features: string[];
  isActive: boolean;
  sortOrder: number;
}

export interface Offer {
  id: string;
  code: string;
  title: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  applicablePlanId: string | null;
  isActive: boolean;
  validUntil: string;
}

export interface PlatformSettings {
  razorpayPlatformFeePercent: number;
  shiprocketMarkupPercent: number;
  whatsappMessageRateInr: number;
  whatsappApiConfigured: boolean;
  razorpayConfigured: boolean;
  shiprocketConfigured: boolean;
  ownerPasscodeEnvLocked?: boolean;
}

export interface SubdomainCheck {
  subdomain: string;
  fqdn: string;
  available: boolean;
  reason: string;
}

export interface ClientCategory {
  id: string;
  clientId: string;
  name: string;
  slug: string;
  imageUrl: string;
  sortOrder: number;
  createdAt: string;
}

export interface ClientAccount {
  id: string;
  userId?: string | null;
  businessName: string;
  ownerName: string;
  username: string;
  email: string;
  phone: string;
  planId: string;
  productId?: string | null;
  templateId?: string | null;
  planName?: string;
  productType?: ProductType;
  billingStatus: 'trial' | 'active' | 'expired' | 'suspended';
  trialEndsAt: string | null;
  planRenewsAt: string | null;
  createdAt: string;
  subdomain: string;
  customDomain: string | null;
  domainStatus: string;
  dnsVerifyToken?: string;
  storageUsedMb: number;
  storageLimitMb: number;
  trafficUsedGb: number;
  trafficLimitGb: number;
  walletBalance: number;
  allowShopcomRazorpay: boolean;
  allowShopcomShiprocket: boolean;
  allowShopcomWhatsapp: boolean;
  razorpayMode: 'disabled' | 'shopcom' | 'own';
  shiprocketMode: 'disabled' | 'shopcom' | 'own';
  whatsappMode: 'disabled' | 'shopcom' | 'own';
  hasOwnRazorpay: boolean;
  hasOwnShiprocket: boolean;
  hasOwnWhatsapp: boolean;
  storeTagline: string;
  gstin: string;
  businessAddress: string;
  pickupAddress: string;
  supportEmail: string;
  supportPhone: string;
  bankAccountName: string;
  bankAccountNumberMasked: string;
  bankIfsc: string;
  upiId: string;
  logoUrl: string;
  frontendTheme: FrontendTheme;
  announcementText: string;
  aboutUs: string;
  shippingPolicy: string;
  refundPolicy: string;
  privacyPolicy: string;
  termsPolicy: string;
  instagramUrl: string;
  youtubeUrl: string;
  facebookUrl: string;
  codEnabled: boolean;
  advancePaymentEnabled: boolean;
  shippingFlatFee: number;
  freeShippingAbove: number;
}

export interface ClientProduct {
  id: string;
  clientId: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  compareAtPrice: number;
  stock: number;
  description: string;
  imageUrl: string;
  isPublished: boolean;
  createdAt: string;
}

export interface HomepageSection {
  id: string;
  clientId: string;
  sectionType: HomepageSectionType | string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  config: HomepageSectionConfig;
  isVisible: boolean;
  sortOrder: number;
}

export interface ClientCoupon {
  id: string;
  clientId: string;
  code: string;
  title: string;
  discountType: 'percent' | 'flat';
  discountValue: number;
  minOrderAmount: number;
  isActive: boolean;
  createdAt: string;
}

export interface ClientReview {
  id: string;
  clientId: string;
  productId: string | null;
  customerName: string;
  rating: number;
  comment: string;
  isApproved: boolean;
  createdAt: string;
}

export interface StorefrontTenant {
  id: string;
  businessName: string;
  subdomain: string;
  customDomain: string | null;
  billingStatus: string;
  storeTagline: string;
  supportEmail: string;
  supportPhone: string;
  logoUrl: string;
  frontendTheme: FrontendTheme;
  announcementText: string;
  aboutUs: string;
  shippingPolicy: string;
  refundPolicy: string;
  privacyPolicy: string;
  termsPolicy: string;
  instagramUrl: string;
  youtubeUrl: string;
  facebookUrl: string;
  codEnabled: boolean;
  advancePaymentEnabled: boolean;
  shippingFlatFee: number;
  freeShippingAbove: number;
  razorpayMode: string;
  allowShopcomRazorpay: boolean;
  templateId?: string | null;
  templateEngine?: 'builtin_ecommerce' | 'zip_static' | null;
  templateSlug?: string | null;
}

export interface StorefrontPayload {
  tenant: StorefrontTenant;
  products: ClientProduct[];
  categories: string[];
  sections: HomepageSection[];
  coupons: ClientCoupon[];
  reviews: ClientReview[];
}

export interface Milestone {
  id: string;
  clientId: string;
  title: string;
  phase: string;
  status: 'completed' | 'in_progress' | 'upcoming';
  dueDate: string;
  notes: string;
}

export interface AccountingEntry {
  id: string;
  clientId: string;
  entryType: 'invoice_debtor' | 'bill_creditor';
  partyName: string;
  partyPhone: string;
  referenceNo: string;
  amount: number;
  taxAmount: number;
  dueDate: string;
  status: 'unpaid' | 'partial' | 'paid';
  notes: string;
  createdAt: string;
}

export interface WalletTransaction {
  id: string;
  clientId: string;
  clientName?: string;
  txType: string;
  amount: number;
  grossAmount: number;
  feeAmount: number;
  direction: 'credit' | 'debit';
  status: 'completed' | 'pending' | 'rejected';
  description: string;
  referenceId: string;
  createdAt: string;
}

export interface ClientOrder {
  id: string;
  clientId: string;
  clientName?: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  itemsSummary: string;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  shippingMode: string;
  shippingStatus: string;
  awbNumber: string;
  shippingFeeCharged: number;
  disbursementStatus: string;
  createdAt: string;
}

export interface Enquiry {
  id: string;
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}
