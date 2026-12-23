import { me } from '../layout.js';
import { $, api, asset, boot, esc, money, onSubmit } from '../api.js';
import { addressFields, bindAddress } from '../address.js';
import * as cart from '../cart.js';

const main = $('#main'), user = (await me) ?? {};
if (!cart.read().length) main.innerHTML = '<div class="wrap empty"><h1>Chưa có món nào để đặt</h1><a class="btn" href="danh-muc.html">Xem sản phẩm</a></div>';
else {
  main.innerHTML = `<div class="wrap page"><h1>Đặt hàng</h1>${user.phone ? '' : '<p class="muted">Bạn không cần tạo tài khoản. Nếu đã có, <a href="tai-khoan.html">đăng nhập</a> để điền sẵn thông tin.</p>'}<form class="cart" id="f">
    <div><h2>Thông tin nhận hàng</h2><div class="two"><label class="field"><span>Họ tên</span><input name="full_name" maxlength="80" autocomplete="name" value="${esc(user.full_name)}"></label>
      <label class="field"><span>Số điện thoại</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="15" value="${esc(user.phone)}"></label></div><div class="two">${addressFields(user)}</div>
      <label class="field"><span>Ghi chú (không bắt buộc)</span><textarea name="note" maxlength="500"></textarea></label></div>
    <aside class="card pad sum"><h2>Đơn hàng</h2><div id="sum" aria-live="polite"></div><p class="note small">Thanh toán khi nhận hàng (COD). Bạn được mở hàng kiểm tra trước khi trả tiền.</p>
      <button class="btn wide" type="submit">Đặt hàng</button><p class="small muted" style="margin:14px 0 0">Shop dùng thông tin này để giao hàng. <a href="chinh-sach.html#cs-bao-mat">Cách shop giữ thông tin của bạn</a></p></aside></form></div>`;
  const f = $('#f'); let seq = 0;
  const quote = async () => {
    const my = ++seq, q = await api('/api/cart/quote', { method: 'POST', body: { items: cart.read(), province: f.province.value, ward: f.ward.value } }).catch((e) => ({ error: e.message }));
    if (my !== seq) return;
    if (q.error) { $('#sum').innerHTML = `<p class="err">${esc(q.error)}</p>`; return; }
    const fee = q.shipping_fee;
    $('#sum').innerHTML = `${q.items.filter((i) => !i.missing).map((i) => `<div class="mini"><img src="${asset(i.thumb_path)}" alt=""><span class="small">${esc(i.name)}<br><span class="muted">${i.sizes.length > 1 ? `Size ${esc(i.size)} · ` : ''}SL ${i.quantity}</span></span><span>${money(i.unit_price * i.quantity)}</span></div>`).join('')}
      <div class="t" style="margin-top:8px"><span>Tiền hàng</span><b>${money(q.subtotal)}</b></div><div class="t"><span>Phí giao hàng</span><b>${fee == null ? 'Chọn địa chỉ để tính' : fee ? money(fee) : 'Miễn phí'}</b></div><div class="t total"><span>Tổng cộng</span><span class="price">${money(q.total)}</span></div>
      ${q.items.some((i) => i.missing || i.quantity > i.stock) ? '<p class="err">Có món không còn đủ hàng. <a href="gio-hang.html">Chỉnh lại giỏ hàng</a></p>' : ''}`;
  };
  const addr = bindAddress(f, quote); quote();
  onSubmit(f, async (d) => {
    try {
      const o = await api('/api/orders', { method: 'POST', body: { ...d, items: cart.read() } });
      sessionStorage.setItem('binhsport-order', JSON.stringify(o)); cart.clear(); location.href = 'dat-hang-thanh-cong.html';
    } catch (e) {
      if (e.data?.field === 'ward') { const t = addr.errorTarget(); if (t !== f.ward) throw Object.assign(new Error('Vui lòng chọn phường/xã.'), { target: t }); }
      if (e.data?.items) { quote(); throw Object.assign(new Error(`${e.message} ${e.data.items.map((i) => `${i.name}${i.size ? ` (size ${i.size})` : ''}: còn ${i.stock}`).join('; ')}.`), { shown: true }); }
      throw e;
    }
  });
}
