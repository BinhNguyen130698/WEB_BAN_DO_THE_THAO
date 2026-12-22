import '../layout.js';
import { $, $$, api, esc, rich } from '../api.js';

const list = await api('/api/pages?group=chinh-sach').catch(() => []);
$('#main').innerHTML = `<div class="wrap page"><h1>Chính sách bán hàng</h1><div class="policy"><nav class="toc" aria-label="Mục lục">${list.map((p) => `<a href="#${p.slug}">${esc(p.title)}</a>`).join('')}</nav><div class="prose">${list.map((p) => `<section id="${p.slug}"><h2 style="margin-top:0">${esc(p.title)}</h2>${rich(p.content)}</section>`).join('') || '<p>Chưa tải được nội dung. Bạn tải lại trang nhé.</p>'}</div></div></div>`;
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) $$('.toc a').forEach((a) => a.classList.toggle('on', a.hash === `#${e.target.id}`)); }), { rootMargin: '-25% 0px -65%' });
$$('.policy section').forEach((s) => io.observe(s));
