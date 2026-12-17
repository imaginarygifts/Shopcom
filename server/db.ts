import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

const DATA_DIR = path.resolve(process.cwd(), '.data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'shopcom.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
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

    CREATE TABLE IF NOT EXISTS template_slots (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      version TEXT NOT NULL,
      route_prefix TEXT NOT NULL,
      status TEXT NOT NULL,
      description TEXT NOT NULL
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
      traffic_used_gb REAL NOT NULL DEFAULT 0.4,
      traffic_limit_gb INTEGER NOT NULL,
      template_slot_id TEXT NOT NULL DEFAULT 'slot_unassigned',
      wallet_balance REAL NOT NULL DEFAULT 0,
      allow_shopcom_razorpay INTEGER NOT NULL DEFAULT 0,
      allow_shopcom_shiprocket INTEGER NOT NULL DEFAULT 0,
      allow_shopcom_whatsapp INTEGER NOT NULL DEFAULT 0,
      allow_shopcom_gemini INTEGER NOT NULL DEFAULT 1,
      razorpay_mode TEXT NOT NULL DEFAULT 'disabled',
      shiprocket_mode TEXT NOT NULL DEFAULT 'disabled',
      whatsapp_mode TEXT NOT NULL DEFAULT 'disabled',
      gemini_mode TEXT NOT NULL DEFAULT 'disabled',
      store_tagline TEXT NOT NULL DEFAULT '',
      gstin TEXT NOT NULL DEFAULT '',
      business_address TEXT NOT NULL DEFAULT '',
      pickup_address TEXT NOT NULL DEFAULT '',
      support_email TEXT NOT NULL DEFAULT '',
      support_phone TEXT NOT NULL DEFAULT '',
      bank_account_name TEXT NOT NULL DEFAULT '',
      bank_account_number TEXT NOT NULL DEFAULT '',
      bank_ifsc TEXT NOT NULL DEFAULT '',
      upi_id TEXT NOT NULL DEFAULT ''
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
      seo_title TEXT NOT NULL DEFAULT '',
      seo_description TEXT NOT NULL DEFAULT '',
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
  `);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (expected.length !== derived.length) return false;
  return crypto.timingSafeEqual(expected, derived);
}

export function seedInitialData(): void {
  const configCount = (db.prepare('SELECT COUNT(*) as c FROM system_config').get() as { c: number }).c;
  if (configCount === 0) {
    const insertCfg = db.prepare('INSERT INTO system_config (key, value) VALUES (?, ?)');
    insertCfg.run('razorpay_platform_fee_percent', '2.5');
    insertCfg.run('shiprocket_markup_percent', '5');
    insertCfg.run('whatsapp_message_rate_inr', '0.85');
  }

  const planCount = (db.prepare('SELECT COUNT(*) as c FROM plans').get() as { c: number }).c;
  if (planCount === 0) {
    const insertPlan = db.prepare(`
      INSERT INTO plans (id, name, category, audience, tagline, first_year_price, renewal_price, storage_limit_mb, traffic_limit_gb, trial_days, features_json, is_active, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    insertPlan.run(
      'plan_cat_basic',
      'Simple Catalogue Starter',
      'ecommerce_catalogue',
      'For local shops & wholesalers',
      'Product showcase with WhatsApp enquiry cart & subdomain hosting.',
      5000,
      500,
      1024,
      25,
      10,
      JSON.stringify([
        'Single-server hosted catalogue website',
        '1 GB SSD storage · 25 GB annual traffic',
        'Subdomain (*.shopcom.in) or custom domain',
        'Product & Homepage section builder',
        'WhatsApp direct order enquiry'
      ]),
      1
    );

    insertPlan.run(
      'plan_cat_plus',
      'Growth Catalogue Pro',
      'ecommerce_catalogue',
      'For expanding multi-category brands',
      'Higher media storage and bandwidth for high-volume catalogues.',
      7000,
      2000,
      5120,
      100,
      10,
      JSON.stringify([
        '5 GB SSD storage · 100 GB annual traffic',
        'Custom domain SSL & SEO meta manager',
        'Client billing & debtor/creditor ledger',
        'Gemini AI product copywriter access',
        'Priority ShopCom milestone support'
      ]),
      2
    );

    insertPlan.run(
      'plan_ecom_full',
      'Full-Featured E-Commerce',
      'ecommerce_full',
      'For D2C & scaling retail stores',
      'Complete shopping cart, Razorpay checkout, Shiprocket shipping & SEO suite.',
      15000,
      3000,
      15360,
      300,
      10,
      JSON.stringify([
        'Full cart, checkout & order management',
        '15 GB SSD storage · 300 GB annual traffic',
        'Razorpay & Shiprocket (Own or ShopCom API)',
        'WhatsApp order alerts & OTP customer login',
        'Full GST billing, debtors & creditors accounting'
      ]),
      3
    );

    insertPlan.run(
      'plan_ecom_scale',
      'High-Traffic Commerce Scale',
      'ecommerce_full',
      'For high-volume D2C brands',
      'Expanded single-server bandwidth, automated logistics & priority settlements.',
      24000,
      5000,
      51200,
      1000,
      10,
      JSON.stringify([
        '50 GB SSD storage · 1 TB annual traffic',
        'Multi-warehouse Shiprocket pickup support',
        'Same-day Razorpay wallet disbursement',
        'Dedicated Gemini AI SEO & catalog optimizer',
        'Full accounting suite + milestone tracking'
      ]),
      4
    );

    insertPlan.run(
      'plan_booking',
      'Appointment Booking Suite',
      'booking',
      'For clinics, salons & consultants',
      'Calendar slot booking, advance Razorpay collection & WhatsApp reminders.',
      9000,
      2000,
      4096,
      80,
      10,
      JSON.stringify([
        '4 GB storage · 80 GB traffic',
        'Slot booking & automated WhatsApp reminders',
        'Advance fee collection via Razorpay',
        'Client billing & receivables ledger'
      ]),
      5
    );

    insertPlan.run(
      'plan_portfolio',
      'Portfolio & Studio Showcase',
      'portfolio',
      'For creators, architects & studios',
      'Clean editorial portfolio with project galleries, enquiry routing & custom domain.',
      5000,
      500,
      2048,
      40,
      10,
      JSON.stringify([
        '2 GB storage · 40 GB traffic',
        'Project gallery & case-study sections',
        'Direct client enquiry notifications',
        'Custom domain ready'
      ]),
      6
    );

    insertPlan.run(
      'plan_restaurant',
      'Restaurant Order Management',
      'restaurant',
      'For restaurants, cafes & cloud kitchens',
      'Digital menu, QR dine-in & takeaway ordering, Razorpay UPI checkout & WhatsApp kitchen alerts.',
      12000,
      2500,
      8192,
      200,
      10,
      JSON.stringify([
        '8 GB SSD storage · 200 GB annual traffic',
        'Live menu builder, table QR & delivery order queue',
        'Razorpay checkout & WhatsApp order status updates',
        'Full billing, supplier creditors & GST ledger'
      ]),
      7
    );
  }

  // Ensure existing databases stay synced to the 5 official website types
  db.prepare("DELETE FROM plans WHERE id = 'plan_landing' AND id NOT IN (SELECT DISTINCT plan_id FROM clients)").run();
  db.prepare("UPDATE plans SET is_active = 0 WHERE id = 'plan_landing'").run();
  db.prepare(`
    INSERT OR IGNORE INTO plans (id, name, category, audience, tagline, first_year_price, renewal_price, storage_limit_mb, traffic_limit_gb, trial_days, features_json, is_active, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 10, ?, 1, 7)
  `).run(
    'plan_restaurant',
    'Restaurant Order Management',
    'restaurant',
    'For restaurants, cafes & cloud kitchens',
    'Digital menu, QR dine-in & takeaway ordering, Razorpay UPI checkout & WhatsApp kitchen alerts.',
    12000,
    2500,
    8192,
    200,
    JSON.stringify([
      '8 GB SSD storage · 200 GB annual traffic',
      'Live menu builder, table QR & delivery order queue',
      'Razorpay checkout & WhatsApp order status updates',
      'Full billing, supplier creditors & GST ledger'
    ])
  );

  const offerCount = (db.prepare('SELECT COUNT(*) as c FROM offers').get() as { c: number }).c;
  if (offerCount === 0) {
    const insertOffer = db.prepare(`
      INSERT INTO offers (id, code, title, discount_type, discount_value, applicable_plan_id, is_active, valid_until)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertOffer.run('offer_launch', 'SHOPCOM10', '10% Launch Offer on All Plans', 'percent', 10, null, '2027-03-31');
    insertOffer.run('offer_ecom', 'ECOM1500', 'Flat Rs 1,500 Off Full E-Commerce', 'flat', 1500, 'plan_ecom_full', '2027-03-31');
  }

  const slotCount = (db.prepare('SELECT COUNT(*) as c FROM template_slots').get() as { c: number }).c;
  if (slotCount === 0) {
    const insertSlot = db.prepare(`
      INSERT INTO template_slots (id, name, category, version, route_prefix, status, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertSlot.run('slot_unassigned', 'Unassigned / Awaiting Template Code', 'ecommerce_full', 'v0', '/site/', 'awaiting_code', 'Default single-server tenant container ready for linking your website code.');
    insertSlot.run('slot_ecom_01', 'E-Commerce Template Slot 01', 'ecommerce_full', 'pending', '/site/t-ecom-01', 'awaiting_code', 'Reserved slot for your full-featured shopping cart template.');
    insertSlot.run('slot_cat_01', 'Catalogue Template Slot 01', 'ecommerce_catalogue', 'pending', '/site/t-cat-01', 'awaiting_code', 'Reserved slot for your simple catalogue website template.');
    insertSlot.run('slot_book_01', 'Booking Template Slot 01', 'booking', 'pending', '/site/t-book-01', 'awaiting_code', 'Reserved slot for your appointment booking template.');
    insertSlot.run('slot_port_01', 'Portfolio Template Slot 01', 'portfolio', 'pending', '/site/t-port-01', 'awaiting_code', 'Reserved slot for your portfolio showcase template.');
    insertSlot.run('slot_rest_01', 'Restaurant Order Template Slot 01', 'restaurant', 'pending', '/site/t-rest-01', 'awaiting_code', 'Reserved slot for your restaurant order management template.');
  }

  db.prepare("DELETE FROM template_slots WHERE id = 'slot_land_01'").run();
  db.prepare(
    'INSERT OR IGNORE INTO template_slots (id, name, category, version, route_prefix, status, description) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('slot_port_01', 'Portfolio Template Slot 01', 'portfolio', 'pending', '/site/t-port-01', 'awaiting_code', 'Reserved slot for your portfolio showcase template.');
  db.prepare(
    'INSERT OR IGNORE INTO template_slots (id, name, category, version, route_prefix, status, description) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run('slot_rest_01', 'Restaurant Order Template Slot 01', 'restaurant', 'pending', '/site/t-rest-01', 'awaiting_code', 'Reserved slot for your restaurant order management template.');

  const clientCount = (db.prepare('SELECT COUNT(*) as c FROM clients').get() as { c: number }).c;
  if (clientCount === 0) {
    const now = new Date().toISOString();
    const nextYear = new Date(Date.now() + 365 * 86400000).toISOString();
    const trialEnd = new Date(Date.now() + 8 * 86400000).toISOString();

    const insertClient = db.prepare(`
      INSERT INTO clients (
        id, business_name, owner_name, username, email, phone, password_hash,
        plan_id, billing_status, trial_ends_at, plan_renews_at, created_at,
        subdomain, custom_domain, domain_status, storage_used_mb, storage_limit_mb,
        traffic_used_gb, traffic_limit_gb, template_slot_id, wallet_balance,
        allow_shopcom_razorpay, allow_shopcom_shiprocket, allow_shopcom_whatsapp, allow_shopcom_gemini,
        razorpay_mode, shiprocket_mode, whatsapp_mode, gemini_mode,
        store_tagline, gstin, business_address, pickup_address, support_email, support_phone,
        bank_account_name, bank_account_number, bank_ifsc, upi_id
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?
      )
    `);

    const demoPass = hashPassword('ShopComDemo@2026');

    insertClient.run(
      'cli_aroma',
      'Aroma Craft Roasters',
      'Rohan Kulkarni',
      'aromacraft',
      'rohan@aromacraft.in',
      '9876543210',
      demoPass,
      'plan_ecom_full',
      'active',
      null,
      nextYear,
      now,
      'aromacraft',
      'aromacraft.in',
      'verified',
      2480,
      15360,
      48.6,
      300,
      'slot_ecom_01',
      18450,
      1, 1, 1, 1,
      'shopcom', 'shopcom', 'shopcom', 'shopcom',
      'Single-origin estate coffees roasted fresh in Chikmagalur.',
      '29ABCDE1234F1Z5',
      '14 MG Road, Indiranagar, Bengaluru 560038',
      'Aroma Roastery Hub, Plot 9, Peenya Phase 2, Bengaluru 560058',
      'orders@aromacraft.in',
      '9876543210',
      'Aroma Craft Roasters Pvt Ltd',
      '401928374651',
      'HDFC0001245',
      'aromacraft@hdfcbank'
    );

    insertClient.run(
      'cli_kaveri',
      'Kaveri Handloom Studio',
      'Meera Iyer',
      'kaveristudio',
      'meera@kaverihandloom.in',
      '9811122233',
      demoPass,
      'plan_cat_plus',
      'trial',
      trialEnd,
      null,
      now,
      'kaveri',
      null,
      'subdomain_active',
      128,
      5120,
      2.4,
      100,
      'slot_cat_01',
      0,
      0, 0, 0, 1,
      'disabled', 'disabled', 'disabled', 'disabled',
      'Curated Kanchipuram weaves & bridal silks.',
      '',
      '22 Luz Church Road, Mylapore, Chennai 600004',
      '22 Luz Church Road, Mylapore, Chennai 600004',
      'hello@kaverihandloom.in',
      '9811122233',
      '', '', '', ''
    );

    db.prepare('INSERT INTO client_secrets (client_id) VALUES (?)').run('cli_aroma');
    db.prepare('INSERT INTO client_secrets (client_id) VALUES (?)').run('cli_kaveri');

    const insertProd = db.prepare(`
      INSERT INTO client_products (id, client_id, name, sku, category, price, compare_at_price, stock, description, seo_title, seo_description, is_published, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertProd.run('prd_1', 'cli_aroma', 'Ratnagiri Estate Light Roast 250g', 'AR-RAT-250', 'Whole Bean', 540, 620, 64, 'Floral jasmine notes with crisp citrus acidity.', 'Ratnagiri Estate Light Roast Coffee', 'Freshly roasted single estate Arabica coffee beans.', now);
    insertProd.run('prd_2', 'cli_aroma', 'Monsoon Malabar Bold Pour Over', 'AR-MON-500', 'Ground', 780, 890, 42, 'Earthy spiced finish crafted for French press & moka pot.', 'Monsoon Malabar Coffee 500g', 'Authentic Indian Monsoon Malabar dark roast.', now);
    insertProd.run('prd_3', 'cli_kaveri', 'Pure Mulberry Silk Zari Saree', 'KH-ZARI-09', 'Bridal Silk', 18500, 21000, 7, 'Handwoven 6.2m saree with pure silver-dipped zari border.', 'Pure Mulberry Silk Saree', 'Artisan Kanchipuram silk saree.', now);

    const insertSection = db.prepare(`
      INSERT INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, is_visible, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `);
    insertSection.run('sec_1', 'cli_aroma', 'hero', 'Roasted in Chikmagalur, Brewed Fresh Daily', 'Direct estate harvests shipped across India within 48 hours.', 'Shop Roasts', 1);
    insertSection.run('sec_2', 'cli_aroma', 'featured_products', 'Signature Single-Estate Roasts', 'Small-batch Arabica lots curated every Tuesday.', 'View All Coffees', 2);
    insertSection.run('sec_3', 'cli_kaveri', 'hero', 'Heirloom Looms from Mylapore', 'Authentic handloom weaves directly from master weavers.', 'Explore Catalogue', 1);

    const insertMilestone = db.prepare(`
      INSERT INTO milestones (id, client_id, title, phase, status, due_date, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertMilestone.run('ms_1', 'cli_aroma', 'Single-Server Subdomain & SSL Provisioned', 'Infrastructure', 'completed', '2026-11-10', 'aromacraft.shopcom.in and custom domain aromacraft.in verified.');
    insertMilestone.run('ms_2', 'cli_aroma', 'Razorpay & Shiprocket Managed Routing Enabled', 'Integrations', 'completed', '2026-11-18', '2.5% gateway fee & wallet auto-deduction active.');
    insertMilestone.run('ms_3', 'cli_aroma', 'Custom Storefront Template Linking', 'Design', 'in_progress', '2026-12-28', 'Awaiting finalized template bundle upload to slot_ecom_01.');
    insertMilestone.run('ms_4', 'cli_kaveri', '10-Day Trial Workspace Initialized', 'Onboarding', 'completed', '2026-12-16', 'Trial active; store catalogue and homepage builder unlocked.');

    const insertAcc = db.prepare(`
      INSERT INTO accounting_entries (id, client_id, entry_type, party_name, party_phone, reference_no, amount, tax_amount, due_date, status, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertAcc.run('acc_1', 'cli_aroma', 'invoice_debtor', 'Bluebell Cafe Indiranagar', '9845011223', 'INV-2026-104', 24500, 1225, '2026-12-24', 'unpaid', 'Wholesale 30kg espresso blend supply', now);
    insertAcc.run('acc_2', 'cli_aroma', 'invoice_debtor', 'Third Wave Co-Working Hub', '9900112233', 'INV-2026-098', 14200, 710, '2026-12-10', 'paid', 'Monthly pantry coffee subscription', now);
    insertAcc.run('acc_3', 'cli_aroma', 'bill_creditor', 'Balmaadi Estate Growers', '9448099881', 'BILL-8841', 38000, 0, '2026-12-30', 'unpaid', 'Raw green bean harvest batch #19', now);
    insertAcc.run('acc_4', 'cli_aroma', 'bill_creditor', 'PackWell Kraft Cartons', '9740055443', 'BILL-8812', 9400, 1692, '2026-12-18', 'partial', '2,000 branded valve pouches', now);

    const insertTx = db.prepare(`
      INSERT INTO wallet_transactions (id, client_id, tx_type, amount, gross_amount, fee_amount, direction, status, description, reference_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertTx.run('tx_1', 'cli_aroma', 'wallet_recharge', 5000, 5000, 0, 'credit', 'completed', 'Initial Shiprocket & WhatsApp wallet recharge', 'RZP_TOPUP_101', now);
    insertTx.run('tx_2', 'cli_aroma', 'razorpay_collection', 14625, 15000, 375, 'credit', 'completed', 'Order #ORD-4401 collected via ShopCom Razorpay (2.5% fee Rs 375)', 'ORD-4401', now);
    insertTx.run('tx_3', 'cli_aroma', 'shiprocket_charge', 142, 142, 0, 'debit', 'completed', 'Shiprocket dispatch AWB SR99182041 (Bengaluru -> Mumbai)', 'ORD-4401', now);
    insertTx.run('tx_4', 'cli_aroma', 'whatsapp_charge', 33, 33, 0, 'debit', 'completed', '39 WhatsApp order & tracking notifications @ Rs 0.85', 'WA-BATCH-12', now);
    insertTx.run('tx_5', 'cli_aroma', 'withdrawal_request', 1000, 1000, 0, 'debit', 'pending', 'Bank payout request to HDFC ****4651', 'WD-901', now);

    const insertOrd = db.prepare(`
      INSERT INTO client_orders (id, client_id, order_number, customer_name, customer_phone, items_summary, total_amount, payment_method, payment_status, shipping_mode, shipping_status, awb_number, shipping_fee_charged, disbursement_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertOrd.run('ord_1', 'cli_aroma', 'ORD-4401', 'Ananya Deshmukh', '9820112244', '2x Ratnagiri Estate 250g, 1x Monsoon Malabar 500g', 15000, 'shopcom_razorpay', 'paid', 'shopcom_shiprocket', 'dispatched', 'SR99182041', 142, 'credited_to_wallet', now);
    insertOrd.run('ord_2', 'cli_aroma', 'ORD-4402', 'Vikram Sethi', '9810998877', '3x Ratnagiri Estate Light Roast 250g', 1620, 'shopcom_razorpay', 'paid', 'shopcom_shiprocket', 'new', '', 0, 'pending_settlement', now);

    const insertEnq = db.prepare(`
      INSERT INTO enquiries (id, client_id, name, phone, email, subject, message, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertEnq.run('enq_1', null, 'Siddharth Verma', '9833001122', 'siddharth@vermaexports.in', 'Full E-Commerce Plan Inquiry', 'Looking to migrate our wholesale spice catalog of 400 SKUs onto ShopCom.', 'new', now);
    insertEnq.run('enq_2', 'cli_aroma', 'Kabir Mehta', '9821445566', 'kabir@oakhouse.in', 'Corporate Gift Hampers', 'Need 80 coffee gift boxes with custom roast labels.', 'contacted', now);
  }
}

initSchema();
seedInitialData();
