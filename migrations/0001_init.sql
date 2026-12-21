-- ShopCom (shopcom.in) Cloudflare D1 Schema & Seed (2 Products: Simple Catalogue & Full E-Commerce)
-- Paste into Cloudflare Dashboard -> D1 -> shopcom-db -> Console -> Execute

CREATE TABLE IF NOT EXISTS system_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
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
);

CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  discount_type TEXT NOT NULL,
  discount_value REAL NOT NULL,
  applicable_plan_id TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  valid_until TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  business_name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  plan_id TEXT NOT NULL,
  billing_status TEXT NOT NULL,
  trial_ends_at TEXT,
  plan_renews_at TEXT,
  created_at TEXT NOT NULL,
  subdomain TEXT NOT NULL UNIQUE,
  custom_domain TEXT,
  domain_status TEXT NOT NULL DEFAULT 'subdomain_active',
  storage_used_mb REAL NOT NULL DEFAULT 12,
  storage_limit_mb INTEGER NOT NULL,
  traffic_used_gb REAL NOT NULL DEFAULT 0.2,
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
  frontend_theme TEXT NOT NULL DEFAULT 'light',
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
);

CREATE TABLE IF NOT EXISTS client_secrets (
  client_id TEXT PRIMARY KEY,
  razorpay_key_id TEXT NOT NULL DEFAULT '',
  razorpay_key_secret TEXT NOT NULL DEFAULT '',
  shiprocket_email TEXT NOT NULL DEFAULT '',
  shiprocket_password TEXT NOT NULL DEFAULT '',
  whatsapp_phone_id TEXT NOT NULL DEFAULT '',
  whatsapp_access_token TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS client_products (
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
  created_at TEXT NOT NULL,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS homepage_sections (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  section_type TEXT NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  cta_label TEXT NOT NULL,
  config_json TEXT NOT NULL DEFAULT '{}',
  is_visible INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS milestones (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  title TEXT NOT NULL,
  phase TEXT NOT NULL,
  status TEXT NOT NULL,
  due_date TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS accounting_entries (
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
  created_at TEXT NOT NULL,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS wallet_transactions (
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
  created_at TEXT NOT NULL,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS client_orders (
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
  created_at TEXT NOT NULL,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY,
  client_id TEXT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_challenges (
  phone TEXT PRIMARY KEY,
  otp_code TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS client_coupons (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  discount_type TEXT NOT NULL DEFAULT 'percent',
  discount_value REAL NOT NULL,
  min_order_amount REAL NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS client_reviews (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  product_id TEXT,
  customer_name TEXT NOT NULL,
  rating INTEGER NOT NULL,
  comment TEXT NOT NULL,
  is_approved INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_clients_subdomain ON clients(subdomain);
CREATE INDEX IF NOT EXISTS idx_clients_custom_domain ON clients(custom_domain);
CREATE INDEX IF NOT EXISTS idx_products_client ON client_products(client_id);
CREATE INDEX IF NOT EXISTS idx_orders_client ON client_orders(client_id);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_client ON wallet_transactions(client_id);
CREATE INDEX IF NOT EXISTS idx_accounting_client ON accounting_entries(client_id);
CREATE INDEX IF NOT EXISTS idx_coupons_client ON client_coupons(client_id);
CREATE INDEX IF NOT EXISTS idx_reviews_client ON client_reviews(client_id);

-- Platform fee defaults
INSERT OR IGNORE INTO system_config (key, value) VALUES
  ('razorpay_platform_fee_percent', '2.5'),
  ('shiprocket_markup_percent', '5'),
  ('whatsapp_message_rate_inr', '0.85');

-- ONLY 2 PRODUCTS: Simple Catalogue Website & Full E-Commerce Website
INSERT OR IGNORE INTO plans (id, name, product_type, audience, tagline, first_year_price, renewal_price, storage_limit_mb, traffic_limit_gb, trial_days, features_json, is_active, sort_order) VALUES
  ('plan_cat_basic', 'Catalogue Starter', 'simple_catalogue', 'For local shops & wholesalers', 'Ready in 2 minutes with product grid, WhatsApp enquiry & free shopcom.in subdomain.', 5000, 500, 1024, 25, 10, '["Launch live in 2 minutes on *.shopcom.in","1 GB SSD storage · 25 GB annual traffic","Product catalogue & homepage builder","Direct WhatsApp order enquiries","Link your own custom domain anytime"]', 1, 1),
  ('plan_cat_growth', 'Catalogue Growth', 'simple_catalogue', 'For expanding multi-category catalogues', 'More storage, higher traffic limits & GST debtor/creditor billing ledger.', 7000, 2000, 5120, 100, 10, '["Launch live in 2 minutes on *.shopcom.in","5 GB SSD storage · 100 GB annual traffic","Custom domain SSL & SEO meta tags","Debtors & creditors billing ledger","Priority support & milestone tracker"]', 1, 2),
  ('plan_ecom_launch', 'Full E-Commerce Launch', 'full_ecommerce', 'For D2C brands & retail stores', 'Complete shopping cart, online checkout, Razorpay, Shiprocket & order management.', 15000, 3000, 15360, 300, 10, '["Shopping cart, checkout & order queue","15 GB SSD storage · 300 GB annual traffic","Razorpay & Shiprocket (ShopCom or own API)","WhatsApp order updates & OTP login","Full GST billing, debtors & creditors ledger"]', 1, 3),
  ('plan_ecom_scale', 'Full E-Commerce Scale', 'full_ecommerce', 'For high-volume online stores', 'High traffic capacity, fast wallet disbursements & multi-pickup shipping.', 24000, 5000, 51200, 1000, 10, '["Everything in Full E-Commerce Launch","50 GB SSD storage · 1 TB annual traffic","Multi-warehouse Shiprocket pickups","Priority Razorpay wallet payouts","Dedicated account manager & milestones"]', 1, 4);

INSERT OR IGNORE INTO offers (id, code, title, discount_type, discount_value, applicable_plan_id, is_active, valid_until) VALUES
  ('offer_launch', 'SHOPCOM10', '10% Launch Offer', 'percent', 10, NULL, 1, '2027-03-31'),
  ('offer_ecom', 'ECOM1500', 'Flat Rs 1,500 Off Full E-Commerce', 'flat', 1500, 'plan_ecom_launch', 1, '2027-03-31');

-- Demo Customer Accounts (Password: ShopComDemo@2026 · WhatsApp Test OTP: 123456)
INSERT OR IGNORE INTO clients (
  id, business_name, owner_name, username, email, phone, password_hash,
  plan_id, billing_status, trial_ends_at, plan_renews_at, created_at,
  subdomain, custom_domain, domain_status, storage_used_mb, storage_limit_mb,
  traffic_used_gb, traffic_limit_gb, wallet_balance,
  allow_shopcom_razorpay, allow_shopcom_shiprocket, allow_shopcom_whatsapp,
  razorpay_mode, shiprocket_mode, whatsapp_mode,
  store_tagline, gstin, business_address, pickup_address, support_email, support_phone,
  bank_account_name, bank_account_number, bank_ifsc, upi_id
) VALUES
  (
    'cli_aroma', 'Aroma Craft Roasters', 'Rohan Kulkarni', 'aromacraft', 'rohan@aromacraft.in', '9876543210',
    'pbkdf2$4e89976b7d2244ea9a38df69583110f1$33e8f05c9d85dd995becef9c75c4a2186de55d880718f7f332694c633e021cec',
    'plan_ecom_launch', 'active', NULL, '2027-12-20T00:00:00.000Z', '2026-12-20T00:00:00.000Z',
    'aromacraft', 'aromacraft.in', 'verified', 2480, 15360,
    48.6, 300, 18450,
    1, 1, 1,
    'shopcom', 'shopcom', 'shopcom',
    'Single-origin estate coffees roasted fresh in Chikmagalur.', '29ABCDE1234F1Z5',
    '14 MG Road, Indiranagar, Bengaluru 560038', 'Plot 9, Peenya Phase 2, Bengaluru 560058',
    'orders@aromacraft.in', '9876543210',
    'Aroma Craft Roasters Pvt Ltd', '401928374651', 'HDFC0001245', 'aromacraft@hdfcbank'
  ),
  (
    'cli_kaveri', 'Kaveri Handloom Studio', 'Meera Iyer', 'kaveristudio', 'meera@kaverihandloom.in', '9811122233',
    'pbkdf2$4e89976b7d2244ea9a38df69583110f1$33e8f05c9d85dd995becef9c75c4a2186de55d880718f7f332694c633e021cec',
    'plan_cat_growth', 'trial', '2026-12-30T00:00:00.000Z', NULL, '2026-12-20T00:00:00.000Z',
    'kaveri', NULL, 'subdomain_active', 128, 5120,
    2.4, 100, 0,
    0, 0, 0,
    'disabled', 'disabled', 'disabled',
    'Curated Kanchipuram weaves & bridal silks.', '',
    '22 Luz Church Road, Mylapore, Chennai 600004', '22 Luz Church Road, Mylapore, Chennai 600004',
    'hello@kaverihandloom.in', '9811122233',
    '', '', '', ''
  );

INSERT OR IGNORE INTO client_secrets (client_id) VALUES ('cli_aroma'), ('cli_kaveri');

INSERT OR IGNORE INTO client_products (id, client_id, name, sku, category, price, compare_at_price, stock, description, is_published, created_at) VALUES
  ('prd_1', 'cli_aroma', 'Ratnagiri Estate Light Roast 250g', 'AR-RAT-250', 'Whole Bean', 540, 620, 64, 'Floral jasmine notes with crisp citrus acidity.', 1, '2026-12-20T00:00:00.000Z'),
  ('prd_2', 'cli_aroma', 'Monsoon Malabar Bold Pour Over', 'AR-MON-500', 'Ground', 780, 890, 42, 'Earthy spiced finish crafted for French press & moka pot.', 1, '2026-12-20T00:00:00.000Z'),
  ('prd_3', 'cli_kaveri', 'Pure Mulberry Silk Zari Saree', 'KH-ZARI-09', 'Bridal Silk', 18500, 21000, 7, 'Handwoven 6.2m saree with pure silver-dipped zari border.', 1, '2026-12-20T00:00:00.000Z');

INSERT OR IGNORE INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, is_visible, sort_order) VALUES
  ('sec_1', 'cli_aroma', 'hero', 'Roasted in Chikmagalur, Brewed Fresh Daily', 'Direct estate harvests shipped across India within 48 hours.', 'Shop Roasts', 1, 1),
  ('sec_2', 'cli_kaveri', 'hero', 'Heirloom Looms from Mylapore', 'Authentic handloom weaves directly from master weavers.', 'Explore Catalogue', 1, 1);

INSERT OR IGNORE INTO milestones (id, client_id, title, phase, status, due_date, notes) VALUES
  ('ms_1', 'cli_aroma', 'Subdomain & Custom Domain SSL Active', 'Setup', 'completed', '2026-12-01', 'aromacraft.shopcom.in and aromacraft.in verified.'),
  ('ms_2', 'cli_aroma', 'Managed Razorpay & Shiprocket Enabled', 'Integrations', 'completed', '2026-12-10', '2.5% gateway fee & wallet auto-deduction live.'),
  ('ms_3', 'cli_kaveri', '10-Day Trial Workspace Ready', 'Onboarding', 'completed', '2026-12-20', 'Catalogue builder ready; upgrade to activate live orders.');

INSERT OR IGNORE INTO accounting_entries (id, client_id, entry_type, party_name, party_phone, reference_no, amount, tax_amount, due_date, status, notes, created_at) VALUES
  ('acc_1', 'cli_aroma', 'invoice_debtor', 'Bluebell Cafe Indiranagar', '9845011223', 'INV-104', 24500, 1225, '2026-12-28', 'unpaid', 'Wholesale 30kg espresso supply', '2026-12-20T00:00:00.000Z'),
  ('acc_2', 'cli_aroma', 'bill_creditor', 'Balmaadi Estate Growers', '9448099881', 'BILL-8841', 38000, 0, '2026-12-30', 'unpaid', 'Green bean harvest batch #19', '2026-12-20T00:00:00.000Z');

INSERT OR IGNORE INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at) VALUES
  ('tx_1', 'cli_aroma', 'wallet_recharge', 5000, 5000, 0, 'credit', 'completed', 'Initial shipping & WhatsApp wallet recharge', 'RZP_TOPUP_101', '2026-12-20T00:00:00.000Z'),
  ('tx_2', 'cli_aroma', 'razorpay_collection', 14625, 15000, 375, 'credit', 'completed', 'Order #ORD-4401 via ShopCom Razorpay (2.5% fee Rs 375)', 'ORD-4401', '2026-12-20T00:00:00.000Z'),
  ('tx_3', 'cli_aroma', 'shiprocket_charge', 142, 142, 0, 'debit', 'completed', 'Shiprocket AWB SR99182041 (Bengaluru -> Mumbai)', 'ORD-4401', '2026-12-20T00:00:00.000Z'),
  ('tx_4', 'cli_aroma', 'withdrawal_request', 1000, 1000, 0, 'debit', 'pending', 'Bank payout request to HDFC ****4651', 'WD-901', '2026-12-20T00:00:00.000Z');

INSERT OR IGNORE INTO client_orders (id, client_id, order_number, customer_name, customer_phone, items_summary, total_amount, payment_method, payment_status, shipping_mode, shipping_status, awb_number, shipping_fee_charged, disbursement_status, created_at) VALUES
  ('ord_1', 'cli_aroma', 'ORD-4401', 'Ananya Deshmukh', '9820112244', '2x Ratnagiri 250g, 1x Malabar 500g', 15000, 'shopcom_razorpay', 'paid', 'shopcom_shiprocket', 'dispatched', 'SR99182041', 142, 'credited_to_wallet', '2026-12-20T00:00:00.000Z'),
  ('ord_2', 'cli_aroma', 'ORD-4402', 'Vikram Sethi', '9810998877', '3x Ratnagiri Estate Light Roast 250g', 1620, 'shopcom_razorpay', 'paid', 'shopcom_shiprocket', 'new', '', 0, 'pending_settlement', '2026-12-20T00:00:00.000Z');

INSERT OR IGNORE INTO enquiries (id, client_id, name, phone, email, subject, message, status, created_at) VALUES
  ('enq_1', NULL, 'Siddharth Verma', '9833001122', 'siddharth@vermaexports.in', 'Full E-Commerce Inquiry', 'Need a 2-minute launch for our spice store with Shiprocket.', 'new', '2026-12-20T00:00:00.000Z');

INSERT OR IGNORE INTO client_coupons (id, client_id, code, title, discount_type, discount_value, min_order_amount, is_active, created_at) VALUES
  ('cpn_aroma_1', 'cli_aroma', 'WELCOME10', '10% off your first order', 'percent', 10, 499, 1, '2026-12-20T00:00:00.000Z'),
  ('cpn_aroma_2', 'cli_aroma', 'FLAT150', 'Flat ₹150 off above ₹1,200', 'flat', 150, 1200, 1, '2026-12-20T00:00:00.000Z');

INSERT OR IGNORE INTO client_reviews (id, client_id, product_id, customer_name, rating, comment, is_approved, created_at) VALUES
  ('rev_aroma_1', 'cli_aroma', 'prd_1', 'Ananya D.', 5, 'Incredible aroma right out of the bag. Delivered in 2 days to Mumbai!', 1, '2026-12-20T00:00:00.000Z'),
  ('rev_aroma_2', 'cli_aroma', 'prd_2', 'Vikram S.', 5, 'Smooth bold pour over with zero bitterness. Ordering again for sure.', 1, '2026-12-20T00:00:00.000Z'),
  ('rev_aroma_3', 'cli_aroma', NULL, 'Priya N.', 4, 'Love the warm packaging and fast WhatsApp order tracking.', 1, '2026-12-20T00:00:00.000Z');
