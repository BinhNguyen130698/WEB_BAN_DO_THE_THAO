// "Máy chủ" chạy ngay trong trình duyệt: SQLite (sql.js) + cùng bộ API với bản Node.js.
// Dữ liệu ban đầu lấy từ assets/db/shop.db, thay đổi được giữ trong IndexedDB của trình duyệt này.
import { handle } from './core/app.js';
import { HttpError } from './core/util.js';
import { tx } from './core/store.js';

const ROOT = new URL('..', import.meta.url).href, KEY = 'binhsport-db', VER = 'binhsport-db-ver';
export const DEMO_ADMIN = { username: 'admin', password: 'binhsport' };

// ── Mã hóa mật khẩu bằng PBKDF2 có sẵn trong trình duyệt
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''), unhex = (s) => Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16));
async function derive(pw, salt) {
  if (!globalThis.crypto?.subtle) throw new HttpError(400, 'Đăng nhập cần mở web bằng https hoặc localhost.');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 210000 }, key, 256));
}
const secure = {
  random: (n) => hex(crypto.getRandomValues(new Uint8Array(n))),
  async hash(pw) { const salt = crypto.getRandomValues(new Uint8Array(16)); return `${hex(salt)}:${await derive(pw, salt)}`; },
  async check(pw, stored) { const [salt, h] = stored.split(':'); return (await derive(pw, unhex(salt))) === h; },
};

// ── Cho sql.js dùng giống node:sqlite
class Db {
  constructor(SQL, bytes) { this.raw = new SQL.Database(bytes); this.exec('PRAGMA foreign_keys = ON'); }
  exec(sql) { this.raw.run(sql); }
  prepare(sql) {
    const rows = (args, one) => { const st = this.raw.prepare(sql), out = []; try { st.bind(args); while (st.step()) { out.push(st.getAsObject()); if (one) break; } } finally { st.free(); } return out; };
    return { all: (...a) => rows(a), get: (...a) => rows(a, true)[0], run: (...a) => { rows(a); return { changes: this.raw.getRowsModified(), lastInsertRowid: this.raw.exec('SELECT last_insert_rowid()')[0].values[0][0] }; } };
  }
  export() { const b = this.raw.export(); this.exec('PRAGMA foreign_keys = ON'); return b; } // export() làm mất PRAGMA
}

// ── Lưu trong IndexedDB
const idb = new Promise((ok, no) => { const r = indexedDB.open('binhsport', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }).catch(() => null);
const kv = async (mode, fn) => { const d = await idb; if (!d) return undefined; return new Promise((ok, no) => { const t = d.transaction('kv', mode), q = fn(t.objectStore('kv')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); };

const loadScript = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Không tải được SQLite.')); document.head.append(s); });
const seedReady = (async () => {
  await loadScript(`${ROOT}assets/vendor/sqljs/sql-wasm-browser.js`);
  const [SQL, res] = await Promise.all([globalThis.initSqlJs({ locateFile: (f) => `${ROOT}assets/vendor/sqljs/${f}` }), fetch(`${ROOT}assets/db/shop.db`, { cache: 'no-cache' })]);
  if (!res.ok) throw new Error('Không tải được dữ liệu sản phẩm.');
  const bytes = new Uint8Array(await res.arrayBuffer()); let h = 2166136261; for (const b of bytes) h = Math.imul(h ^ b, 16777619);
  return { SQL, bytes, id: (h >>> 0).toString(36) };
})();

let db, loaded;
/** Mở bản đã lưu; nếu file dữ liệu trên web đã đổi thì dùng dữ liệu mới */
async function open() {
  const { SQL, bytes, id } = await seedReady, ver = localStorage.getItem(VER);
  if (db && loaded === ver) return;
  const saved = await kv('readonly', (s) => s.get(KEY)).catch(() => null);
  if (saved?.seed === id) { db = new Db(SQL, saved.bytes); loaded = ver; return; }
  db = new Db(SQL, bytes);
  db.prepare('DELETE FROM admins').run();
  db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run(DEMO_ADMIN.username, globalThis.crypto?.subtle ? await secure.hash(DEMO_ADMIN.password) : '00:00');
  loaded = ver; await save();
}
async function save() {
  const { id } = await seedReady;
  await kv('readwrite', (s) => s.put({ seed: id, bytes: db.export() }, KEY));
  loaded = `${Date.now()}-${secure.random(4)}`; localStorage.setItem(VER, loaded);
}

// Nhiều thẻ cùng mở: xếp hàng để không ghi đè lên nhau
let chain = Promise.resolve();
const lock = (fn) => (navigator.locks ? navigator.locks.request('binhsport-db', fn) : (chain = chain.then(fn, fn)));
const dataUrl = (type, bytes) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(new Blob([bytes], { type })); });

export function request(method, path, { body, raw, csrf } = {}) {
  return lock(async () => {
    await open();
    const token = (k) => localStorage.getItem(`binhsport-${k}`);
    const [, data] = await handle(method, new URL(path, 'http://x'), {
      db, csrf, tokens: { customer: token('customer'), admin: token('admin') }, ip: '', limit() {}, crypto: secure,
      session: (k, t) => (t ? localStorage.setItem(`binhsport-${k}`, t) : localStorage.removeItem(`binhsport-${k}`)),
      readBody: async (max) => {
        if (!max) return structuredClone(body ?? {});
        if (raw.size > max) throw new HttpError(413, `File vượt quá ${Math.round(max / 1024)} KB.`);
        return new Uint8Array(await raw.arrayBuffer());
      },
      saveFile: (dir, name, bytes) => dataUrl(dir === 'models' ? 'model/gltf-binary' : 'image/png', bytes),
    });
    if (method !== 'GET' && path !== '/api/cart/quote') await save();
    return structuredClone(data);
  });
}

/** File dữ liệu để thay vào assets/db/shop.db: có sản phẩm, nội dung, cài đặt; không có đơn hàng và tài khoản */
export const exportDb = () => lock(async () => {
  await open(); const { SQL } = await seedReady, copy = new Db(SQL, db.export());
  tx(copy, () => ['order_history', 'order_items', 'orders', 'sessions', 'customers', 'admins'].forEach((t) => copy.prepare(`DELETE FROM ${t}`).run()));
  copy.exec('VACUUM'); return new Blob([copy.export()], { type: 'application/octet-stream' });
});
export async function resetDb() { await lock(async () => { await kv('readwrite', (s) => s.delete(KEY)); ['admin', 'customer', 'db-ver'].forEach((k) => localStorage.removeItem(`binhsport-${k}`)); db = null; }); }
