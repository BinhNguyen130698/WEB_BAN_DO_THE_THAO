// Bản chạy bằng máy chủ (không bắt buộc):  node server/server.js   ->  http://localhost:3000
// Đơn hàng của mọi khách được lưu chung vào data/shop.db.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { openDb, ROOT } from './db.js';
import { seed } from './seed.js';
import { secure } from './auth.js';
import { handle } from '../js/core/app.js';
import { lifeOf } from '../js/core/auth.js';
import { HttpError } from '../js/core/util.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://i.ytimg.com; frame-src https://www.google.com https://www.youtube-nocookie.com; connect-src 'self' blob: data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
// Chỉ những phần này được gửi ra ngoài; server/ và data/ không bao giờ
const OPEN = /^\/(?:[\w-]+\.html|(?:css|js|assets|admin)\/.+)$/;
const COOKIE = { customer: 'sid', admin: 'asid' };

export function createApp({ db = openDb(), limitScale = 1 } = {}) {
  // Giới hạn số lần trong 10 phút (chống spam và dò mật khẩu)
  const hits = new Map();
  const limit = (key, max) => {
    const now = Date.now(); let h = hits.get(key);
    if (!h || h.until < now) { if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k); h = { n: 0, until: now + 600e3 }; hits.set(key, h); }
    if (++h.n > max * limitScale) throw new HttpError(429, 'Bạn thao tác hơi nhanh. Vui lòng thử lại sau ít phút.');
  };
  const readBuf = (req, max) => new Promise((ok, fail) => {
    const parts = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size <= max) parts.push(c); });
    req.on('end', () => (size > max ? fail(new HttpError(413, `Dữ liệu vượt quá ${Math.round(max / 1024)} KB.`)) : ok(Buffer.concat(parts)))); req.on('error', fail);
  });

  async function api(req, res, url) {
    // Chặn trang web lạ gửi yêu cầu thay người dùng
    const origin = req.headers.origin;
    if (req.method !== 'GET' && origin && URL.parse(origin)?.host !== req.headers.host) throw new HttpError(403, 'Yêu cầu không hợp lệ.');
    const cookies = Object.fromEntries((req.headers.cookie ?? '').split(/;\s*/).filter(Boolean).map((c) => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]));
    const [status, data] = await handle(req.method, url, {
      db, limit, ip: req.socket.remoteAddress, crypto: secure, csrf: req.headers['x-csrf-token'], tokens: { customer: cookies.sid, admin: cookies.asid },
      session: (kind, token) => res.setHeader('Set-Cookie', `${COOKIE[kind]}=${token ?? ''}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${token ? lifeOf(kind) : 0}${process.env.COOKIE_SECURE ? '; Secure' : ''}`),
      readBody: async (raw) => {
        const buf = await readBuf(req, raw ?? 100 * 1024);
        if (raw) return buf;
        try { return buf.length ? JSON.parse(buf) : {}; } catch { throw new HttpError(400, 'Dữ liệu gửi lên không hợp lệ.'); }
      },
      saveFile: (dir, name, bytes) => { fs.writeFileSync(path.join(ROOT, 'assets', dir, name), bytes); return `assets/${dir}/${name}`; },
    });
    res.setHeader('Cache-Control', 'no-store'); send(req, res, status, JSON.stringify(data), 'application/json');
  }

  function send(req, res, status, data, type) {
    let buf = Buffer.from(data); res.setHeader('Content-Type', type);
    if (buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) { buf = gzipSync(buf); res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding'); }
    res.writeHead(status, { 'Content-Length': buf.length }); res.end(req.method === 'HEAD' ? undefined : buf);
  }

  const zipped = new Map();
  function file(req, res, p, status = 200) {
    const full = path.resolve(ROOT, `.${path.posix.normalize(p)}`), rel = `/${path.relative(ROOT, full).replaceAll('\\', '/')}`, type = MIME[path.extname(full)];
    if (!OPEN.test(rel) || !type) return false;
    const st = fs.statSync(full, { throwIfNoEntry: false }); if (!st?.isFile()) return false;
    // Báo cho trang biết đang có máy chủ, để không chạy SQLite trong trình duyệt
    if (type.startsWith('text/html')) { res.setHeader('Cache-Control', 'no-cache'); send(req, res, status, fs.readFileSync(full, 'utf8').replace('<html', '<html data-server'), type); return true; }
    const tag = `"${st.size.toString(36)}-${Math.trunc(st.mtimeMs).toString(36)}"`;
    res.setHeader('ETag', tag); res.setHeader('Cache-Control', /^\/assets\/(fonts|vendor)\//.test(rel) ? 'public, max-age=604800' : 'no-cache');
    if (req.headers['if-none-match'] === tag) { res.writeHead(304); res.end(); return true; }
    res.setHeader('Content-Type', type); let buf;
    if (/\.(js|css|glb|svg)$/.test(full) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) {
      if (zipped.get(full)?.tag !== tag) zipped.set(full, { tag, buf: gzipSync(fs.readFileSync(full)) });
      buf = zipped.get(full).buf; res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding');
    } else buf = fs.readFileSync(full);
    res.writeHead(200, { 'Content-Length': buf.length }); res.end(req.method === 'HEAD' ? undefined : buf); return true;
  }

  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin'); res.setHeader('Content-Security-Policy', CSP);
    try {
      const url = new URL(req.url, 'http://x'), p = decodeURIComponent(url.pathname);
      if (p.startsWith('/api/')) return await api(req, res, url);
      if (!['GET', 'HEAD'].includes(req.method)) throw new HttpError(405, 'Không hỗ trợ.');
      if (p === '/admin') { res.writeHead(302, { Location: '/admin/' }); return res.end(); }
      if (file(req, res, p === '/' ? '/index.html' : p === '/admin/' ? '/admin/index.html' : p)) return;
      file(req, res, '/404.html', 404);
    } catch (e) {
      const known = e instanceof HttpError || e instanceof URIError || e.code === 'ERR_INVALID_URL';
      if (!known) console.error(e);
      if (res.headersSent) return res.end();
      const status = e.status ?? (known ? 400 : 500);
      send(req, res, status, JSON.stringify({ error: e instanceof HttpError ? e.message : status === 400 ? 'Địa chỉ không hợp lệ.' : 'Máy chủ gặp lỗi. Vui lòng thử lại.', ...e.extra }), 'application/json');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, 'server', 'server.js')) {
  const db = openDb(), port = Number(process.env.PORT) || 3000;
  seed(db);
  const server = createApp({ db });
  server.on('error', (e) => {
    if (e.code !== 'EADDRINUSE') throw e;
    console.error(`Cổng ${port} đang được dùng, có thể website đã chạy sẵn. Mở thử http://localhost:${port}`); process.exit(1);
  });
  // Mặc định chỉ máy này truy cập được; đặt HOST=0.0.0.0 để mở cho điện thoại cùng mạng Wi-Fi
  server.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`✔ Bình Sport đang chạy: http://localhost:${port}`));
}
