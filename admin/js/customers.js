import { $, api, esc, money, when } from '/js/api.js';

export default async function customers(box, { id, info }) {
  if (!id) {
    const list = await api('/api/admin/customers');
    box.innerHTML = `<h1>Khách hàng</h1><p class="muted">Chỉ gồm khách đã tạo tài khoản. Khách vãng lai xem trong mục Đơn hàng.</p>${list.length ? `<div class="scroll"><table><thead><tr><th>Họ tên</th><th>Điện thoại</th><th class="num">Số đơn</th><th class="num">Đã chi</th></tr></thead><tbody>${list.map((c) => `<tr><td><a href="/admin/khach-hang/${c.id}">${esc(c.full_name)}</a></td><td><a href="tel:${c.phone}">${c.phone}</a></td><td class="num">${c.orders}</td><td class="num">${money(c.spent)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">Chưa có khách nào tạo tài khoản.</p>'}`;
    return;
  }
  const c = await api(`/api/admin/customers/${encodeURIComponent(id)}`);
  box.innerHTML = `<p><a href="/admin/khach-hang">← Khách hàng</a></p><h1>${esc(c.full_name)}</h1><p><a href="tel:${c.phone}">${c.phone}</a>${c.email ? ` · ${esc(c.email)}` : ''}<br>${esc([c.address, c.ward, c.province].filter(Boolean).join(', '))}</p><p>${c.orders} đơn, đã chi ${money(c.spent)}</p>
    <p><button class="btn alt sm" id="rp">Đặt lại mật khẩu</button></p><div id="pw" role="status"></div><h2>Đơn hàng</h2>${c.list.length ? `<table><tbody>${c.list.map((o) => `<tr><td><a href="/admin/don-hang/${o.code}">${o.code}</a></td><td>${when(o.created_at)}</td><td class="num">${money(o.total)}</td><td><span class="tag st-${o.status}">${info.statuses[o.status]}</span></td></tr>`).join('')}</tbody></table>` : '<p class="muted">Chưa có đơn nào.</p>'}`;
  $('#rp').onclick = async () => {
    if (!confirm(`Đặt mật khẩu tạm cho ${c.full_name}? Mật khẩu cũ sẽ không dùng được nữa.`)) return;
    try { const r = await api(`/api/admin/customers/${c.id}/reset-password`, { method: 'POST' }); $('#pw').innerHTML = `<p class="note good">Mật khẩu tạm: <b>${esc(r.password)}</b><br>Đọc cho khách và nhắc khách đổi lại trong mục Tài khoản. Mật khẩu này chỉ hiện một lần.</p>`; } catch (e) { $('#pw').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };
}
