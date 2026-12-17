export type ProductCategory =
  | 'ecommerce_catalogue'
  | 'ecommerce_full'
  | 'booking'
  | 'portfolio'
  | 'restaurant';

export type BillingStatus = 'trial' | 'active' | 'expired' | 'suspended';
export type DomainStatus = 'subdomain_active' | 'pending_dns' | 'verified';
export type ApiMode = 'disabled' | 'shopcom' | 'own';

export interface Plan {
  id: string;
  name: string;
  category: ProductCategory;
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

export interface ClientAccount {
  id: string;
  businessName: string;
  ownerName: string;
  username: string;
  email: string;
  phone: string;
  planId: string;
  planName?: string;
  billingStatus: BillingStatus;
  trialEndsAt: string | null;
  planRenewsAt: string | null;
  createdAt: string;
  subdomain: string;
  customDomain: string | null;
  domainStatus: DomainStatus;
  storageUsedMb: number;
  storageLimitMb: number;
  trafficUsedGb: number;
  trafficLimitGb: number;
  templateSlotId: string;
  walletBalance: number;
  allowShopcomRazorpay: boolean;
  allowShopcomShiprocket: boolean;
  allowShopcomWhatsapp: boolean;
  allowShopcomGemini: boolean;
  razorpayMode: ApiMode;
  shiprocketMode: ApiMode;
  whatsappMode: ApiMode;
  geminiMode: 'disabled' | 'shopcom';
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
  seoTitle: string;
  seoDescription: string;
  isPublished: boolean;
  createdAt: string;
}

export interface HomepageSection {
  id: string;
  clientId: string;
  sectionType: 'hero' | 'featured_products' | 'banner' | 'testimonials' | 'contact';
  title: string;
  subtitle: string;
  ctaLabel: string;
  isVisible: boolean;
  sortOrder: number;
}

export interface Milestone {
  id: string;
  clientId: string;
  clientName?: string;
  title: string;
  phase: string;
  status: 'pending' | 'in_progress' | 'completed';
  dueDate: string;
  notes: string;
}

export interface AccountingEntry {
  id: string;
  clientId: string;
  entryType: 'invoice_debtor' | 'bill_creditor' | 'payment_in' | 'payment_out';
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
  txType:
    | 'wallet_recharge'
    | 'razorpay_collection'
    | 'razorpay_fee'
    | 'shiprocket_charge'
    | 'whatsapp_charge'
    | 'withdrawal_request'
    | 'withdrawal_paid'
    | 'owner_adjustment';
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
  paymentMethod: 'shopcom_razorpay' | 'own_razorpay' | 'cod';
  paymentStatus: 'paid' | 'pending';
  shippingMode: 'shopcom_shiprocket' | 'own_shiprocket' | 'manual';
  shippingStatus: 'new' | 'dispatched' | 'delivered';
  awbNumber: string;
  shippingFeeCharged: number;
  disbursementStatus: 'na' | 'pending_settlement' | 'credited_to_wallet';
  createdAt: string;
}

export interface Enquiry {
  id: string;
  clientId: string | null;
  clientName?: string;
  name: string;
  phone: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'contacted' | 'closed';
  createdAt: string;
}

export interface TemplateSlot {
  id: string;
  name: string;
  category: ProductCategory;
  version: string;
  routePrefix: string;
  status: 'awaiting_code' | 'ready';
  description: string;
}

export interface PlatformSettings {
  razorpayPlatformFeePercent: number;
  shiprocketMarkupPercent: number;
  whatsappMessageRateInr: number;
  whatsappApiConfigured: boolean;
  razorpayConfigured: boolean;
  shiprocketConfigured: boolean;
  geminiConfigured: boolean;
  ownerPasscodeEnvLocked?: boolean;
}

export interface AuthSession {
  token: string;
  role: 'owner' | 'client';
  clientId?: string;
  displayName: string;
  phone?: string;
}
