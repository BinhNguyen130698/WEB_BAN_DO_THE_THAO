import { me } from '../layout.js';
import { $, api, asset, boot, esc, money } from '../api.js';
import * as cart from '../cart.js';

await me; // chờ phiên đăng nhập, nếu không giỏ hàng của khách đã đăng nhập bị từ chối
const main = $('#main'); let seq = 0;
async function draw() {
  const my = ++seq, items = cart.read();
  if (!items.length) { main.innerHTML = '<div class="wrap empty"><h1>Giỏ hàng đang trống</h1><p>Chọn vài món cho buổi tập tới nhé.</p><a class="btn" href="danh-muc.html">Xem sản phẩm</a></div>'; return; }
  let q; try { q = await api('/api/cart/quote', { method: 'POST', body: { items } }); } catch (e) { main.innerHTML = `<div class="wrap page"><h1>Giỏ hàng</h1><p class="note bad">${esc(e.message)}</p></div>`; return; }
  if (my !== seq) return;
  const bad = q.items.some((i) => i.missing || i.quantity > i.stock), focus = document.activeElement?.id;
  main.innerHTML = `<div class="wrap page"><h1>Giỏ hàng</h1><div class="cart"><div>${q.items.map((i) => (i.missing ? `<div class="line"><div></div><div><b>Sản phẩm này đã ngừng bán</b></div><button class="link" data-del="${i.variant_id}">Xóa</button></div>` : `
    <div class="line"><a class="pic" href="san-pham.html?sp=${i.slug}" tabindex="-1"><img src="${asset(i.thumb_path)}" alt=""></a>
      <div><h3><a href="san-pham.html?sp=${i.slug}">${esc(i.name)}</a></h3><div class="row">
        ${i.sizes.length > 1 ? `<label><span class="vh">Size của ${esc(i.name)}</span><select id="s${i.variant_id}" data-size="${i.variant_id}">${i.sizes.map((s) => `<option value="${s.id}"${s.id === i.variant_id ? ' selected' : ''}${s.stock <= 0 && s.id !== i.variant_id ? ' disabled' : ''}>Size ${esc(s.size)}</option>`).join('')}</select></label>` : ''}
        <div class="qty"><button id="l${i.variant_id}" data-q="${i.variant_id}" data-n="${i.quantity - 1}"${i.quantity <= 1 ? ' disabled' : ''} aria-label="Bớt một">−</button><input value="${i.quantity}" readonly tabindex="-1" aria-label="Số lượng ${esc(i.name)}"><button id="m${i.variant_id}" data-q="${i.variant_id}" data-n="${i.quantity + 1}"${i.quantity >= Math.min(cart.MAX, i.stock) ? ' disabled' : ''} aria-label="Thêm một">+</button></div></div>
        ${i.quantity > i.stock ? `<p class="err" style="margin:8px 0 0">${i.stock > 0 ? `Chỉ còn ${i.stock} cái. <button class="link" data-q="${i.variant_id}" data-n="${i.stock}">Đổi thành ${i.stock}</button>` : 'Size này đã hết hàng, bạn chọn size khác hoặc xóa nhé.'}</p>` : ''}</div>
      <div class="end"><div class="price">${money(i.unit_price * i.quantity)}</div><button class="link" data-del="${i.variant_id}" aria-label="Xóa ${esc(i.name)}">Xóa</button></div></div>`)).join('')}</div>
    <aside class="card pad sum"><h2>Tạm tính</h2><div class="t"><span>Tiền hàng</span><b>${money(q.subtotal)}</b></div><p class="small muted">Miễn phí giao nội thành ${esc(boot.free_ship_province)}, nơi khác ${money(boot.shipping_fee)}. Phí được tính khi bạn nhập địa chỉ.</p>
      ${bad ? '<p class="err">Có món cần chỉnh lại trước khi đặt hàng.</p><button class="btn wide" disabled>Đặt hàng</button>' : '<a class="btn wide" href="dat-hang.html">Đặt hàng</a>'}<p style="margin:14px 0 0"><a href="danh-muc.html">Mua thêm</a></p></aside></div></div>`;
  if (focus) document.getElementById(focus)?.focus();
}
main.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b?.dataset.del) cart.remove(Number(b.dataset.del)); else if (b?.dataset.q) cart.setQty(Number(b.dataset.q), Number(b.dataset.n)); });
main.addEventListener('change', (e) => { if (e.target.dataset.size) cart.swap(Number(e.target.dataset.size), Number(e.target.value)); });
addEventListener('cart', draw); addEventListener('storage', draw); draw();
