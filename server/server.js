// Máy chủ Bình Sport:  node server/server.js   ->  http://localhost:3000
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { openDb, ROOT } from './db.js';
import { seed } from './seed.js';
import { readSession } from './auth.js';
import { HttpError } from './util.js';
import catalog, { getProduct, publicSettings } from './api/catalog.js';
import orders from './api/orders.js';
import customers from './api/customers.js';
import admin, { saveImage } from './api/admin.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://i.ytimg.com; frame-src https://www.google.com https://www.youtube-nocookie.com; connect-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
const PAGES = {
  '/': ['index.html', 'Bình Sport – Năng động mỗi ngày', 'Giày, dép, balo và trang phục thể thao nam, nữ. Xem 3D 360° trước khi mua, nhận hàng mới trả tiền.'],
  '/ve-chung-toi': ['ve-chung-toi.html', 'Về chúng tôi', 'Bình Sport là cửa hàng giày, dép, balo và trang phục thể thao dành cho nam và nữ.'],
  '/san-pham': ['danh-muc.html', 'Sản phẩm', 'Giày, dép, balo, quần và áo thể thao tại Bình Sport.'],
  '/chinh-sach': ['chinh-sach.html', 'Chính sách bán hàng', 'Đặt hàng, thanh toán, giao hàng, đồng kiểm và đổi hàng tại Bình Sport.'],
  '/gio-hang': ['gio-hang.html', 'Giỏ hàng'], '/dat-hang': ['dat-hang.html', 'Đặt hàng'], '/dat-hang-thanh-cong': ['dat-hang-thanh-cong.html', 'Đặt hàng thành công'],
  '/tra-cuu-don': ['tra-cuu-don.html', 'Tra cứu đơn hàng'], '/tai-khoan': ['tai-khoan.html', 'Tài khoản'],
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function createApp({ db = openDb(), limitScale = 1 } = {}) {
  const routes = [];
  const route = (method, pattern, handler, role = null, opts = {}) => {
    const re = new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`);
    routes.push({ method, re, handler, role, opts });
  };
  [catalog, orders, customers, admin].forEach((f) => f(route));

  // Công cụ chụp ảnh đại diện: chỉ mở được trên chính máy chạy web
  const isLocal = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && !req.headers['x-forwarded-for'] && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '');
  route('PUT', '/api/cong-cu/anh/:slug', ({ db, req, params, body }) => {
    if (!isLocal(req)) throw new HttpError(404, 'Không tìm thấy.');
    if (!db.prepare('SELECT 1 FROM products WHERE slug = ?').get(params.slug)) throw new HttpError(404, 'Không tìm thấy sản phẩm.');
    return { path: saveImage(params.slug, body) };
  }, null, { raw: 1024 * 1024 });

  // Giới hạn số lần trong 10 phút (chống spam và dò mật khẩu)
  const hits = new Map();
  const limit = (key, max) => {
    const now = Date.now(); let h = hits.get(key);
    if (!h || h.until < now) { if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k); h = { n: 0, until: now + 600e3 }; hits.set(key, h); }
    if (++h.n > max * limitScale) throw new HttpError(429, 'Bạn thao tác hơi nhanh. Vui lòng thử lại sau ít phút.');
  };

  const readBody = (req, max) => new Promise((ok, fail) => {
    const parts = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size <= max) parts.push(c); });
    req.on('end', () => (size > max ? fail(new HttpError(413, `Dữ liệu vượt quá ${Math.round(max / 1024)} KB.`)) : ok(Buffer.concat(parts))));
    req.on('error', fail);
  });

  async function api(req, res, url) {
    const found = routes.map((r) => ({ r, m: url.pathname.match(r.re) })).filter((x) => x.m);
    const hit = found.find((x) => x.r.method === req.method);
    if (!hit) throw new HttpError(found.length ? 405 : 404, 'Không tìm thấy đường dẫn này.');
    const { r, m } = hit, cookies = Object.fromEntries((req.headers.cookie ?? '').split(/;\s*/).filter(Boolean).map((c) => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]));
    const isAdmin = url.pathname.startsWith('/api/admin/');
    const customerS = isAdmin ? null : readSession(db, 'customer', cookies), adminS = isAdmin ? readSession(db, 'admin', cookies) : null;
    const who = isAdmin ? adminS : customerS;
    if (r.role && !who) throw new HttpError(401, 'Vui lòng đăng nhập.');
    let body = {};
    if (req.method !== 'GET') {
      // Chặn trang web lạ gửi yêu cầu thay người dùng
      const origin = req.headers.origin;
      if (origin && URL.parse(origin)?.host !== req.headers.host) throw new HttpError(403, 'Yêu cầu không hợp lệ.');
      const open = /\/(login|register)$/.test(url.pathname);
      if (who && !open && req.headers['x-csrf-token'] !== who.csrf_token) throw new HttpError(403, 'Phiên làm việc đã cũ. Vui lòng tải lại trang.');
      const buf = await readBody(req, r.opts.raw ?? 100 * 1024);
      if (r.opts.raw) body = buf;
      else if (buf.length) {
        try { body = JSON.parse(buf); } catch { throw new HttpError(400, 'Dữ liệu gửi lên không hợp lệ.'); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Dữ liệu gửi lên không hợp lệ.');
      }
    }
    const out = await r.handler({ db, req, body, params: { ...m.groups }, query: Object.fromEntries(url.searchParams), customer: customerS, admin: adminS, limit, ip: req.socket.remoteAddress, setCookie: (c) => res.setHeader('Set-Cookie', c) });
    const [status, data] = Array.isArray(out) && out.length === 2 && Number.isInteger(out[0]) ? out : [200, out];
    res.setHeader('Cache-Control', 'no-store');
    send(req, res, status, JSON.stringify(data), MIME['.json']);
  }

  function send(req, res, status, data, type) {
    let buf = Buffer.from(data);
    res.setHeader('Content-Type', type);
    if (buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) { buf = gzipSync(buf); res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding'); }
    res.writeHead(status, { 'Content-Length': buf.length });
    res.end(req.method === 'HEAD' ? undefined : buf);
  }

  const zipped = new Map();
  function file(req, res, base, rel) {
    const full = path.resolve(base, `.${path.posix.normalize(`/${rel}`)}`), type = MIME[path.extname(full)];
    if (!full.startsWith(base + path.sep) || !type) return false;
    const st = fs.statSync(full, { throwIfNoEntry: false });
    if (!st?.isFile()) return false;
    const tag = `"${st.size.toString(36)}-${Math.trunc(st.mtimeMs).toString(36)}"`;
    res.setHeader('ETag', tag);
    res.setHeader('Cache-Control', /[\\/](fonts|vendor)[\\/]/.test(full) ? 'public, max-age=604800' : 'no-cache');
    if (req.headers['if-none-match'] === tag) { res.writeHead(304); res.end(); return true; }
    res.setHeader('Content-Type', type);
    let buf;
    if (/\.(js|css|glb|svg)$/.test(full) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      if (zipped.get(full)?.tag !== tag) zipped.set(full, { tag, buf: gzipSync(fs.readFileSync(full)) });
      buf = zipped.get(full).buf; res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding');
    } else buf = fs.readFileSync(full);
    res.writeHead(200, { 'Content-Length': buf.length });
    res.end(req.method === 'HEAD' ? undefined : buf);
    return true;
  }

  // Trang HTML: chèn sẵn tiêu đề, mô tả, ảnh chia sẻ và cài đặt chung
  function page(req, res, url, name, title, desc = '', image = '/images/logo.png', status = 200) {
    const origin = `http${process.env.COOKIE_SECURE ? 's' : ''}://${req.headers.host}`, settings = publicSettings(db);
    const full = title.includes(settings.shop_name) ? title : `${title} | ${settings.shop_name}`;
    const head = `<title>${esc(full)}</title>\n<meta name="description" content="${esc(desc)}">\n<meta property="og:title" content="${esc(full)}">\n<meta property="og:description" content="${esc(desc)}">\n<meta property="og:image" content="${esc(origin + image)}">\n<meta property="og:url" content="${esc(origin + url.pathname)}">\n<meta property="og:type" content="website">`;
    const boot = `<script type="application/json" id="boot">${JSON.stringify(settings).replace(/</g, '\\u003c')}</script>`;
    const html = fs.readFileSync(path.join(ROOT, 'public', name), 'utf8').replace('<!--HEAD-->', () => head).replace('<!--BOOT-->', () => boot);
    res.setHeader('Cache-Control', 'no-cache');
    send(req, res, status, html, MIME['.html']);
  }

  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', CSP);
    let url;
    try {
      url = new URL(req.url, 'http://x');
      url.pathname = url.pathname.replace(/(.)\/+$/, '$1');
      const p = decodeURIComponent(url.pathname);
      if (p.startsWith('/api/')) return await api(req, res, url);
      if (!['GET', 'HEAD'].includes(req.method)) throw new HttpError(405, 'Không hỗ trợ.');
      if (Object.hasOwn(PAGES, p)) return page(req, res, url, ...PAGES[p]);
      const slug = p.match(/^\/san-pham\/([a-z0-9-]+)$/)?.[1], product = slug && getProduct(db, slug);
      if (product) return page(req, res, url, 'san-pham.html', product.name, `${product.description} ${product.highlights ?? ''}`.trim(), product.thumb_path || undefined);
      if (p === '/cong-cu/anh' && isLocal(req)) return page(req, res, url, 'cong-cu-anh.html', 'Tạo ảnh đại diện');
      if (p.startsWith('/admin/') && path.extname(p)) { if (file(req, res, path.join(ROOT, 'admin'), p.slice(7))) return; }
      else if (p === '/admin' || /^\/admin\/[\w/-]+$/.test(p)) return void file(req, res, path.join(ROOT, 'admin'), 'index.html');
      else if (!p.endsWith('.html') && file(req, res, path.join(ROOT, 'public'), p)) return;
      return page(req, res, url, '404.html', 'Không tìm thấy trang', '', undefined, 404);
    } catch (e) {
      const known = e instanceof HttpError || e instanceof URIError || e.code === 'ERR_INVALID_URL';
      if (!known) console.error(e);
      if (res.headersSent) return res.end();
      const status = e.status ?? (known ? 400 : 500);
      send(req, res, status, JSON.stringify({ error: e instanceof HttpError ? e.message : status === 400 ? 'Địa chỉ không hợp lệ.' : 'Máy chủ gặp lỗi. Vui lòng thử lại.', ...e.extra }), MIME['.json']);
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'server', 'server.js')) {
  const db = openDb(), port = Number(process.env.PORT) || 3000;
  seed(db);
  // Mặc định chỉ máy này truy cập được; đặt HOST=0.0.0.0 để mở cho điện thoại cùng mạng Wi-Fi
  const server = createApp({ db });
  server.on('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.error(`Cổng ${port} đang được dùng, có thể website đã chạy sẵn. Mở thử http://localhost:${port}`);
    process.exit(1);
  });
  server.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`✔ Bình Sport đang chạy: http://localhost:${port}`));
}
