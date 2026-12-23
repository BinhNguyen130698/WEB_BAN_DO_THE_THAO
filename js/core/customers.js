// Tài khoản khách hàng
import { createSession, validatePassword, verify } from './auth.js';
import { cleanPhone, HttpError, PROVINCES, requirePhone, STATUSES, text } from './util.js';
import { changeStatus, orderDetail } from './orders.js';

const me = (c) => ({ user: { full_name: c.full_name, phone: c.phone, email: c.email, address: c.address, ward: c.ward, province: c.province }, csrf: c.csrf_token });

function profile(b) {
  const email = text(b.email, { field: 'email', label: 'Email', max: 120 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Email chưa đúng.', { field: 'email' });
  const province = text(b.province, { field: 'province', label: 'Tỉnh/thành phố' });
  if (province && !PROVINCES.includes(province)) throw new HttpError(400, 'Vui lòng chọn tỉnh/thành phố trong danh sách.', { field: 'province' });
  return [text(b.full_name, { field: 'full_name', label: 'Họ tên', min: 2, max: 80 }), email, text(b.address, { field: 'address', label: 'Địa chỉ' }), text(b.ward, { field: 'ward', label: 'Phường/xã', max: 80 }), province];
}

export default function routes(route) {
  route('POST', '/api/auth/register', async ({ db, body, limit, ip, session, crypto }) => {
    limit(`dang-ky:${ip}`, 10);
    const phone = requirePhone(body.phone), pw = validatePassword(body.password), name = text(body.full_name, { field: 'full_name', label: 'Họ tên', min: 2, max: 80 }), hash = await crypto.hash(pw);
    if (db.prepare('SELECT 1 FROM customers WHERE phone = ?').get(phone)) throw new HttpError(409, 'Số điện thoại này đã có tài khoản. Bạn đăng nhập nhé.', { field: 'phone' });
    const id = db.prepare('INSERT INTO customers (full_name, phone, password_hash) VALUES (?, ?, ?)').run(name, phone, hash).lastInsertRowid;
    const s = createSession(db, 'customer', id, crypto); session('customer', s.token);
    return [201, me({ ...db.prepare('SELECT * FROM customers WHERE id = ?').get(id), csrf_token: s.csrf })];
  });
  route('POST', '/api/auth/login', async ({ db, body, limit, ip, session, crypto }) => {
    const phone = cleanPhone(body.phone);
    limit(`vao-ip:${ip}`, 30); limit(`vao:${phone}`, 8);
    const c = db.prepare('SELECT * FROM customers WHERE phone = ?').get(phone);
    if (!await verify(crypto, body.password, c)) throw new HttpError(401, 'Số điện thoại hoặc mật khẩu chưa đúng.');
    const s = createSession(db, 'customer', c.id, crypto); session('customer', s.token);
    return me({ ...c, csrf_token: s.csrf });
  });
  route('POST', '/api/auth/logout', ({ db, customer, session, crypto }) => {
    if (customer) db.prepare('DELETE FROM sessions WHERE token = ?').run(customer.token);
    session('customer', null);
    return { ok: true };
  });
  route('GET', '/api/me', ({ customer }) => (customer ? me(customer) : { user: null }));
  route('PUT', '/api/me', ({ db, customer, body }) => {
    db.prepare('UPDATE customers SET full_name = ?, email = ?, address = ?, ward = ?, province = ? WHERE id = ?').run(...profile(body), customer.id);
    return me({ ...db.prepare('SELECT * FROM customers WHERE id = ?').get(customer.id), csrf_token: customer.csrf_token });
  }, 'customer');
  route('PUT', '/api/me/password', async ({ db, customer, body, limit, crypto }) => {
    limit(`doi-mk:${customer.id}`, 8);
    if (!await verify(crypto, body.old_password, customer)) throw new HttpError(400, 'Mật khẩu hiện tại chưa đúng.', { field: 'old_password' });
    db.prepare('UPDATE customers SET password_hash = ? WHERE id = ?').run(await crypto.hash(validatePassword(body.password)), customer.id);
    db.prepare('DELETE FROM sessions WHERE customer_id = ? AND token <> ?').run(customer.id, customer.token);
    return { ok: true };
  }, 'customer');
  route('GET', '/api/me/orders', ({ db, customer }) => db.prepare('SELECT code FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 100').all(customer.id).map(({ code }) => {
    const { id, customer_id, ...o } = orderDetail(db, code); return { ...o, can_cancel: o.status === 'moi' };
  }), 'customer');
  route('POST', '/api/me/orders/:code/cancel', ({ db, customer, params }) => {
    const o = db.prepare('SELECT status FROM orders WHERE code = ? AND customer_id = ?').get(params.code, customer.id);
    if (!o) throw new HttpError(404, 'Không tìm thấy đơn hàng.');
    if (o.status !== 'moi') throw new HttpError(409, `Đơn đang "${STATUSES[o.status]}" nên không tự hủy được. Bạn gọi hotline giúp shop nhé.`);
    const { id, customer_id, ...r } = changeStatus(db, params.code, 'da-huy', { note: 'Khách tự hủy' });
    return r;
  }, 'customer');
}
