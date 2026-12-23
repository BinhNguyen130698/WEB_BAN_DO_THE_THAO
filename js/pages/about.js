import '../layout.js';
import { $, api, asset, esc, rich } from '../api.js';

const p = await api('/api/pages/ve-chung-toi').catch(() => null), { items } = await api('/api/products?featured=1&limit=6').catch(() => ({ items: [] })), m = items.find((x) => x.category === 'balo') ?? items[0];
$('#main').innerHTML = `<div class="wrap page"><h1>${esc(p?.title ?? 'Về chúng tôi')}</h1><div class="about"><div class="prose">${p ? rich(p.content) : '<p>Chưa tải được nội dung. Bạn tải lại trang nhé.</p>'}<p style="margin-top:28px"><a class="btn" href="danh-muc.html">Khám phá sản phẩm</a></p></div>
  ${m ? `<div class="stage"><div class="view3d" id="v"><img src="${asset(m.thumb_path)}" alt="${esc(m.name)}"></div></div>` : ''}</div></div>`;
if (m) import('../viewer3d.js').then((x) => x.mount($('#v'), asset(m.model_path), { zoom: false })).catch(() => {});
