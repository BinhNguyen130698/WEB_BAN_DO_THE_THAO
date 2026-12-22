import { api, esc, money, when } from '/js/api.js';

export default async function dashboard(box) {
  const d = await api('/api/admin/dashboard');
  box.innerHTML = `<h1>Tổng quan</h1><div class="stats"><div class="card"><strong>${d.counts.moi}</strong>Đơn mới cần gọi</div><div class="card"><strong>${d.counts['da-xac-nhan'] + d.counts['dang-giao']}</strong>Đơn đang xử lý</div>
    <div class="card"><strong>${money(d.today.v)}</strong>Tiền hàng đã giao hôm nay (${d.today.n} đơn)</div><div class="card"><strong>${money(d.month.v)}</strong>Tiền hàng đã giao tháng này (${d.month.n} đơn)</div></div>
  <div class="cols"><section><h2>Đơn mới</h2>${d.new_orders.length ? `<div class="scroll"><table><tbody>${d.new_orders.map((o) => `<tr><td><a href="/admin/don-hang/${o.code}">${o.code}</a><br><span class="small muted">${when(o.created_at)}</span></td><td>${esc(o.full_name)}<br><a class="small" href="tel:${o.phone}">${o.phone}</a></td><td class="num">${money(o.total)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Không có đơn nào đang chờ.</p>'}</section>
  <section><h2>Sắp hết hàng</h2>${d.low_stock.length ? `<div class="scroll"><table><tbody>${d.low_stock.map((p) => `<tr><td><a href="/admin/san-pham/${p.id}">${esc(p.name)}</a></td><td>${esc(p.size)}</td><td class="num">Còn ${p.stock}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Mọi size đều còn từ 3 cái trở lên.</p>'}</section></div>`;
}
