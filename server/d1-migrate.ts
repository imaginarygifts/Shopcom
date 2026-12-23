import type { SqlDb } from './sql.ts';

const SCHEMA_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS system_config (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS website_templates (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'ecommerce',
    description TEXT NOT NULL DEFAULT '',
    version TEXT NOT NULL DEFAULT '1.0.0',
    preview_image_url TEXT NOT NULL DEFAULT '',
    engine TEXT NOT NULL DEFAULT 'zip_static',
    zip_media_key TEXT NOT NULL DEFAULT '',
    zip_size_bytes INTEGER NOT NULL DEFAULT 0,
    file_count INTEGER NOT NULL DEFAULT 0,
    manifest_json TEXT NOT NULL DEFAULT '{}',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'website',
    tagline TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    images_json TEXT NOT NULL DEFAULT '[]',
    videos_json TEXT NOT NULL DEFAULT '[]',
    features_json TEXT NOT NULL DEFAULT '[]',
    template_id TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS plans (
    id TEXT PRIMARY KEY,
    product_id TEXT,
    name TEXT NOT NULL,
    product_type TEXT NOT NULL,
    audience TEXT NOT NULL,
    tagline TEXT NOT NULL,
    first_year_price INTEGER NOT NULL,
    renewal_price INTEGER NOT NULL,
    storage_limit_mb INTEGER NOT NULL,
    traffic_limit_gb INTEGER NOT NULL,
    trial_days INTEGER NOT NULL DEFAULT 10,
    features_json TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS offers (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    discount_type TEXT NOT NULL,
    discount_value REAL NOT NULL,
    applicable_plan_id TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    valid_until TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS customer_users (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    business_name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    product_id TEXT,
    template_id TEXT,
    billing_status TEXT NOT NULL,
    trial_ends_at TEXT,
    plan_renews_at TEXT,
    created_at TEXT NOT NULL,
    subdomain TEXT NOT NULL UNIQUE,
    custom_domain TEXT,
    domain_status TEXT NOT NULL DEFAULT 'subdomain_active',
    dns_verify_token TEXT NOT NULL DEFAULT '',
    storage_used_mb REAL NOT NULL DEFAULT 0,
    storage_limit_mb INTEGER NOT NULL,
    traffic_used_gb REAL NOT NULL DEFAULT 0,
    traffic_limit_gb INTEGER NOT NULL,
    wallet_balance REAL NOT NULL DEFAULT 0,
    allow_shopcom_razorpay INTEGER NOT NULL DEFAULT 0,
    allow_shopcom_shiprocket INTEGER NOT NULL DEFAULT 0,
    allow_shopcom_whatsapp INTEGER NOT NULL DEFAULT 0,
    razorpay_mode TEXT NOT NULL DEFAULT 'disabled',
    shiprocket_mode TEXT NOT NULL DEFAULT 'disabled',
    whatsapp_mode TEXT NOT NULL DEFAULT 'disabled',
    store_tagline TEXT NOT NULL DEFAULT '',
    gstin TEXT NOT NULL DEFAULT '',
    business_address TEXT NOT NULL DEFAULT '',
    pickup_address TEXT NOT NULL DEFAULT '',
    support_email TEXT NOT NULL DEFAULT '',
    support_phone TEXT NOT NULL DEFAULT '',
    bank_account_name TEXT NOT NULL DEFAULT '',
    bank_account_number TEXT NOT NULL DEFAULT '',
    bank_ifsc TEXT NOT NULL DEFAULT '',
    upi_id TEXT NOT NULL DEFAULT '',
    logo_url TEXT NOT NULL DEFAULT '',
    frontend_theme TEXT NOT NULL DEFAULT 'dark',
    announcement_text TEXT NOT NULL DEFAULT '',
    about_us TEXT NOT NULL DEFAULT '',
    shipping_policy TEXT NOT NULL DEFAULT '',
    refund_policy TEXT NOT NULL DEFAULT '',
    privacy_policy TEXT NOT NULL DEFAULT '',
    terms_policy TEXT NOT NULL DEFAULT '',
    instagram_url TEXT NOT NULL DEFAULT '',
    youtube_url TEXT NOT NULL DEFAULT '',
    facebook_url TEXT NOT NULL DEFAULT '',
    cod_enabled INTEGER NOT NULL DEFAULT 1,
    advance_payment_enabled INTEGER NOT NULL DEFAULT 0,
    shipping_flat_fee REAL NOT NULL DEFAULT 0,
    free_shipping_above REAL NOT NULL DEFAULT 999
  )`,
  `CREATE TABLE IF NOT EXISTS client_secrets (
    client_id TEXT PRIMARY KEY,
    razorpay_key_id TEXT NOT NULL DEFAULT '',
    razorpay_key_secret TEXT NOT NULL DEFAULT '',
    shiprocket_email TEXT NOT NULL DEFAULT '',
    shiprocket_password TEXT NOT NULL DEFAULT '',
    whatsapp_phone_id TEXT NOT NULL DEFAULT '',
    whatsapp_access_token TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS client_categories (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    image_url TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS client_products (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    name TEXT NOT NULL,
    sku TEXT NOT NULL,
    category TEXT NOT NULL,
    price REAL NOT NULL,
    compare_at_price REAL NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    image_url TEXT NOT NULL DEFAULT '',
    is_published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS homepage_sections (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    section_type TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    cta_label TEXT NOT NULL,
    config_json TEXT NOT NULL DEFAULT '{}',
    is_visible INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS milestones (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    title TEXT NOT NULL,
    phase TEXT NOT NULL,
    status TEXT NOT NULL,
    due_date TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS accounting_entries (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    entry_type TEXT NOT NULL,
    party_name TEXT NOT NULL,
    party_phone TEXT NOT NULL DEFAULT '',
    reference_no TEXT NOT NULL,
    amount REAL NOT NULL,
    tax_amount REAL NOT NULL DEFAULT 0,
    due_date TEXT NOT NULL,
    status TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS wallet_transactions (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    tx_type TEXT NOT NULL,
    amount REAL NOT NULL,
    gross_amount REAL NOT NULL DEFAULT 0,
    fee_amount REAL NOT NULL DEFAULT 0,
    direction TEXT NOT NULL,
    status TEXT NOT NULL,
    description TEXT NOT NULL,
    reference_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS client_orders (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    order_number TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    items_summary TEXT NOT NULL,
    total_amount REAL NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    shipping_mode TEXT NOT NULL,
    shipping_status TEXT NOT NULL,
    awb_number TEXT NOT NULL DEFAULT '',
    shipping_fee_charged REAL NOT NULL DEFAULT 0,
    disbursement_status TEXT NOT NULL DEFAULT 'na',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS enquiries (
    id TEXT PRIMARY KEY,
    client_id TEXT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS otp_challenges (
    phone TEXT PRIMARY KEY,
    otp_code TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS client_coupons (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    code TEXT NOT NULL,
    title TEXT NOT NULL,
    discount_type TEXT NOT NULL DEFAULT 'percent',
    discount_value REAL NOT NULL,
    min_order_amount REAL NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS client_reviews (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    product_id TEXT,
    customer_name TEXT NOT NULL,
    rating INTEGER NOT NULL,
    comment TEXT NOT NULL,
    is_approved INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
];

const ALTER_STATEMENTS: string[] = [
  `ALTER TABLE plans ADD COLUMN product_id TEXT`,
  `ALTER TABLE clients ADD COLUMN user_id TEXT`,
  `ALTER TABLE clients ADD COLUMN product_id TEXT`,
  `ALTER TABLE clients ADD COLUMN template_id TEXT`,
  `ALTER TABLE clients ADD COLUMN dns_verify_token TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN logo_url TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN frontend_theme TEXT NOT NULL DEFAULT 'dark'`,
  `ALTER TABLE clients ADD COLUMN announcement_text TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN about_us TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN shipping_policy TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN refund_policy TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN privacy_policy TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN terms_policy TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN instagram_url TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN youtube_url TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN facebook_url TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE clients ADD COLUMN cod_enabled INTEGER NOT NULL DEFAULT 1`,
  `ALTER TABLE clients ADD COLUMN advance_payment_enabled INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE clients ADD COLUMN shipping_flat_fee REAL NOT NULL DEFAULT 0`,
  `ALTER TABLE clients ADD COLUMN free_shipping_above REAL NOT NULL DEFAULT 999`,
];

const INDEX_STATEMENTS: string[] = [
  `CREATE INDEX IF NOT EXISTS idx_customer_users_email ON customer_users(email)`,
  `CREATE INDEX IF NOT EXISTS idx_clients_user ON clients(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_clients_subdomain ON clients(subdomain)`,
  `CREATE INDEX IF NOT EXISTS idx_clients_custom_domain ON clients(custom_domain)`,
  `CREATE INDEX IF NOT EXISTS idx_products_client ON client_products(client_id)`,
  `CREATE INDEX IF NOT EXISTS idx_categories_client ON client_categories(client_id)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_client ON client_orders(client_id)`,
  `CREATE INDEX IF NOT EXISTS idx_wallet_tx_client ON wallet_transactions(client_id)`,
  `CREATE INDEX IF NOT EXISTS idx_accounting_client ON accounting_entries(client_id)`,
  `CREATE INDEX IF NOT EXISTS idx_coupons_client ON client_coupons(client_id)`,
  `CREATE INDEX IF NOT EXISTS idx_reviews_client ON client_reviews(client_id)`,
  `CREATE INDEX IF NOT EXISTS idx_plans_product ON plans(product_id)`,
];

const SEED_STATEMENTS: string[] = [
  `INSERT OR IGNORE INTO system_config (key, value) VALUES
    ('razorpay_platform_fee_percent', '2.5'),
    ('shiprocket_markup_percent', '5'),
    ('whatsapp_message_rate_inr', '0.85')`,
  `INSERT OR IGNORE INTO website_templates (
    id, slug, name, category, description, version, preview_image_url, engine, manifest_json, is_active, created_at, updated_at
  ) VALUES (
    'tpl_full_ecommerce',
    'luxury-ecommerce',
    'Full E-Commerce Luxury Storefront',
    'ecommerce',
    'Dual-theme (Dark Premium & Light Boutique Luxury) storefront faithful to the imaginarygifts/website layout with marquee announcement bar, centered logo topbar, full-screen search overlay, slide-out menu, banner slider, 4-up image carousel, gradient-header product carousel, 9:16 YouTube Shorts carousel, customer review cards with linked products, cart drawer, checkout, coupons, and policy pages.',
    '1.1.0',
    '/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg',
    'builtin_ecommerce',
    '{"themes":["dark","light"],"sections":["heading","banner","productCarousel","imageCarousel","youtubeCarousel","reviewCarousel","spacer"],"features":["Running Marquee Bar","Search Overlay","Cart Sidebar","Wishlist","Coupons","Customer Reviews","9:16 Video Carousel","Policy Pages","WhatsApp Enquiry","Custom Domain DNS"]}',
    1,
    '2026-12-21T00:00:00.000Z',
    '2026-12-21T00:00:00.000Z'
  )`,
  `INSERT OR IGNORE INTO products (
    id, slug, name, category, tagline, description, images_json, videos_json, features_json, template_id, is_active, sort_order, created_at, updated_at
  ) VALUES
    (
      'simple_catalogue',
      'simple-catalogue',
      'Simple Catalogue Website',
      'catalogue',
      'Showcase products cleanly with WhatsApp enquiries and GST billing.',
      'Built for wholesalers, showrooms, and local stores who want a fast product catalogue website on a shopcom.in subdomain with custom domain support and direct WhatsApp ordering.',
      '["/src/assets/images/showcase_accounting_workspace_1797465201767.jpg"]',
      '[]',
      '["Instant launch on yourname.shopcom.in","Connect your own custom domain via DNS anytime","Unlimited categories and product photo gallery","Direct WhatsApp enquiry button on every product","Homepage builder & SEO meta tags","Built-in GST debtor & creditor ledger"]',
      NULL,
      1,
      1,
      '2026-12-21T00:00:00.000Z',
      '2026-12-21T00:00:00.000Z'
    ),
    (
      'full_ecommerce',
      'full-ecommerce',
      'Full E-Commerce Website',
      'ecommerce',
      'Complete online store with cart, checkout, coupons, reviews & shipping.',
      'Full-stack dual-theme e-commerce storefront with shopping cart, online & COD checkout, coupon codes, customer reviews, homepage builder, Razorpay payments, Shiprocket AWB shipping, and custom domain DNS.',
      '["/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg","/src/assets/images/hero_shopcom_studio_1797465201171.jpg"]',
      '[]',
      '["Dual Dark Premium & Light Luxury storefront themes","7-section drag/order Homepage Builder","Shopping cart, wishlist, coupons & verified reviews","Razorpay, COD & Advance payment checkout","Shiprocket shipping & WhatsApp order alerts","Full Store Admin panel & custom domain DNS"]',
      'tpl_full_ecommerce',
      1,
      2,
      '2026-12-21T00:00:00.000Z',
      '2026-12-21T00:00:00.000Z'
    )`,
  `INSERT OR IGNORE INTO plans (id, product_id, name, product_type, audience, tagline, first_year_price, renewal_price, storage_limit_mb, traffic_limit_gb, trial_days, features_json, is_active, sort_order) VALUES
    ('plan_cat_basic', 'simple_catalogue', 'Catalogue Starter', 'simple_catalogue', 'For local shops & wholesalers', 'Ready on *.shopcom.in with product grid and WhatsApp enquiry.', 5000, 500, 1024, 25, 10, '["Free yourname.shopcom.in subdomain","1 GB SSD storage · 25 GB annual traffic","Product catalogue & homepage builder","Direct WhatsApp order enquiries","Link your own custom domain via DNS"]', 1, 1),
    ('plan_cat_growth', 'simple_catalogue', 'Catalogue Growth', 'simple_catalogue', 'For expanding multi-category catalogues', 'More storage, higher traffic limits & GST debtor/creditor billing ledger.', 7000, 2000, 5120, 100, 10, '["Free yourname.shopcom.in subdomain","5 GB SSD storage · 100 GB annual traffic","Custom domain DNS & SEO meta tags","Debtors & creditors billing ledger","Priority support & milestone tracker"]', 1, 2),
    ('plan_ecom_launch', 'full_ecommerce', 'E-Commerce Launch', 'full_ecommerce', 'For D2C brands & retail stores', 'Complete shopping cart, checkout, Razorpay, Shiprocket & order management.', 15000, 3000, 15360, 300, 10, '["Shopping cart, checkout & order queue","15 GB SSD storage · 300 GB annual traffic","Razorpay & Shiprocket (ShopCom or own API)","Coupons, reviews & WhatsApp order alerts","Full GST billing, debtors & creditors ledger"]', 1, 3),
    ('plan_ecom_scale', 'full_ecommerce', 'E-Commerce Scale', 'full_ecommerce', 'For high-volume online stores', 'High traffic capacity, fast wallet disbursements & multi-pickup shipping.', 24000, 5000, 51200, 1000, 10, '["Everything in E-Commerce Launch","50 GB SSD storage · 1 TB annual traffic","Multi-warehouse Shiprocket pickups","Priority Razorpay wallet payouts","Dedicated account manager & milestones"]', 1, 4)`,
  `INSERT OR IGNORE INTO offers (id, code, title, discount_type, discount_value, applicable_plan_id, is_active, valid_until) VALUES
    ('offer_launch', 'SHOPCOM10', '10% Launch Offer', 'percent', 10, NULL, 1, '2027-03-31')`,
  `UPDATE plans SET product_id = product_type WHERE product_id IS NULL AND product_type IN ('simple_catalogue', 'full_ecommerce')`,
  `UPDATE clients SET template_id = 'tpl_full_ecommerce' WHERE template_id IS NULL AND (product_id = 'full_ecommerce' OR plan_id LIKE 'plan_ecom%')`,
];

let d1SchemaReady: Promise<void> | null = null;

/**
 * Idempotently ensures all live-phase tables, columns, indexes, and default seeds
 * exist on Cloudflare D1 so older deployments automatically upgrade without losing data.
 */
export function ensureD1Schema(db: SqlDb): Promise<void> {
  if (!d1SchemaReady) {
    d1SchemaReady = (async () => {
      for (const stmt of SCHEMA_STATEMENTS) {
        await db.run(stmt);
      }
      for (const stmt of ALTER_STATEMENTS) {
        try {
          await db.run(stmt);
        } catch {
          // Column already exists
        }
      }
      for (const stmt of INDEX_STATEMENTS) {
        try {
          await db.run(stmt);
        } catch {
          // Index already exists
        }
      }
      for (const stmt of SEED_STATEMENTS) {
        try {
          await db.run(stmt);
        } catch {
          // Seed already present
        }
      }
    })().catch((err) => {
      // Allow retry on next request if a transient D1 error occurred
      d1SchemaReady = null;
      throw err;
    });
  }
  return d1SchemaReady;
}
