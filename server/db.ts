import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), '.data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'shopcom_v2.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

const MIGRATION_PATH = path.resolve(process.cwd(), 'migrations', '0001_init.sql');
if (fs.existsSync(MIGRATION_PATH)) {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  db.exec(sql);
}

const extraColumns = [
  "ALTER TABLE clients ADD COLUMN logo_url TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN frontend_theme TEXT NOT NULL DEFAULT 'light';",
  "ALTER TABLE clients ADD COLUMN announcement_text TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN about_us TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN shipping_policy TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN refund_policy TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN privacy_policy TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN terms_policy TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN instagram_url TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN youtube_url TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN facebook_url TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE clients ADD COLUMN cod_enabled INTEGER NOT NULL DEFAULT 1;",
  "ALTER TABLE clients ADD COLUMN advance_payment_enabled INTEGER NOT NULL DEFAULT 0;",
  "ALTER TABLE clients ADD COLUMN shipping_flat_fee REAL NOT NULL DEFAULT 0;",
  "ALTER TABLE clients ADD COLUMN free_shipping_above REAL NOT NULL DEFAULT 999;",
  "ALTER TABLE client_products ADD COLUMN image_url TEXT NOT NULL DEFAULT '';",
  "ALTER TABLE homepage_sections ADD COLUMN config_json TEXT NOT NULL DEFAULT '{}';",
];

for (const stmt of extraColumns) {
  try {
    db.exec(stmt);
  } catch {
    // Column already exists
  }
}

// Seed richer storefront defaults for demo store cli_aroma if not populated yet
try {
  db.exec(`
    UPDATE clients
    SET
      announcement_text = CASE WHEN announcement_text = '' THEN 'Free shipping above ₹999 · Use code WELCOME10 for 10% off your first order · Express dispatch across India' ELSE announcement_text END,
      about_us = CASE WHEN about_us = '' THEN 'Roasted fresh in small batches in Chikmagalur and shipped direct to your doorstep across India. Every product comes with quality assurance and WhatsApp support.' ELSE about_us END,
      shipping_policy = CASE WHEN shipping_policy = '' THEN 'Orders are dispatched within 24–48 business hours via Shiprocket courier partners. Standard delivery takes 3–5 business days across India.' ELSE shipping_policy END,
      refund_policy = CASE WHEN refund_policy = '' THEN 'Damaged or incorrect orders are eligible for free replacement or refund within 7 days of delivery. Contact us on WhatsApp with your order number and unboxing photo.' ELSE refund_policy END,
      privacy_policy = CASE WHEN privacy_policy = '' THEN 'We collect only the contact and shipping information needed to fulfill your order and send WhatsApp/SMS delivery updates. We never sell customer data.' ELSE privacy_policy END,
      terms_policy = CASE WHEN terms_policy = '' THEN 'All prices are listed in INR inclusive of applicable taxes. Orders can be cancelled prior to dispatch by messaging us on WhatsApp.' ELSE terms_policy END
    WHERE id = 'cli_aroma';

    UPDATE client_products SET image_url = '/src/assets/images/showcase_ecommerce_suite_1797465201529.jpg' WHERE id = 'prd_1' AND image_url = '';
    UPDATE client_products SET image_url = '/src/assets/images/hero_shopcom_studio_1797465201171.jpg' WHERE id = 'prd_2' AND image_url = '';

    UPDATE homepage_sections
    SET section_type = 'banner',
        config_json = '{"badge":"New Harvest","imageUrl":"/src/assets/images/hero_shopcom_studio_1797465201171.jpg","ctaLink":"shop"}'
    WHERE id = 'sec_1' AND config_json = '{}';

    INSERT OR IGNORE INTO homepage_sections (id, client_id, section_type, title, subtitle, cta_label, config_json, is_visible, sort_order) VALUES
      ('sec_aroma_prod', 'cli_aroma', 'productCarousel', 'Bestselling Picks', 'Handcrafted favorites ready to ship today.', 'View All', '{"limit":8,"autoPlay":false}', 1, 2),
      ('sec_aroma_rev', 'cli_aroma', 'reviewCarousel', 'Loved by Customers', 'Real verified ratings from shoppers across India.', 'Write a Review', '{"limit":6}', 1, 3);
  `);
} catch {
  // Ignore if demo rows already removed
}
