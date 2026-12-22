// Mở SQLite, tạo bảng khi chạy lần đầu, các hàm truy vấn dùng chung
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { fold } from './util.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function openDb(file = path.join(ROOT, 'data', 'shop.db')) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
  const ready = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'products'").get();
  if (!ready) tx(db, () => db.exec(fs.readFileSync(path.join(ROOT, 'server', 'schema.sql'), 'utf8')));
  return db;
}

/** Chạy fn trong một giao dịch: lỗi ở đâu cũng hoàn lại toàn bộ */
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export function getSettings(db) {
  return Object.fromEntries(db.prepare('SELECT key, value FROM settings').all().map((r) => [r.key, r.value]));
}

export function setSetting(db, key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

const wardKey = (s) => fold(s).replace(/^(phuong|p\.|xa|dac khu)\s*/, '').replace(/\s+/g, ' ').trim();

/** Miễn phí nội thành TP. Hồ Chí Minh, nơi khác tính shipping_fee */
export function shippingFee(settings, province, ward) {
  const free = JSON.parse(settings.free_ship_wards || '[]').map(wardKey);
  if (fold(province) === fold(settings.free_ship_province) && free.includes(wardKey(ward))) return 0;
  return Number(settings.shipping_fee);
}
