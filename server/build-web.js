// Tạo assets/db/shop.db cho bản chạy trên GitHub Pages / Go Live:  npm run build-web
// Lấy sản phẩm, nội dung, cài đặt từ data/shop.db (nếu có) hoặc từ File Spec. Không chép đơn hàng và tài khoản.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb, ROOT } from './db.js';
import { seed } from './seed.js';

const live = path.join(ROOT, 'data', 'shop.db'), out = path.join(ROOT, 'assets', 'db', 'shop.db');
const src = fs.existsSync(live) ? openDb(live) : openDb(':memory:');
seed(src, { copyFiles: false, adminPassword: 'khong-dung', log() {} });
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.rmSync(out, { force: true });
src.prepare('VACUUM INTO ?').run(out);
const db = new DatabaseSync(out);
db.exec('PRAGMA secure_delete = ON; DELETE FROM order_history; DELETE FROM order_items; DELETE FROM orders; DELETE FROM sessions; DELETE FROM customers; DELETE FROM admins; PRAGMA journal_mode = DELETE; VACUUM;');
console.log(`✔ ${path.relative(ROOT, out)}: ${db.prepare('SELECT COUNT(*) n FROM products').get().n} sản phẩm, ${Math.round(fs.statSync(out).size / 1024)} KB`);
db.close();
