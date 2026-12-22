// API quản trị: mọi đường dẫn (trừ đăng nhập) đều bắt buộc đăng nhập admin
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { cookie, createSession, hashPassword, validatePassword, verify } from '../auth.js';
import { getSettings, ROOT, setSetting, tx } from '../db.js';
import { cleanPhone, GENDERS, HttpError, integer, NEXT_STATUS, searchText, slugify, SPORTS, STATUSES, text, vnDate } from '../util.js';
import { findProducts, withSports } from './catalog.js';
import { changeStatus, orderDetail } from './orders.js';

const A = '/api/admin';

export function saveImage(slug, buf) {
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) throw new HttpError(400, 'Ảnh phải là file PNG.');
  fs.writeFileSync(path.join(ROOT, 'public', 'images', 'thumbs', `${slug}.png`), buf);
  return `/images/thumbs/${slug}.png`;
}

function fullProduct(db, id) {
  const p = db.prepare('SELECT p.*, c.slug AS category FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?').get(id);
  if (!p) throw new HttpError(404, 'Không tìm thấy sản phẩm.');
  return { ...withSports(db, [p])[0], variants: db.prepare('SELECT id, size, stock, is_active FROM variants WHERE product_id = ? ORDER BY id').all(id) };
}

function readProduct(db, b) {
  const cat = db.prepare('SELECT id FROM categories WHERE slug = ?').get(String(b.category ?? ''));
  if (!cat) throw new HttpError(400, 'Vui lòng chọn danh mục.', { field: 'category' });
  if (!Object.hasOwn(GENDERS, b.gender ?? '')) throw new HttpError(400, 'Vui lòng chọn đối tượng.', { field: 'gender' });
  const sports = [...new Set(Array.isArray(b.sports) ? b.sports : [])];
  if (!sports.length || sports.some((s) => !Object.hasOwn(SPORTS, s))) throw new HttpError(400, 'Vui lòng chọn ít nhất một môn.', { field: 'sports' });
  const price = integer(b.price, { field: 'price', label: 'Giá bán', min: 1000 });
  const sale = b.sale_price === '' || b.sale_price == null ? null : integer(b.sale_price, { field: 'sale_price', label: 'Giá khuyến mãi', min: 1000 });
  if (sale != null && sale >= price) throw new HttpError(400, 'Giá khuyến mãi phải thấp hơn giá bán.', { field: 'sale_price' });
  const t = (field, label, max, min = 0) => text(b[field], { field, label, max, min });
  return {
    sports,
    row: { code: t('code', 'Mã sản phẩm', 20, 2).toUpperCase(), name: t('name', 'Tên sản phẩm', 120, 3), category_id: cat.id, gender: b.gender, description: t('description', 'Mô tả', 1000), material: t('material', 'Chất liệu', 200),
      highlights: t('highlights', 'Điểm nổi bật', 500), capacity: t('capacity', 'Dung tích', 20) || null, color_name: t('color_name', 'Màu sắc', 80), price, sale_price: sale, is_active: b.is_active ? 1 : 0, is_featured: b.is_featured ? 1 : 0 },
  };
}

function saveProduct(db, id, b) {
  const { row, sports } = readProduct(db, b);
  if (db.prepare('SELECT 1 FROM products WHERE code = ? AND id <> ?').get(row.code, id ?? 0)) throw new HttpError(409, 'Mã sản phẩm đã tồn tại.', { field: 'code' });
  return tx(db, () => {
    row.search_text = searchText(row.name, row.code);
    if (id) {
      if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(id)) throw new HttpError(404, 'Không tìm thấy sản phẩm.');
      db.prepare(`UPDATE products SET ${Object.keys(row).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...Object.values(row), id);
      db.prepare('DELETE FROM product_sports WHERE product_id = ?').run(id);
    } else {
      const base = slugify(row.name); let slug = base;
      for (let i = 2; db.prepare('SELECT 1 FROM products WHERE slug = ?').get(slug); i++) slug = `${base}-${i}`;
      row.slug = slug;
      id = Number(db.prepare(`INSERT INTO products (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`).run(...Object.values(row)).lastInsertRowid);
    }
    for (const s of sports) db.prepare('INSERT INTO product_sports VALUES (?, ?)').run(id, s);
    return fullProduct(db, id);
  });
}

function readSettings(b) {
  const out = {}, has = (k) => Object.hasOwn(b, k);
  const plain = { shop_name: ['Tên shop', 60, 2], slogan: ['Khẩu hiệu', 100], hotline: ['Hotline', 20, 8], zalo: ['Zalo', 20], email: ['Email', 120], address: ['Địa chỉ', 200], opening_hours: ['Giờ hỗ trợ', 100], announcement: ['Dải thông báo', 160], home_intro: ['Lời chào trang chủ', 500] };
  for (const [k, [label, max, min]] of Object.entries(plain)) if (has(k)) out[k] = text(b[k], { field: k, label, max, min });
  for (const [k, label] of [['facebook', 'Link Facebook'], ['youtube_channel_url', 'Link kênh YouTube']]) if (has(k)) {
    out[k] = text(b[k], { field: k, label, max: 300 });
    if (out[k] && !/^https:\/\//.test(out[k])) throw new HttpError(400, `${label} phải bắt đầu bằng https://`, { field: k });
  }
  if (has('shipping_fee')) out.shipping_fee = integer(b.shipping_fee, { field: 'shipping_fee', label: 'Phí ship', max: 1e6 });
  if (has('free_ship_wards')) {
    if (!Array.isArray(b.free_ship_wards)) throw new HttpError(400, 'Danh sách phường không hợp lệ.', { field: 'free_ship_wards' });
    out.free_ship_wards = JSON.stringify([...new Set(b.free_ship_wards.map((w) => text(w, { field: 'free_ship_wards', label: 'Tên phường', max: 60 }).replace(/^phường\s+/i, '')).filter(Boolean))]);
  }
  for (const k of ['size_guide_shoes', 'size_guide_men', 'size_guide_women']) if (has(k)) {
    const v = b[k];
    if (!Array.isArray(v) || !v.length || v.some((r) => !Array.isArray(r) || r.length !== v[0].length || r.some((c) => typeof c !== 'string' || c.length > 60))) throw new HttpError(400, 'Bảng size: mỗi dòng phải có cùng số cột.', { field: k });
    out[k] = JSON.stringify(v);
  }
  if (has('map_embed')) {
    const raw = text(b.map_embed, { field: 'map_embed', label: 'Link bản đồ', max: 3000 });
    const url = (raw.match(/src="([^"]+)"/)?.[1] ?? raw).replaceAll('&amp;', '&');
    if (url && !url.startsWith('https://www.google.com/maps/embed')) throw new HttpError(400, 'Link bản đồ phải lấy từ Google Maps: Chia sẻ → Nhúng bản đồ.', { field: 'map_embed' });
    out.map_embed_url = url;
  }
  if (has('youtube_video')) {
    const raw = text(b.youtube_video, { field: 'youtube_video', label: 'Link video', max: 300 });
    const id = raw.match(/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})(?![\w-])/)?.[1] ?? (/^[\w-]{11}$/.test(raw) ? raw : '');
    if (raw && !id) throw new HttpError(400, 'Link video YouTube chưa đúng.', { field: 'youtube_video' });
    out.youtube_video_id = id;
  }
  return out;
}

export default function routes(route) {
  route('POST', `${A}/login`, ({ db, body, limit, ip, setCookie }) => {
    limit(`admin:${ip}`, 10);
    const a = db.prepare('SELECT * FROM admins WHERE username = ?').get(String(body.username ?? ''));
    if (!verify(body.password, a)) throw new HttpError(401, 'Tên đăng nhập hoặc mật khẩu chưa đúng.');
    const s = createSession(db, 'admin', a.id); setCookie(s.cookie);
    return { username: a.username, csrf: s.csrf };
  });
  const on = (m, p, fn) => route(m, A + p, fn, 'admin');
  on('POST', '/logout', ({ db, admin, setCookie }) => { db.prepare('DELETE FROM sessions WHERE token = ?').run(admin.token); setCookie(cookie('admin', '', 0)); return { ok: true }; });
  on('GET', '/me', ({ admin }) => ({ username: admin.username, csrf: admin.csrf_token, sports: SPORTS, genders: GENDERS, statuses: STATUSES, next: NEXT_STATUS }));
  on('PUT', '/password', ({ db, admin, body }) => {
    if (!verify(body.old_password, admin)) throw new HttpError(400, 'Mật khẩu hiện tại chưa đúng.', { field: 'old_password' });
    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hashPassword(validatePassword(body.password)), admin.id);
    db.prepare('DELETE FROM sessions WHERE admin_id = ? AND token <> ?').run(admin.id, admin.token);
    return { ok: true };
  });

  on('GET', '/dashboard', ({ db }) => {
    const today = vnDate();
    // Doanh thu tính theo ngày giao xong, giờ Việt Nam
    const money = (like) => db.prepare(`SELECT COALESCE(SUM(o.subtotal), 0) v, COUNT(*) n FROM orders o JOIN order_history h ON h.order_id = o.id AND h.status = 'da-giao' WHERE o.status = 'da-giao' AND date(h.created_at, '+7 hours') LIKE ?`).get(like);
    return {
      counts: Object.fromEntries(Object.keys(STATUSES).map((s) => [s, db.prepare('SELECT COUNT(*) n FROM orders WHERE status = ?').get(s).n])),
      today: money(today), month: money(`${today.slice(0, 7)}%`),
      new_orders: db.prepare("SELECT code, full_name, phone, total, created_at FROM orders WHERE status = 'moi' ORDER BY id LIMIT 8").all(),
      low_stock: db.prepare('SELECT p.id, p.name, v.size, v.stock FROM variants v JOIN products p ON p.id = v.product_id WHERE v.is_active = 1 AND p.is_active = 1 AND v.stock < 3 ORDER BY v.stock, p.id LIMIT 20').all(),
    };
  });

  on('GET', '/products', ({ db, query }) => findProducts(db, { ...query, limit: query.limit ?? 100 }, { all: true }));
  on('POST', '/products', ({ db, body }) => [201, saveProduct(db, null, body)]);
  on('GET', '/products/:id', ({ db, params }) => fullProduct(db, Number(params.id)));
  on('PUT', '/products/:id', ({ db, params, body }) => saveProduct(db, Number(params.id), body));
  on('PUT', '/products/:id/variants', ({ db, params, body }) => {
    const id = Number(params.id); fullProduct(db, id);
    if (!Array.isArray(body.variants) || !body.variants.length) throw new HttpError(400, 'Cần ít nhất một size.');
    const rows = body.variants.map((v) => ({ size: text(v.size, { label: 'Size', min: 1, max: 20 }), stock: integer(v.stock, { label: 'Tồn kho', max: 100000 }), on: v.is_active === false || v.is_active === 0 ? 0 : 1 }));
    if (new Set(rows.map((r) => r.size)).size !== rows.length) throw new HttpError(400, 'Có size bị trùng.');
    return tx(db, () => {
      db.prepare('UPDATE variants SET is_active = 0 WHERE product_id = ?').run(id);
      for (const r of rows) db.prepare('INSERT INTO variants (product_id, size, stock, is_active) VALUES (?, ?, ?, ?) ON CONFLICT(product_id, size) DO UPDATE SET stock = excluded.stock, is_active = excluded.is_active').run(id, r.size, r.stock, r.on);
      return fullProduct(db, id);
    });
  });
  route('PUT', `${A}/products/:id/model`, ({ db, params, body }) => {
    const p = fullProduct(db, Number(params.id));
    if (body.length < 12 || body.toString('latin1', 0, 4) !== 'glTF') throw new HttpError(400, 'File phải là mẫu 3D dạng .glb.');
    fs.writeFileSync(path.join(ROOT, 'public', 'models', `${p.slug}.glb`), body);
    db.prepare('UPDATE products SET model_path = ? WHERE id = ?').run(`/models/${p.slug}.glb`, p.id);
    return fullProduct(db, p.id);
  }, 'admin', { raw: 5 * 1024 * 1024 });
  route('PUT', `${A}/products/:id/thumb`, ({ db, params, body }) => {
    const p = fullProduct(db, Number(params.id));
    db.prepare('UPDATE products SET thumb_path = ? WHERE id = ?').run(saveImage(p.slug, body), p.id);
    return fullProduct(db, p.id);
  }, 'admin', { raw: 1024 * 1024 });

  on('GET', '/orders', ({ db, query }) => {
    const where = ['1 = 1'], args = [], day = /^\d{4}-\d\d-\d\d$/;
    if (Object.hasOwn(STATUSES, query.status ?? '')) { where.push('status = ?'); args.push(query.status); }
    if (day.test(query.from)) { where.push("date(created_at, '+7 hours') >= ?"); args.push(query.from); }
    if (day.test(query.to)) { where.push("date(created_at, '+7 hours') <= ?"); args.push(query.to); }
    if (query.q?.trim()) { where.push('(instr(code, ?) OR instr(phone, ?))'); args.push(query.q.trim().toUpperCase(), cleanPhone(query.q)); }
    const w = where.join(' AND '), total = db.prepare(`SELECT COUNT(*) n FROM orders WHERE ${w}`).get(...args).n;
    const pages = Math.max(1, Math.ceil(total / 20)), page = Math.min(Math.max(parseInt(query.page) || 1, 1), pages);
    return { total, page, pages, items: db.prepare(`SELECT code, full_name, phone, ward, province, total, status, created_at FROM orders WHERE ${w} ORDER BY id DESC LIMIT 20 OFFSET ?`).all(...args, (page - 1) * 20) };
  });
  on('GET', '/orders/:code', ({ db, params }) => {
    const o = orderDetail(db, params.code);
    if (!o) throw new HttpError(404, 'Không tìm thấy đơn hàng.');
    return o;
  });
  on('POST', '/orders/:code/status', ({ db, params, body, admin }) => changeStatus(db, params.code, String(body.status), { note: text(body.note, { label: 'Ghi chú', max: 300 }), adminId: admin.id }));

  const CUST = `SELECT c.id, c.full_name, c.phone, c.email, c.address, c.ward, c.province, c.created_at, COUNT(o.id) AS orders, COALESCE(SUM(CASE WHEN o.status = 'da-giao' THEN o.total END), 0) AS spent FROM customers c LEFT JOIN orders o ON o.customer_id = c.id`;
  on('GET', '/customers', ({ db }) => db.prepare(`${CUST} GROUP BY c.id ORDER BY c.id DESC LIMIT 500`).all());
  on('GET', '/customers/:id', ({ db, params }) => {
    const c = db.prepare(`${CUST} WHERE c.id = ? GROUP BY c.id`).get(Number(params.id));
    if (!c) throw new HttpError(404, 'Không tìm thấy khách hàng.');
    return { ...c, list: db.prepare('SELECT code, total, status, created_at FROM orders WHERE customer_id = ? ORDER BY id DESC').all(c.id) };
  });
  on('POST', '/customers/:id/reset-password', ({ db, params }) => {
    const pw = randomBytes(5).toString('hex');
    if (!db.prepare('UPDATE customers SET password_hash = ? WHERE id = ?').run(hashPassword(pw), Number(params.id)).changes) throw new HttpError(404, 'Không tìm thấy khách hàng.');
    db.prepare('DELETE FROM sessions WHERE customer_id = ?').run(Number(params.id));
    return { password: pw };
  });

  on('GET', '/pages', ({ db }) => db.prepare('SELECT * FROM pages ORDER BY group_name DESC, sort_order').all());
  on('PUT', '/pages/:slug', ({ db, params, body }) => {
    const r = db.prepare("UPDATE pages SET title = ?, content = ?, updated_at = datetime('now') WHERE slug = ?").run(text(body.title, { field: 'title', label: 'Tiêu đề', min: 2, max: 120 }), text(body.content, { field: 'content', label: 'Nội dung', min: 1, max: 20000 }), params.slug);
    if (!r.changes) throw new HttpError(404, 'Không tìm thấy trang.');
    return db.prepare('SELECT * FROM pages WHERE slug = ?').get(params.slug);
  });
  on('GET', '/settings', ({ db }) => getSettings(db));
  on('PUT', '/settings', ({ db, body }) => { const v = readSettings(body); tx(db, () => Object.entries(v).forEach(([k, x]) => setSetting(db, k, x))); return getSettings(db); });
}
