// Giỏ hàng (tính lại giá), tạo đơn COD, tra cứu, đổi trạng thái
import { getSettings, shippingFee, tx } from './store.js';
import { cleanPhone, HttpError, integer, NEXT_STATUS, PROVINCES, requirePhone, STATUSES, text, vnDate } from './util.js';

const MAX_QTY = 20;

function readItems(items) {
  if (!Array.isArray(items) || !items.length) throw new HttpError(400, 'Giỏ hàng đang trống.');
  if (items.length > 50) throw new HttpError(400, 'Giỏ hàng có quá nhiều món.');
  const merged = new Map();
  for (const it of items) {
    const id = integer(it?.variant_id, { label: 'Mã size', min: 1 });
    merged.set(id, (merged.get(id) ?? 0) + integer(it.quantity, { label: 'Số lượng', min: 1, max: MAX_QTY }));
  }
  return [...merged].map(([variant_id, quantity]) => {
    if (quantity > MAX_QTY) throw new HttpError(400, `Mỗi size đặt tối đa ${MAX_QTY} cái trong một đơn.`);
    return { variant_id, quantity };
  });
}

const variantInfo = (db, id) => db.prepare(`SELECT v.id AS variant_id, v.size, v.stock, p.id AS product_id, p.slug, p.name, p.thumb_path, COALESCE(p.sale_price, p.price) AS unit_price
  FROM variants v JOIN products p ON p.id = v.product_id WHERE v.id = ? AND v.is_active = 1 AND p.is_active = 1`).get(id);

function address(b) {
  const province = text(b.province, { field: 'province', label: 'Tỉnh/thành phố', min: 1 });
  if (!PROVINCES.includes(province)) throw new HttpError(400, 'Vui lòng chọn tỉnh/thành phố trong danh sách.', { field: 'province' });
  return { province, ward: text(b.ward, { field: 'ward', label: 'Phường/xã', min: 2, max: 80 }), address: text(b.address, { field: 'address', label: 'Địa chỉ', min: 5 }) };
}

function nextCode(db) {
  const prefix = `BS${vnDate().slice(2).replaceAll('-', '')}`;
  const last = db.prepare('SELECT MAX(code) c FROM orders WHERE code LIKE ?').get(`${prefix}%`).c;
  return prefix + String(last ? Number(last.slice(prefix.length)) + 1 : 1).padStart(4, '0');
}

export function createOrder(db, body, customerId) {
  const who = { full_name: text(body.full_name, { field: 'full_name', label: 'Họ tên', min: 2, max: 80 }), phone: requirePhone(body.phone), ...address(body), note: text(body.note, { field: 'note', label: 'Ghi chú', max: 500 }) };
  const items = readItems(body.items);
  return tx(db, () => {
    const lines = [], short = [];
    for (const it of items) {
      const v = variantInfo(db, it.variant_id);
      if (!v || v.stock < it.quantity) short.push({ variant_id: it.variant_id, name: v?.name ?? 'Sản phẩm đã ngừng bán', size: v?.size ?? '', stock: v?.stock ?? 0 });
      else lines.push({ ...v, quantity: it.quantity });
    }
    if (short.length) throw new HttpError(409, 'Một số món không còn đủ hàng.', { items: short });
    const subtotal = lines.reduce((s, l) => s + l.unit_price * l.quantity, 0);
    const fee = shippingFee(getSettings(db), who.province, who.ward), code = nextCode(db);
    const id = db.prepare(`INSERT INTO orders (code, customer_id, full_name, phone, address, ward, province, note, subtotal, shipping_fee, total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(code, customerId ?? null, who.full_name, who.phone, who.address, who.ward, who.province, who.note, subtotal, fee, subtotal + fee).lastInsertRowid;
    const take = db.prepare('UPDATE variants SET stock = stock - ? WHERE id = ?');
    const add = db.prepare('INSERT INTO order_items (order_id, variant_id, product_name, size, unit_price, quantity) VALUES (?, ?, ?, ?, ?, ?)');
    for (const l of lines) { take.run(l.quantity, l.variant_id); add.run(id, l.variant_id, l.name, l.size, l.unit_price, l.quantity); }
    db.prepare("INSERT INTO order_history (order_id, status, note) VALUES (?, 'moi', 'Khách đặt hàng')").run(id);
    return orderDetail(db, code);
  });
}

export function orderDetail(db, code) {
  const o = db.prepare('SELECT * FROM orders WHERE code = ?').get(String(code));
  if (!o) return null;
  return {
    ...o, status_label: STATUSES[o.status],
    items: db.prepare(`SELECT oi.product_name, oi.size, oi.unit_price, oi.quantity, p.slug, p.thumb_path FROM order_items oi
      LEFT JOIN variants v ON v.id = oi.variant_id LEFT JOIN products p ON p.id = v.product_id WHERE oi.order_id = ? ORDER BY oi.id`).all(o.id),
    history: db.prepare('SELECT status, note, created_at FROM order_history WHERE order_id = ? ORDER BY id').all(o.id).map((h) => ({ ...h, status_label: STATUSES[h.status] })),
  };
}

/** Chỉ cho đi theo đúng các bước; hủy đơn thì hoàn kho đúng một lần */
export function changeStatus(db, code, status, { note = '', adminId = null } = {}) {
  return tx(db, () => {
    const o = db.prepare('SELECT id, status FROM orders WHERE code = ?').get(String(code));
    if (!o) throw new HttpError(404, 'Không tìm thấy đơn hàng.');
    if (!NEXT_STATUS[o.status].includes(status)) throw new HttpError(409, `Đơn đang "${STATUSES[o.status]}", không chuyển sang "${STATUSES[status] ?? status}" được.`);
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, o.id);
    db.prepare('INSERT INTO order_history (order_id, status, note, admin_id) VALUES (?, ?, ?, ?)').run(o.id, status, note, adminId);
    if (status === 'da-huy') {
      for (const it of db.prepare('SELECT variant_id, quantity FROM order_items WHERE order_id = ? AND variant_id IS NOT NULL').all(o.id))
        db.prepare('UPDATE variants SET stock = stock + ? WHERE id = ?').run(it.quantity, it.variant_id);
    }
    return orderDetail(db, code);
  });
}

const mask = (s, keep) => s.slice(0, keep) + '•'.repeat(Math.max(3, s.length - keep));

export default function routes(route) {
  // Giỏ hàng nằm trong trình duyệt; giá, tồn kho và phí ship luôn hỏi lại máy chủ
  route('POST', '/api/cart/quote', ({ db, body }) => {
    const items = readItems(body.items).map((it) => {
      const v = variantInfo(db, it.variant_id);
      return v ? { ...v, quantity: it.quantity, sizes: db.prepare('SELECT id, size, stock FROM variants WHERE product_id = ? AND is_active = 1 ORDER BY id').all(v.product_id) } : { ...it, missing: true };
    });
    const subtotal = items.reduce((s, i) => s + (i.missing ? 0 : i.unit_price * i.quantity), 0);
    const fee = body.province && body.ward ? shippingFee(getSettings(db), body.province, body.ward) : null;
    return { items, subtotal, shipping_fee: fee, total: subtotal + (fee ?? 0) };
  });
  route('POST', '/api/orders', ({ db, body, customer, limit, ip }) => {
    limit(`don-ip:${ip}`, 20); limit(`don:${cleanPhone(body.phone)}`, 5);
    const { id, customer_id, ...o } = createOrder(db, body, customer?.id);
    return [201, o];
  });
  route('GET', '/api/orders/lookup', ({ db, query, limit, ip }) => {
    limit(`tra-cuu:${ip}`, 20);
    const o = orderDetail(db, String(query.code ?? '').trim().toUpperCase());
    if (!o || o.phone !== cleanPhone(query.phone)) throw new HttpError(404, 'Không tìm thấy đơn. Bạn kiểm tra lại mã đơn và số điện thoại nhé.');
    const { id, customer_id, note, ...rest } = o;
    return { ...rest, phone: `${o.phone.slice(0, 3)}••••${o.phone.slice(-3)}`, address: mask(o.address, 4), full_name: o.full_name.split(' ').at(-1), history: o.history.map(({ note, ...h }) => h) };
  });
}
