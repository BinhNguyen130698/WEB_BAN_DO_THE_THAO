// Mở SQLite, tạo bảng khi chạy lần đầu, các hàm truy vấn dùng chung
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { tx } from '../js/core/store.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function openDb(file = path.join(ROOT, 'data', 'shop.db')) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
  const ready = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'products'").get();
  if (!ready) tx(db, () => db.exec(fs.readFileSync(path.join(ROOT, 'server', 'schema.sql'), 'utf8')));
  // Database tạo từ bản trước còn dùng đường dẫn cũ
  for (const c of ['model_path', 'thumb_path']) db.exec(`UPDATE products SET ${c} = 'assets' || ${c} WHERE ${c} LIKE '/models/%' OR ${c} LIKE '/images/%'`);
  return db;
}
