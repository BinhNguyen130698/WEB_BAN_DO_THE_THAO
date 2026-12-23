// Kiểm thử tự động:  node --test server/test/
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../db.js';
import { seed } from '../seed.js';
import { createApp } from '../server.js';

const PW = 'mat-khau-thu'; // chỉ dùng cho database tạm trong bộ nhớ
let db, server, base;
before(async () => {
  db = openDb(':memory:'); seed(db, { copyFiles: false, adminPassword: PW, log() {} });
  server = createApp({ db, limitScale: 100 }); await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

function client() {
  let cookie = '', csrf = '';
  return async (method, path, body, headers = {}) => {
    const r = await fetch(base + path, { method, headers: { cookie, 'x-csrf-token': csrf, ...headers }, body: body instanceof Buffer ? body : body && JSON.stringify(body) });
    const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
    const data = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text();
    if (data?.csrf) csrf = data.csrf;
    return { status: r.status, data, headers: r.headers };
  };
}
const guest = client();
const list = async (q) => (await guest('GET', `/api/products?limit=100&${q}`)).data;
const variant = (code, size) => db.prepare('SELECT v.id, v.stock FROM variants v JOIN products p ON p.id = v.product_id WHERE p.code = ? AND v.size = ?').get(code, size);
const order = (items, extra = {}) => ({ full_name: 'Khách Thử', phone: '0912345678', province: 'Thành phố Hồ Chí Minh', ward: 'Phường Chợ Quán', address: '1 Nguyễn Biểu', items, ...extra });
const adminClient = async () => { const c = client(); assert.equal((await c('POST', '/api/admin/login', { username: 'admin', password: PW })).status, 200); return c; };

test('đủ 35 sản phẩm, tìm không dấu và có dấu', async () => {
  assert.equal((await list('')).total, 35);
  assert.equal((await list('q=giay')).total, 5);
  assert.deepEqual((await list('q=giay chay bo')).items.map((p) => p.code), (await list(`q=${encodeURIComponent('GIÀY CHẠY BỘ')}`)).items.map((p) => p.code));
  assert.equal((await list('q=%25')).total, 0);
});
test('bộ lọc: Nữ + Chạy bộ gồm cả Unisex, giá, size', async () => {
  assert.deepEqual((await list('gender=nu&sport=chay-bo')).items.map((p) => p.code).sort(), ['AO05', 'AO09', 'BA02', 'GI02', 'QU07']);
  assert.ok((await list('max=300000')).items.every((p) => p.price <= 300000));
  assert.ok((await list('size=35')).items.every((p) => p.gender === 'nu'));
  const asc = (await list('sort=gia-tang')).items.map((p) => p.price);
  assert.deepEqual(asc, [...asc].sort((a, b) => a - b));
});
test('đặt hàng: phí ship theo khu vực, trừ kho, giá do máy chủ tính', async () => {
  const v = variant('GI01', '41');
  const a = await guest('POST', '/api/orders', order([{ variant_id: v.id, quantity: 2, unit_price: 1 }]));
  assert.equal(a.status, 201); assert.equal(a.data.shipping_fee, 0); assert.equal(a.data.total, 1780000); assert.match(a.data.code, /^BS\d{10}$/);
  assert.equal(variant('GI01', '41').stock, v.stock - 2);
  const b = await guest('POST', '/api/orders', order([{ variant_id: v.id, quantity: 1 }], { province: 'Hà Nội', ward: 'Ba Đình' }));
  assert.equal(b.data.shipping_fee, 40000); assert.equal(b.data.total, 930000);
  const c = await guest('POST', '/api/orders', order([{ variant_id: v.id, quantity: 1 }], { ward: 'Cần Giờ' }));
  assert.equal(c.data.shipping_fee, 40000);
  assert.equal((await guest('GET', `/api/orders/lookup?code=${a.data.code}&phone=0999999999`)).status, 404);
  const look = await guest('GET', `/api/orders/lookup?code=${a.data.code}&phone=0912345678`);
  assert.equal(look.data.status, 'moi'); assert.ok(!JSON.stringify(look.data).includes('0912345678')); assert.ok(!JSON.stringify(look.data).includes('Nguyễn Biểu'));
});
test('hết hàng trả 409, không trừ kho món nào', async () => {
  const x = variant('GI02', '36'), y = variant('GI02', '37');
  db.prepare('UPDATE variants SET stock = 1 WHERE id = ?').run(y.id);
  const r = await guest('POST', '/api/orders', order([{ variant_id: x.id, quantity: 1 }, { variant_id: y.id, quantity: 2 }]));
  assert.equal(r.status, 409); assert.equal(r.data.items[0].stock, 1); assert.equal(variant('GI02', '36').stock, x.stock);
});
test('dữ liệu sai bị từ chối', async () => {
  const id = variant('GI01', '42').id, bad = async (o) => (await guest('POST', '/api/orders', o)).status;
  assert.equal(await bad(order([])), 400);
  assert.equal(await bad(order([{ variant_id: id, quantity: 0 }])), 400);
  assert.equal(await bad(order([{ variant_id: id, quantity: 15 }, { variant_id: id, quantity: 15 }])), 400);
  assert.equal(await bad(order([{ variant_id: id, quantity: 1 }], { phone: '123' })), 400);
  assert.equal(await bad(order([{ variant_id: id, quantity: 1 }], { province: 'Sao Hỏa' })), 400);
  assert.equal(await bad(order([{ variant_id: id, quantity: 1 }], { full_name: { a: 1 } })), 400);
});
test('tài khoản: đăng ký, đặt hàng, tự hủy hoàn kho đúng một lần', async () => {
  const c = client(), phone = '0987654321';
  assert.equal((await c('POST', '/api/auth/register', { full_name: 'Nguyễn A', phone, password: PW })).status, 201);
  assert.equal((await c('POST', '/api/auth/register', { full_name: 'Nguyễn B', phone, password: PW })).status, 409);
  const v = variant('AO01', 'M'), o = await c('POST', '/api/orders', order([{ variant_id: v.id, quantity: 3 }]));
  assert.equal((await c('GET', '/api/me/orders')).data[0].code, o.data.code);
  assert.equal((await c('POST', `/api/me/orders/${o.data.code}/cancel`)).status, 200);
  assert.equal((await c('POST', `/api/me/orders/${o.data.code}/cancel`)).status, 409);
  assert.equal(variant('AO01', 'M').stock, v.stock);
  assert.equal((await c('PUT', '/api/me', { full_name: 'X Y' }, { 'x-csrf-token': 'sai' })).status, 403);
  const other = client(); await other('POST', '/api/auth/register', { full_name: 'Kẻ Lạ', phone: '0977777777', password: PW });
  assert.equal((await other('POST', `/api/me/orders/${o.data.code}/cancel`)).status, 404);
  assert.equal((await client()('POST', '/api/auth/login', { phone, password: 'sai-mat-khau' })).status, 401);
  assert.equal((await client()('GET', '/api/me/orders')).status, 401);
});
test('quản trị: phân quyền, luồng trạng thái, doanh thu', async () => {
  for (const p of ['dashboard', 'orders', 'customers', 'settings', 'products']) assert.equal((await guest('GET', `/api/admin/${p}`)).status, 401);
  const a = await adminClient(), v = variant('BA01', 'Freesize');
  const { data: o } = await guest('POST', '/api/orders', order([{ variant_id: v.id, quantity: 1 }]));
  const go = async (status) => (await a('POST', `/api/admin/orders/${o.code}/status`, { status })).status;
  assert.equal(await go('da-giao'), 409);
  for (const s of ['da-xac-nhan', 'dang-giao', 'da-giao']) assert.equal(await go(s), 200);
  assert.equal(await go('da-huy'), 409);
  assert.equal(variant('BA01', 'Freesize').stock, v.stock - 1);
  const d = (await a('GET', '/api/admin/dashboard')).data;
  assert.equal(d.today.v, 490000); assert.equal(d.month.v, 490000);
});
test('quản trị: sửa sản phẩm, size đã bán thì ẩn chứ không xóa', async () => {
  const a = await adminClient(), id = db.prepare("SELECT id FROM products WHERE code = 'GI01'").get().id;
  const p = (await a('GET', `/api/admin/products/${id}`)).data;
  assert.equal((await a('PUT', `/api/admin/products/${id}`, { ...p, sale_price: p.price })).status, 400);
  assert.equal((await a('PUT', `/api/admin/products/${id}`, { ...p, sale_price: 790000 })).data.sale_price, 790000);
  const r = await a('PUT', `/api/admin/products/${id}/variants`, { variants: [{ size: '40', stock: 5 }] });
  assert.equal(r.status, 200); assert.equal(r.data.variants.length, 6);
  assert.deepEqual((await guest('GET', `/api/products/${p.slug}`)).data.variants.map((v) => v.size), ['40']);
  const add = await a('POST', '/api/admin/products', { ...p, code: 'TEST1', name: 'Giày Thử Nghiệm', is_active: true });
  assert.equal(add.status, 201); assert.equal(add.data.slug, 'giay-thu-nghiem');
  assert.equal((await a('PUT', `/api/admin/products/${id}/model`, Buffer.from('khong phai glb'))).status, 400);
  assert.equal((await a('PUT', `/api/admin/products/${id}/thumb`, Buffer.alloc(2 << 20))).status, 413);
});
test('quản trị: cài đặt bản đồ, video và nội dung', async () => {
  const a = await adminClient(), put = (b) => a('PUT', '/api/admin/settings', b);
  assert.equal((await put({ map_embed: 'https://trang-la.example/maps' })).status, 400);
  assert.equal((await put({ map_embed: '<iframe src="https://www.google.com/maps/embed?pb=1&amp;x=2"></iframe>' })).data.map_embed_url, 'https://www.google.com/maps/embed?pb=1&x=2');
  assert.equal((await put({ youtube_video: 'https://www.youtube.com/watch?v=abcdefghijk&t=3' })).data.youtube_video_id, 'abcdefghijk');
  assert.equal((await put({ youtube_channel_url: 'javascript:alert(1)' })).status, 400);
  await put({ shipping_fee: 30000 });
  assert.equal((await guest('POST', '/api/cart/quote', { items: [{ variant_id: variant('AO02', 'M').id, quantity: 1 }], province: 'Hà Nội', ward: 'Ba Đình' })).data.shipping_fee, 30000);
});
test('trang và bảo vệ file', async () => {
  for (const p of ['/', '/danh-muc.html', '/san-pham.html?sp=giay-chay-bo-sprint-x-nam', '/chinh-sach.html', '/admin/', '/js/core/app.js']) assert.equal((await guest('GET', p)).status, 200, p);
  assert.match((await guest('GET', '/')).data, /<html data-server/);
  for (const p of ['/khong-co', '/data/shop.db', '/server/server.js', '/..%2fdata%2fshop.db', '/js/..%2fdata%2fshop.db', '/js/..%2fserver/server.js', '/package.json', '/.git/config']) assert.equal((await guest('GET', p)).status, 404, p);
  assert.equal((await guest('POST', '/api/orders', {}, { origin: 'https://trang-la.example' })).status, 403);
});
test('file dữ liệu cho GitHub Pages: đủ sản phẩm, không có đơn và tài khoản, ảnh và mẫu 3D có thật', () => {
  const root = new URL('../../', import.meta.url), web = new DatabaseSync(fileURLToPath(new URL('assets/db/shop.db', root)), { readOnly: true });
  const all = web.prepare('SELECT model_path, thumb_path FROM products').all(); assert.equal(all.length, 35);
  for (const p of all) for (const f of [p.model_path, p.thumb_path]) assert.ok(existsSync(new URL(f, root)), f);
  for (const t of ['orders', 'customers', 'admins', 'sessions']) assert.equal(web.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, 0, t);
});
test('nội dung nạp từ File Spec không còn chỗ trống hay link .md', () => {
  const all = JSON.stringify([db.prepare('SELECT * FROM pages').all(), db.prepare('SELECT * FROM settings').all(), db.prepare('SELECT * FROM products').all()]);
  assert.ok(!all.includes('[ĐIỀN')); assert.ok(!/\.md\)/.test(all)); assert.equal(db.prepare('SELECT COUNT(*) n FROM pages').get().n, 8);
});
