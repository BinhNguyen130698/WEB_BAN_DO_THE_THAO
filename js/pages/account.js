import { me } from '../layout.js';
import { $, api, boot, esc, money, onSubmit, setCsrf, toast, when } from '../api.js';
import { addressFields, bindAddress } from '../address.js';
import { orderView } from '../order.js';

const main = $('#main'), pw = (name, label, ac) => `<label class="field"><span>${label}</span><input name="${name}" type="password" autocomplete="${ac}" maxlength="100"></label>`;
const user = await me; if (user) home(user); else login();

function login() {
  main.innerHTML = `<div class="wrap page"><h1>Tài khoản</h1><p>Có tài khoản, bạn xem lại được đơn cũ và không phải nhập lại địa chỉ.</p><div class="two" style="gap:28px">
    <form class="card pad" id="in"><h2>Đăng nhập</h2><label class="field"><span>Số điện thoại</span><input name="phone" type="tel" inputmode="tel" autocomplete="username" maxlength="15"></label>${pw('password', 'Mật khẩu', 'current-password')}<button class="btn" type="submit">Đăng nhập</button>
      <p class="small muted" style="margin:14px 0 0">Quên mật khẩu? Gọi ${boot.hotline ? `<a href="tel:${boot.hotline.replace(/\D/g, '')}">${esc(boot.hotline)}</a>` : 'shop'} để được cấp mật khẩu tạm.</p></form>
    <form class="card pad" id="up"><h2>Đăng ký</h2><label class="field"><span>Họ tên</span><input name="full_name" autocomplete="name" maxlength="80"></label><label class="field"><span>Số điện thoại</span><input name="phone" type="tel" inputmode="tel" autocomplete="username" maxlength="15"></label>${pw('password', 'Mật khẩu (từ 8 ký tự)', 'new-password')}<button class="btn" type="submit">Tạo tài khoản</button></form></div></div>`;
  onSubmit($('#in'), async (d) => home((await api('/api/auth/login', { method: 'POST', body: d })).user));
  onSubmit($('#up'), async (d) => { home((await api('/api/auth/register', { method: 'POST', body: d })).user); toast('Đã tạo tài khoản'); });
}
function home(u) {
  $('#user-name').textContent = u.full_name.split(' ').at(-1);
  main.innerHTML = `<div class="wrap page"><div class="row between"><h1>Chào ${esc(u.full_name)}</h1><button class="btn alt sm" id="bye">Đăng xuất</button></div><div class="cart" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr))"><section><h2>Đơn hàng của bạn</h2><div id="orders"><p class="muted">Đang tải…</p></div></section>
    <section><h2>Thông tin nhận hàng</h2><form id="pf"><label class="field"><span>Họ tên</span><input name="full_name" maxlength="80" autocomplete="name" value="${esc(u.full_name)}"></label><label class="field"><span>Email (không bắt buộc)</span><input name="email" type="email" maxlength="120" autocomplete="email" value="${esc(u.email)}"></label>${addressFields(u)}<button class="btn" type="submit">Lưu thông tin</button></form>
      <details style="margin-top:28px"><summary>Đổi mật khẩu</summary><form id="cp"><input type="hidden" name="username" autocomplete="username" value="${esc(u.phone)}">${pw('old_password', 'Mật khẩu hiện tại', 'current-password')}${pw('password', 'Mật khẩu mới (từ 8 ký tự)', 'new-password')}<button class="btn alt" type="submit">Đổi mật khẩu</button></form></details></section></div></div>`;
  bindAddress($('#pf'));
  onSubmit($('#pf'), async (d) => { await api('/api/me', { method: 'PUT', body: d }); toast('Đã lưu thông tin'); });
  onSubmit($('#cp'), async (d, f) => { await api('/api/me/password', { method: 'PUT', body: d }); f.reset(); toast('Đã đổi mật khẩu'); });
  $('#bye').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); setCsrf(''); $('#user-name').textContent = 'Tài khoản'; login(); };
  orders();
}
async function orders() {
  const box = $('#orders'), list = await api('/api/me/orders').catch((e) => { box.innerHTML = `<p class="err">${esc(e.message)}</p>`; }); if (!list) return;
  box.innerHTML = list.length ? list.map((o) => `<details><summary>${esc(o.code)} <span class="tag st-${o.status}">${esc(o.status_label)}</span> <span class="small muted">${when(o.created_at)} · ${money(o.total)}</span></summary>${orderView(o)}${o.can_cancel ? `<button class="btn alt sm" data-cancel="${esc(o.code)}">Hủy đơn này</button>` : ''}</details>`).join('') : '<p>Bạn chưa có đơn nào. <a href="danh-muc.html">Xem sản phẩm</a></p>';
  box.onclick = async (e) => { const b = e.target.closest('[data-cancel]'); if (!b || !confirm(`Hủy đơn ${b.dataset.cancel}? Đơn đã hủy không khôi phục được.`)) return; b.disabled = true; try { await api(`/api/me/orders/${b.dataset.cancel}/cancel`, { method: 'POST' }); toast('Đã hủy đơn'); } catch (err) { toast(err.message); } orders(); };
}
