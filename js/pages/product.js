import { card } from '../layout.js';
import { $, $$, api, asset, boot, esc, money, toast } from '../api.js';
import * as cart from '../cart.js';

const main = $('#main'), slug = new URLSearchParams(location.search).get('sp') ?? '';
const p = await api(`/api/products/${encodeURIComponent(slug)}`).catch((e) => { main.innerHTML = `<div class="wrap empty"><h1>Chưa mở được sản phẩm</h1><p>${esc(e.message)}</p><a class="btn" href="danh-muc.html">Xem sản phẩm khác</a></div>`; });
if (p) { document.title = `${p.name} | ${boot.shop_name}`; show(); }

function guide() {
  if (p.category === 'balo') return '';
  const shoes = ['giay', 'dep'].includes(p.category), rows = boot[shoes ? 'size_guide_shoes' : p.gender === 'nu' ? 'size_guide_women' : 'size_guide_men'];
  if (!rows?.length) return '';
  return `<details><summary>Hướng dẫn chọn size</summary><p>${shoes ? 'Đo chiều dài bàn chân từ gót tới đầu ngón dài nhất rồi chọn size tương ứng.' : 'Nếu chiều cao và cân nặng rơi vào hai size khác nhau, hãy chọn size lớn hơn.'}</p><div class="scroll"><table><thead><tr>${rows[0].map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
function show() {
  const single = p.variants.length === 1, sold = !p.variants.some((v) => v.stock > 0), now = p.sale_price ?? p.price;
  const spec = [['Màu sắc', p.color_name], ['Chất liệu', p.material], ['Dung tích', p.capacity], ['Môn', p.sports.map((s) => boot.sports[s]).join(', ')], ['Đối tượng', boot.genders[p.gender]], ['Mã', p.code]].filter(([, v]) => v);
  main.innerHTML = `<div class="wrap page"><p class="small"><a href="danh-muc.html">Sản phẩm</a> / <a href="danh-muc.html?category=${p.category}">${esc(p.category_name)}</a></p><div class="detail">
  <div class="card viewer" data-cat="${p.category}"><div class="box"><div class="view3d" id="v"><img src="${asset(p.thumb_path)}" alt="${esc(p.name)}"></div></div><div class="bar" id="bar" hidden><button class="btn alt sm" id="spin">Dừng xoay</button><button class="btn alt sm" id="in" aria-label="Phóng to">+</button><button class="btn alt sm" id="outz" aria-label="Thu nhỏ">−</button><button class="btn alt sm" id="reset">Góc ban đầu</button></div></div>
  <div><h1>${esc(p.name)}</h1><p class="price">${money(now)}${p.sale_price ? ` <s class="old">${money(p.price)}</s>` : ''}</p><p>${esc(p.description)}</p>
    ${p.highlights ? `<ul class="ticks">${p.highlights.split(';').map((h) => { const t = h.trim(); return `<li>${esc(t[0].toUpperCase() + t.slice(1))}</li>`; }).join('')}</ul>` : ''}
    <form id="buy"><fieldset style="border:0;padding:0;margin:0 0 18px"${single ? ' hidden' : ''}><legend style="font-weight:700;padding:0;margin-bottom:6px">Chọn size</legend><div class="sizes">${p.variants.map((v) => `<label class="size"><input type="radio" name="size" value="${v.id}"${v.stock <= 0 ? ' disabled' : single ? ' checked' : ''}><span>${esc(v.size)}</span></label>`).join('')}</div></fieldset>
      <p id="left" class="small muted" role="status"></p>
      <div class="row" style="margin-bottom:18px"><div class="qty"><button type="button" id="less" aria-label="Bớt một">−</button><input id="qty" type="number" min="1" max="20" value="1" aria-label="Số lượng" inputmode="numeric"><button type="button" id="more" aria-label="Thêm một">+</button></div></div>
      <p class="err" id="err" role="alert" hidden></p>
      <div class="row">${sold ? '<button class="btn" disabled>Tạm hết hàng</button>' : '<button class="btn" value="now">Mua ngay</button><button class="btn alt" value="add">Thêm vào giỏ</button>'}</div></form>
    <div class="spec"><dl>${spec.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>
    ${guide()}${boot[`care_${p.category}`] ? `<details><summary>Bảo quản</summary><p>${esc(boot[`care_${p.category}`])}</p></details>` : ''}
    <details><summary>Giao hàng và đổi hàng</summary><p>Miễn phí giao nội thành ${esc(boot.free_ship_province)}, nơi khác ${money(boot.shipping_fee)} mỗi đơn. Bạn được đồng kiểm trước khi trả tiền. <a href="chinh-sach.html">Xem đầy đủ chính sách</a></p></details></div></div>
  ${p.related.length ? `<section class="section"><h2>Có thể bạn cũng thích</h2><div class="grid g4">${p.related.map(card).join('')}</div></section>` : ''}</div>`;

  const qty = $('#qty'), picked = () => p.variants.find((v) => v.id === Number($('[name=size]:checked')?.value)), cap = () => Math.min(cart.MAX, picked()?.stock ?? cart.MAX);
  const setQ = (n) => { qty.value = Math.max(1, Math.min(cap(), Math.trunc(n) || 1)); $('#less').disabled = qty.value <= 1; $('#more').disabled = Number(qty.value) >= cap(); };
  const pick = () => { const v = picked(); $('#left').textContent = v ? (v.stock <= 5 ? `Chỉ còn ${v.stock} cái` : 'Còn hàng') : ''; $('#err').hidden = true; setQ(Number(qty.value)); };
  $$('[name=size]').forEach((x) => { x.onchange = pick; }); pick();
  $('#less').onclick = () => setQ(Number(qty.value) - 1); $('#more').onclick = () => setQ(Number(qty.value) + 1); qty.onchange = () => setQ(Number(qty.value));
  $('#buy').onsubmit = (e) => {
    e.preventDefault(); const v = picked(); setQ(Number(qty.value));
    if (!v) { $('#err').textContent = 'Bạn chọn size trước nhé.'; $('#err').hidden = false; $('[name=size]:not(:disabled)')?.focus(); return; }
    cart.add(v.id, Number(qty.value));
    if (e.submitter?.value === 'now') location.href = 'dat-hang.html'; else toast('Đã thêm vào giỏ', ['Xem giỏ hàng', 'gio-hang.html']);
  };
  // Mẫu 3D tải sau; nếu máy không hỗ trợ thì giữ ảnh tĩnh
  if (p.model_path) import('../viewer3d.js').then((m) => m.mount($('#v'), asset(p.model_path))).then((v) => {
    $('#bar').hidden = false; const s = $('#spin'), label = () => { s.textContent = v.spinning() ? 'Dừng xoay' : 'Tự xoay'; }; label();
    s.onclick = () => { v.toggle(); label(); }; $('#in').onclick = v.zoomIn; $('#outz').onclick = v.zoomOut; $('#reset').onclick = v.reset;
  }).catch(() => {});
}
