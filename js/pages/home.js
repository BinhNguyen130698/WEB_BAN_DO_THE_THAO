import { card } from '../layout.js';
import { $, api, asset, boot, esc, money } from '../api.js';

const { items: hot } = await api('/api/products?featured=1&limit=6');
const star = hot.find((p) => p.category === 'giay') ?? hot[0] ?? (await api('/api/products?limit=1')).items[0];
const faces = await Promise.all(boot.categories.map((c) => api(`/api/products?limit=2&category=${c.slug}`).then((r) => r.items[1] ?? r.items[0])));

$('#main').innerHTML = `
<section class="hero"><div class="wrap">
  <div><h1>Năng động mỗi ngày</h1><p>${esc(boot.home_intro)}</p><div class="row"><a class="btn" href="danh-muc.html">Khám phá sản phẩm</a><a class="btn alt" href="tra-cuu-don.html">Tra cứu đơn</a></div></div>
  ${star ? `<div class="stage"><div class="view3d" id="v"><img src="${asset(star.thumb_path)}" alt="${esc(star.name)}"></div><a class="btn alt sm cap" href="san-pham.html?sp=${star.slug}">${esc(star.name)} · ${money(star.sale_price ?? star.price)}</a></div>` : ''}
</div></section>
<section class="promises" aria-label="Mua sắm yên tâm">${boot.home_promises.map(([t, d]) => `<div><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join('')}</section>
<section class="wrap section"><h2>Khám phá danh mục</h2><div class="cats">${boot.categories.map((c, i) => `<a class="cat" data-cat="${c.slug}" href="danh-muc.html?category=${c.slug}">${faces[i] ? `<img src="${asset(faces[i].thumb_path)}" alt="" loading="lazy">` : ''}<b>${esc(c.name)}</b><span class="small">${esc(c.description)}</span></a>`).join('')}</div></section>
${hot.length ? `<section class="wrap section"><div class="row between"><h2>Sản phẩm nổi bật</h2><a href="danh-muc.html">Xem tất cả sản phẩm</a></div><div class="grid g3">${hot.map(card).join('')}</div></section>` : ''}
<section class="wrap section"><h2>Chọn theo môn thể thao</h2><div class="chips">${Object.entries(boot.sports).map(([k, v]) => `<a class="chip" href="danh-muc.html?sport=${k}">${esc(v)}</a>`).join('')}</div></section>`;

if (star) import('../viewer3d.js').then((m) => m.mount($('#v'), asset(star.model_path), { zoom: false })).catch(() => {});
