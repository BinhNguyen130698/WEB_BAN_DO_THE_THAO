// Sao lưu database vào data/backup:  node server/backup.js
import fs from 'node:fs';
import path from 'node:path';
import { openDb, ROOT } from './db.js';

const dir = path.join(ROOT, 'data', 'backup');
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `shop-${new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.db`);
openDb().prepare('VACUUM INTO ?').run(file);
console.log('✔ Đã sao lưu:', file);
