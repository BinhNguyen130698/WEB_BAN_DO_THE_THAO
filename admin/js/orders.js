import { $, $$, api, esc, money, onSubmit, toast, when } from '/js/api.js';

const tag = (s, info) => `<span class="tag st-${s}">${info.statuses[s]}</span>`;
export default async function orders(box, ctx) { return ctx.id ? detail(box, ctx) : list(box, ctx); }

async function list(box, { info, query, go }) {
  const r = await api(`/api/admin/orders?${query}`), v = (k) => esc(query.get(k) ?? '');
  const url = (page) => { const u = new URLSearchParams(query); u.set('page', page); return `/admin/don-hang?${u}`; };
  box.innerHTML = `<h1>Đơn hàng</h1><form class="tools" id="f"><label>Mã đơn hoặc SĐT<input class="input" name="q" value="${v('q')}"></label><label>Trạng thái<select class="input" name="status"><option value="">Tất cả</option>${Object.entries(info.statuses).map(([k, t]) => `<option value="${k}"${query.get('status') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <label>Từ ngày<input class="input" type="date" name="from" value="${v('from')}"></label><label>Đến ngày<input class="input" type="date" name="to" value="${v('to')}"></label><button class="btn sm">Lọc</button></form><p>${r.total} đơn</p>
  ${r.items.length ? `<div class="scroll"><table><thead><tr><th>Mã đơn</th><th>Khách</th><th>Giao tới</th><th class="num">Tổng tiền</th><th>Trạng thái</th></tr></thead><tbody>${r.items.map((o) => `<tr><td><a href="/admin/don-hang/${o.code}">${o.code}</a><br><span class="small muted">${when(o.created_at)}</span></td><td>${esc(o.full_name)}<br><a class="small" href="tel:${o.phone}">${o.phone}</a></td><td>${esc(o.ward)}, ${esc(o.province)}</td><td class="num">${money(o.total)}</td><td>${tag(o.status, info)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">Không có đơn nào khớp.</p>'}
  ${r.pages > 1 ? `<nav class="pager">${Array.from({ length: r.pages }, (_, i) => `<a class="btn alt sm" href="${esc(url(i + 1))}"${r.page === i + 1 ? ' aria-current="page"' : ''}>${i + 1}</a>`).join('')}</nav>` : ''}`;
  $('#f').onsubmit = (e) => { e.preventDefault(); const u = new URLSearchParams([...new FormData(e.target)].filter(([, x]) => x)); go(`/admin/don-hang${u.size ? `?${u}` : ''}`); };
}

async function detail(box, { id, info }) {
  const draw = (o) => {
    const next = info.next[o.status], where = [o.address, o.ward, o.province].map(esc).join(', ');
    const rows = o.items.map((i) => `<tr><td>${esc(i.product_name)}${i.size === 'Freesize' ? '' : `<br><span class="small">Size ${esc(i.size)}</span>`}</td><td class="num">${i.quantity}</td><td class="num">${money(i.unit_price)}</td><td class="num">${money(i.unit_price * i.quantity)}</td></tr>`).join('');
    const table = `<div class="scroll"><table><thead><tr><th>Sản phẩm</th><th class="num">SL</th><th class="num">Giá</th><th class="num">Tiền</th></tr></thead><tbody>${rows}<tr><td colspan="3">Phí giao hàng</td><td class="num">${o.shipping_fee ? money(o.shipping_fee) : 'Miễn phí'}</td></tr></tbody></table></div>`;
    box.innerHTML = `<p><a href="/admin/don-hang">← Đơn hàng</a></p><div class="row between"><h1>${o.code} ${tag(o.status, info)}</h1><button class="btn alt sm" id="print">In phiếu giao hàng</button></div><div class="cols"><section><h2>Sản phẩm</h2>${table}<p class="row between" style="font-size:21px;font-weight:800;margin-top:12px"><span>Thu khi giao</span><span class="price">${money(o.total)}</span></p></section>
      <section><h2>Người nhận</h2><p><b>${esc(o.full_name)}</b><br><a href="tel:${o.phone}">${o.phone}</a><br>${where}</p>${o.note ? `<p class="note">Ghi chú: ${esc(o.note)}</p>` : ''}
      ${next.length ? `<h2>Cập nhật đơn</h2><form id="f"><label class="field"><span>Ghi chú (không bắt buộc)</span><input name="note" maxlength="300"></label><div class="row">${next.map((s) => `<button class="btn${s === 'da-huy' ? ' alt' : ''}" type="submit" value="${s}">${s === 'da-huy' ? 'Hủy đơn' : `Chuyển sang: ${info.statuses[s]}`}</button>`).join('')}</div></form>` : ''}
      <h2 style="margin-top:28px">Lịch sử</h2><ul>${o.history.map((h) => `<li>${when(h.created_at)}: <b>${h.status_label}</b>${h.note ? `, ${esc(h.note)}` : ''}</li>`).join('')}</ul></section></div>`;
    $('.slip').innerHTML = `<h1>Bình Sport · Phiếu giao hàng</h1><p>Mã đơn: <b>${o.code}</b> · ${when(o.created_at)}</p><p><b>${esc(o.full_name)}</b> · ${o.phone}<br>${where}${o.note ? `<br>Ghi chú: ${esc(o.note)}` : ''}</p>${table}<p class="cod">Thu hộ (COD): ${money(o.total)}</p><p>Khách được đồng kiểm trước khi trả tiền.</p>`;
    $('#print').onclick = () => print();
    const f = $('#f'); let to = ''; if (!f) return;
    $$('button', f).forEach((b) => b.addEventListener('click', () => { to = b.value; }));
    onSubmit(f, async (d) => {
      if (to === 'da-huy' && !confirm(`Hủy đơn ${o.code}? Hàng sẽ được cộng lại vào kho và đơn không mở lại được.`)) return;
      draw(await api(`/api/admin/orders/${o.code}/status`, { method: 'POST', body: { status: to || next[0], note: d.note } })); toast('Đã cập nhật đơn');
    });
  };
  draw(await api(`/api/admin/orders/${encodeURIComponent(id)}`));
}
