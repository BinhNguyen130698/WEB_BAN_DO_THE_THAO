// Truy vấn dùng chung cho SQLite chạy trong trình duyệt và SQLite trên máy chủ Node.js
import { fold } from './util.js';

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
