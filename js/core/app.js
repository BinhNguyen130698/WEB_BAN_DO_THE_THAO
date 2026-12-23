// Bộ định tuyến API: cùng một mã chạy trong trình duyệt (GitHub Pages, Go Live) và trên máy chủ Node.js
import { readSession } from './auth.js';
import { HttpError } from './util.js';
import catalog from './catalog.js';
import orders from './orders.js';
import customers from './customers.js';
import admin from './admin.js';

const routes = [];
const route = (method, pattern, handler, role = null, opts = {}) => routes.push({ method, re: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), handler, role, opts });
[catalog, orders, customers, admin].forEach((f) => f(route));

export function match(method, path) {
  const found = routes.map((r) => ({ r, m: path.match(r.re) })).filter((x) => x.m), hit = found.find((x) => x.r.method === method);
  if (!hit) throw new HttpError(found.length ? 405 : 404, 'Không tìm thấy đường dẫn này.');
  return { ...hit.r, params: { ...hit.m.groups } };
}

/** env: db, tokens {customer, admin}, csrf, readBody(route), session(kind, token), limit, ip, crypto, saveFile */
export async function handle(method, url, env) {
  const { db } = env, path = url.pathname, r = match(method, path), isAdmin = path.startsWith('/api/admin/'), kind = isAdmin ? 'admin' : 'customer';
  const who = readSession(db, kind, env.tokens[kind]);
  if (r.role && !who) throw new HttpError(401, 'Vui lòng đăng nhập.');
  let body = {};
  if (method !== 'GET') {
    if (who && !/\/(login|register)$/.test(path) && env.csrf !== who.csrf_token) throw new HttpError(403, 'Phiên làm việc đã cũ. Vui lòng tải lại trang.');
    body = await env.readBody(r.opts.raw);
    if (!r.opts.raw && (!body || typeof body !== 'object' || Array.isArray(body))) throw new HttpError(400, 'Dữ liệu gửi lên không hợp lệ.');
  }
  const out = await r.handler({ ...env, body, params: r.params, query: Object.fromEntries(url.searchParams), [kind]: who });
  return Array.isArray(out) && out.length === 2 && Number.isInteger(out[0]) ? out : [200, out];
}
