// Khung trang quản trị: đăng nhập, menu, chuyển mục theo địa chỉ /admin/...
import { $, api, esc, onSubmit, setCsrf } from '/js/api.js';
import dashboard from './dashboard.js';
import products from './products.js';
import orders from './orders.js';
import customers from './customers.js';
import pages from './pages.js';
import settings from './settings.js';

const app = $('#app');
const MENU = [['', 'Tổng quan', dashboard], ['don-hang', 'Đơn hàng', orders], ['san-pham', 'Sản phẩm', products], ['khach-hang', 'Khách hàng', customers], ['noi-dung', 'Nội dung trang', pages], ['cai-dat', 'Cài đặt', settings]];
let info, leave;

function login(message = '') {
  leave?.(); leave = null; setCsrf('');
  app.innerHTML = `<main class="login card pad"><img src="/images/logo.png" alt="Bình Sport"><h1 style="font-size:28px">Đăng nhập quản trị</h1>${message ? `<p class="note">${esc(message)}</p>` : ''}<form id="f"><label class="field"><span>Tên đăng nhập</span><input name="username" autocomplete="username"></label><label class="field"><span>Mật khẩu</span><input name="password" type="password" autocomplete="current-password"></label><button class="btn wide" type="submit">Đăng nhập</button></form></main>`;
  onSubmit($('#f'), async (d) => { await api('/api/admin/login', { method: 'POST', body: d }); start(); });
}
export function go(url) { history.pushState(null, '', url); show(); }
async function show() {
  leave?.(); leave = null;
  const [key = '', id] = location.pathname.replace(/^\/admin\/?/, '').split('/'), item = MENU.find(([k]) => k === key) ?? MENU[0];
  $('.side nav').innerHTML = `<b>Bình Sport</b>${MENU.map(([k, t]) => `<a href="/admin${k && `/${k}`}"${k === item[0] ? ' aria-current="page"' : ''}>${t}</a>`).join('')}<a href="/" target="_blank">Xem trang web ↗</a><button id="out">Đăng xuất</button>`;
  $('#out').onclick = async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); login(); };
  const old = $('.body'), box = Object.assign(document.createElement('main'), { className: 'body', innerHTML: '<p class="muted">Đang tải…</p>' }); old.replaceWith(box);
  try { const off = await item[2](box, { id: id && decodeURIComponent(id), info, go, query: new URLSearchParams(location.search) }); if (box.isConnected) leave = off; else off?.(); } catch (e) {
    if (e.status === 401) return login('Phiên đăng nhập đã hết hạn, bạn đăng nhập lại nhé.');
    if (!e.status) console.error(e); box.innerHTML = `<p class="note bad">${esc(e.message)}</p>`;
  }
}
async function start() {
  try { info = await api('/api/admin/me'); } catch (e) { return login(e.status === 401 ? '' : e.message); }
  app.innerHTML = '<div class="shell"><aside class="side"><nav aria-label="Quản trị"></nav></aside><main class="body"></main></div><div class="slip"></div>'; show();
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="/admin"]'); if (!a || a.target || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
  e.preventDefault(); go(a.getAttribute('href')); scrollTo(0, 0);
});
addEventListener('popstate', () => { if (info) show(); });
start();
