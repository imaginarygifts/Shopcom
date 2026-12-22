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
  // Execute table creation statements cleanly (existing DBs may not yet have new columns on ALTER tables)
  try {
    db.exec(sql);
  } catch {
    // Older local DB schemas may miss newly added columns before ALTER runs below; apply table blocks safely.
    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const stmt of statements) {
      try {
        db.exec(stmt + ';');
      } catch {
        // Ignore until ALTER TABLE adds missing columns
      }
    }
  }
}

const extraColumns = [
  "ALTER TABLE plans ADD COLUMN product_id TEXT;",
  "ALTER TABLE clients ADD COLUMN user_id TEXT;",
  "ALTER TABLE clients ADD COLUMN product_id TEXT;",
  "ALTER TABLE clients ADD COLUMN template_id TEXT;",
  "ALTER TABLE clients ADD COLUMN dns_verify_token TEXT NOT NULL DEFAULT '';",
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

// Re-run seed & index statements safely now that all columns exist
if (fs.existsSync(MIGRATION_PATH)) {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  const seedStatements = sql
    .split(';')
    .map((s) => s.trim())
    .filter((s) => /^(CREATE INDEX|INSERT OR IGNORE)/i.test(s));
  for (const stmt of seedStatements) {
    try {
      db.exec(stmt + ';');
    } catch {
      // Already seeded
    }
  }
}

// Backfill product_id on any existing plans created before the dynamic products table
try {
  db.exec(`
    UPDATE plans SET product_id = product_type WHERE product_id IS NULL OR product_id = '';
    UPDATE clients SET template_id = 'tpl_full_ecommerce' WHERE template_id IS NULL AND plan_id IN (SELECT id FROM plans WHERE product_type = 'full_ecommerce');
  `);
} catch {
  // Safe no-op
}

// LIVE PHASE: Remove legacy demo accounts/orders/enquiries if present from earlier preview builds
try {
  db.exec(`
    DELETE FROM clients WHERE id IN ('cli_aroma', 'cli_kaveri');
    DELETE FROM enquiries WHERE id = 'enq_1';
    DELETE FROM otp_challenges;
    DELETE FROM offers WHERE id = 'offer_ecom';
  `);
} catch {
  // Already clean
}
