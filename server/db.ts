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
