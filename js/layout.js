// Đầu trang và chân trang dùng chung cho mọi trang khách hàng
import { $, $$, api, asset, boot, esc, money } from './api.js';
import * as cart from './cart.js';

const I = {
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>', search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>', user: '<circle cx="12" cy="8" r="4.2"/><path d="M4 21c.6-4.4 3.8-6.6 8-6.6s7.400 2.200 8 6.600"/>',
  cart: '<path d="M2.500 4h3l2.300 11.200h10.800L21 7.500H6.400"/><circle cx="9.200" cy="19.500" r="1.400"/><circle cx="17" cy="19.500" r="1.400"/>',
  phone: '<path d="M5 3.500h4l1.700 4.600-2.300 1.700a12.500 12.500 0 0 0 5.800 5.800l1.700-2.300 4.600 1.700v4a1.700 1.700 0 0 1-1.900 1.700C10.700 20 4 13.300 3.300 5.400A1.700 1.700 0 0 1 5 3.500Z"/>', grid: '<rect x="3.500" y="3.500" width="7" height="7" rx="1.500"/><rect x="13.500" y="3.500" width="7" height="7" rx="1.500"/><rect x="3.500" y="13.500" width="7" height="7" rx="1.500"/><rect x="13.500" y="13.500" width="7" height="7" rx="1.500"/>',
};
export const icon = (n) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const tel = boot.hotline?.replace(/\D/g, ''), here = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '');
const cur = (p) => (p === `${here}.html` || (p === 'danh-muc.html' && here === 'san-pham') ? ' aria-current="page"' : '');
const MENU = [['index.html', 'Trang chủ'], ['ve-chung-toi.html', 'Về chúng tôi'], ['danh-muc.html', 'Sản phẩm'], ['chinh-sach.html', 'Chính sách bán hàng']];

$('#header').innerHTML = `
  ${boot.announcement ? `<div class="announce">${esc(boot.announcement)}</div>` : ''}
  <div class="wrap top">
    <button class="menu-btn" aria-label="Mở menu" aria-expanded="false" aria-controls="nav">${icon('menu')}</button>
    <a class="logo" href="index.html"><img src="assets/images/logo.png" width="710" height="108" alt="${esc(boot.shop_name)}, về trang chủ"></a>
    <div class="search" role="search"><form action="danh-muc.html"><label class="vh" for="q">Tìm tên sản phẩm</label>
      <input id="q" name="q" type="search" placeholder="Tìm tên sản phẩm…" autocomplete="off" maxlength="80" value="${esc(new URLSearchParams(location.search).get('q') ?? '')}">
      <button type="submit" aria-label="Tìm kiếm">${icon('search')}</button></form><div class="suggest" hidden></div></div>
    ${tel ? `<a class="hot" href="tel:${tel}" aria-label="Gọi hotline ${esc(boot.hotline)}">${icon('phone')}<span><small>Hotline</small><b>${esc(boot.hotline)}</b></span></a>` : ''}
    <a class="act" href="tai-khoan.html" aria-label="Tài khoản">${icon('user')}<span class="nm" id="user-name">Tài khoản</span></a>
    <a class="act" href="gio-hang.html" aria-label="Giỏ hàng">${icon('cart')}<span class="badge" data-count></span></a>
  </div>
  <nav class="nav" id="nav" aria-label="Menu chính"><ul>${MENU.map(([u, t]) => (u !== 'danh-muc.html' ? `<li><a href="${u}"${cur(u)}>${t}</a></li>` : `<li class="has-sub"><a href="${u}"${cur(u)}>${t} ▾</a><ul class="sub">
      <li><ul>${boot.categories.map((c) => `<li><a href="danh-muc.html?category=${c.slug}">${esc(c.name)}</a></li>`).join('')}</ul></li>
      <li><ul>${Object.entries(boot.genders).map(([k, v]) => `<li><a href="danh-muc.html?gender=${k}">${v}</a></li>`).join('')}</ul></li></ul></li>`)).join('')}</ul></nav>`;

const contact = [
  boot.address && `<li>${esc(boot.address)}</li>`, tel && `<li>Hotline: <a href="tel:${tel}"><b>${esc(boot.hotline)}</b></a></li>`,
  boot.zalo && `<li><a href="https://zalo.me/${boot.zalo.replace(/\D/g, '')}" target="_blank" rel="noopener">Nhắn Zalo</a></li>`, boot.facebook && `<li><a href="${esc(boot.facebook)}" target="_blank" rel="noopener">Facebook</a></li>`,
  boot.email && `<li><a href="mailto:${esc(boot.email)}">${esc(boot.email)}</a></li>`, boot.opening_hours && `<li>Giờ hỗ trợ: ${esc(boot.opening_hours)}</li>`,
].filter(Boolean).join('');
const vid = boot.youtube_video_id;
$('#footer').innerHTML = `<div class="wrap foot">
  <section><h2>${esc(boot.shop_name)}</h2><ul>${contact}</ul></section>
  ${boot.map_embed_url ? `<section><h2>Bản đồ cửa hàng</h2><div class="media"><iframe src="${esc(boot.map_embed_url)}" loading="lazy" title="Bản đồ cửa hàng ${esc(boot.shop_name)}" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>
    <a href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(boot.address)}" target="_blank" rel="noopener">Chỉ đường</a></section>` : ''}
  ${vid || boot.youtube_channel_url ? `<section><h2>Bình Sport trên YouTube</h2>${vid ? `<div class="media"><button id="play" aria-label="Phát video giới thiệu"><img src="https://i.ytimg.com/vi/${esc(vid)}/hqdefault.jpg" alt="" loading="lazy"><span class="play">▶</span></button></div>` : ''}
    ${boot.youtube_channel_url ? `<a href="${esc(boot.youtube_channel_url)}" target="_blank" rel="noopener">Xem kênh YouTube</a>` : ''}</section>` : ''}
  </div><div class="wrap copy"><span>© ${new Date().getFullYear()} ${esc(boot.shop_name)} – ${esc(boot.slogan)}</span><nav aria-label="Liên kết nhanh">${[...MENU, ['tra-cuu-don.html', 'Tra cứu đơn']].map(([u, t]) => `<a href="${u}">${t}</a>`).join('')}</nav></div>`;
$('#play')?.addEventListener('click', (e) => { e.currentTarget.parentElement.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${esc(vid)}?autoplay=1" title="Video giới thiệu" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`; });

document.body.insertAdjacentHTML('beforeend', `<nav class="bottom" aria-label="Truy cập nhanh"><a href="danh-muc.html">${icon('grid')}Danh mục</a><a href="gio-hang.html">${icon('cart')}Giỏ hàng<span class="badge" data-count></span></a><a href="tai-khoan.html">${icon('user')}Tài khoản</a></nav>`);
const showCount = () => $$('[data-count]').forEach((b) => { const n = cart.count(); b.textContent = n > 99 ? '99+' : n; b.hidden = !n; });
showCount(); addEventListener('cart', showCount); addEventListener('storage', showCount);

const header = $('#header');
addEventListener('scroll', () => { if (scrollY > 160) header.classList.add('stuck'); else if (scrollY < 40) header.classList.remove('stuck'); }, { passive: true });

/** Ngăn kéo cho điện thoại: đóng bằng nền tối hoặc phím Esc */
export function drawer(panel, button) {
  const close = () => { panel.classList.remove('open'); $('.drawer-bg')?.remove(); button.setAttribute('aria-expanded', 'false'); document.removeEventListener('keydown', key); button.focus(); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  button.addEventListener('click', () => {
    if (panel.classList.contains('open')) return close();
    panel.classList.add('open'); button.setAttribute('aria-expanded', 'true');
    const bg = Object.assign(document.createElement('div'), { className: 'drawer-bg' }); bg.onclick = close; panel.before(bg);
    document.addEventListener('keydown', key); $('a, input, button', panel)?.focus();
  });
  return close;
}
drawer($('#nav'), $('.menu-btn'));

// Gợi ý khi gõ từ 2 ký tự
const q = $('#q'), box = $('.suggest'); let timer, seq = 0, on = -1;
const hide = () => { box.hidden = true; on = -1; };
q.addEventListener('input', () => {
  clearTimeout(timer); const text = q.value.trim(), my = ++seq;
  if (text.length < 2) return hide();
  timer = setTimeout(async () => {
    const r = await api(`/api/products?limit=6&q=${encodeURIComponent(text)}`).catch(() => null);
    if (!r || my !== seq) return;
    box.innerHTML = r.items.length ? r.items.map((p) => `<a href="san-pham.html?sp=${p.slug}"><img src="${asset(p.thumb_path)}" alt=""><span>${esc(p.name)}</span><span class="price">${money(p.sale_price ?? p.price)}</span></a>`).join('') : '<p>Không có sản phẩm nào khớp tên này.</p>';
    box.hidden = false; on = -1;
  }, 180);
});
q.addEventListener('keydown', (e) => {
  const links = $$('a', box);
  if (e.key === 'Escape') return hide();
  if (box.hidden || !links.length || !['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return;
  if (e.key === 'Enter') { if (on >= 0) { e.preventDefault(); location.href = links[on].href; } return; }
  e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length; links.forEach((l, i) => l.classList.toggle('on', i === on));
});
document.addEventListener('click', (e) => { if (!e.target.closest('.search')) hide(); });
$('.search').addEventListener('focusout', (e) => { if (e.relatedTarget && !e.relatedTarget.closest('.search')) hide(); });

/** Khách đang đăng nhập (hoặc null) */
export const me = api('/api/me').then((r) => { if (r.user) $('#user-name').textContent = r.user.full_name.split(' ').at(-1); return r.user; }).catch(() => null);

export const card = (p) => `<a class="product" data-cat="${p.category}" href="san-pham.html?sp=${p.slug}"><div class="pic"><img src="${asset(p.thumb_path)}" alt="" loading="lazy" width="560" height="500"></div>
  ${p.stock <= 0 ? '<span class="tag flag out">Hết hàng</span>' : p.sale_price ? `<span class="tag flag">Giảm ${Math.round((1 - p.sale_price / p.price) * 100)}%</span>` : ''}
  <div class="txt"><span class="meta">${p.sports.map((s) => boot.sports[s]).join(', ')} · ${boot.genders[p.gender]}</span><h3>${esc(p.name)}</h3><span class="price">${money(p.sale_price ?? p.price)}${p.sale_price ? ` <s class="old">${money(p.price)}</s>` : ''}</span></div></a>`;
