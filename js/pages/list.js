import { card, drawer } from '../layout.js';
import { $, $$, api, boot, esc } from '../api.js';

const SHOE = Array.from({ length: 10 }, (_, i) => String(35 + i)), WEAR = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
const PRICES = [['', 'Tất cả'], ['0-299999', 'Dưới 300.000đ'], ['300000-600000', '300.000đ – 600.000đ'], ['600001-', 'Trên 600.000đ']];
const SORT = [['', 'Theo danh mục'], ['moi', 'Mới nhất'], ['ban-chay', 'Bán chạy'], ['gia-tang', 'Giá tăng dần'], ['gia-giam', 'Giá giảm dần']];
const boxes = (name, entries) => entries.map(([k, v]) => `<label><input type="checkbox" name="${name}" value="${k}">${esc(v)}</label>`).join('');

$('#main').innerHTML = `<div class="wrap page"><h1 id="t">Sản phẩm</h1><p id="d" class="muted"></p><div class="shop">
  <form class="filters" id="f" aria-label="Bộ lọc">
    <fieldset><legend>Danh mục</legend>${boxes('category', boot.categories.map((c) => [c.slug, c.name]))}</fieldset>
    <fieldset><legend>Đối tượng</legend>${boxes('gender', Object.entries(boot.genders))}<small class="muted">Nam và Nữ gồm cả hàng Unisex</small></fieldset>
    <fieldset><legend>Môn thể thao</legend>${boxes('sport', Object.entries(boot.sports))}</fieldset>
    <fieldset><legend>Khoảng giá</legend>${PRICES.map(([k, v]) => `<label><input type="radio" name="price" value="${k}">${v}</label>`).join('')}</fieldset>
    <fieldset><legend>Size còn hàng</legend><div class="sizes">${[...SHOE, ...WEAR].map((s) => `<label class="size"><input type="checkbox" name="size" value="${s}"><span>${s}</span></label>`).join('')}</div></fieldset>
    <button type="button" class="btn alt sm wide" id="clear">Xóa bộ lọc</button>
  </form>
  <div><div class="row between" style="margin-bottom:18px"><b id="n" role="status"></b><div class="row"><button class="btn alt sm filter-btn" aria-expanded="false" aria-controls="f">Lọc</button>
    <label class="row"><span class="small">Sắp xếp</span><select class="input" id="s" style="width:auto">${SORT.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label></div></div>
    <div id="out"></div><nav class="pager" id="pg" aria-label="Phân trang"></nav></div></div></div>`;

const f = $('#f'), sort = $('#s'); let seq = 0;
const MULTI = ['category', 'gender', 'sport', 'size'];
drawer(f, $('.filter-btn'));

function fill() {
  const u = new URLSearchParams(location.search);
  for (const n of MULTI) { const v = (u.get(n) ?? '').split(','); $$(`[name=${n}]`, f).forEach((x) => { x.checked = v.includes(x.value); }); }
  const pr = u.has('min') || u.has('max') ? `${u.get('min') || 0}-${u.get('max') ?? ''}` : '';
  $$('[name=price]', f).forEach((x) => { x.checked = x.value === pr; }); if (!$('[name=price]:checked', f)) $('[name=price]', f).checked = true;
  sort.value = u.get('sort') ?? ''; if (sort.selectedIndex < 0) sort.value = '';
}
function toUrl(page) {
  const u = new URLSearchParams(), q = new URLSearchParams(location.search).get('q'); if (q) u.set('q', q);
  for (const n of MULTI) { const v = $$(`[name=${n}]:checked`, f).map((x) => x.value); if (v.length) u.set(n, v.join(',')); }
  const [min, max] = ($('[name=price]:checked', f)?.value ?? '').split('-'); if (Number(min)) u.set('min', min); if (max) u.set('max', max);
  if (sort.value) u.set('sort', sort.value); if (page > 1) u.set('page', page);
  return `danh-muc.html${u.size ? `?${String(u).replaceAll('%2C', ',')}` : ''}`;
}
async function load() {
  const my = ++seq, u = new URLSearchParams(location.search), cats = (u.get('category') ?? '').split(',').filter(Boolean), one = cats.length === 1 && boot.categories.find((c) => c.slug === cats[0]);
  $('#t').textContent = u.get('q') ? `Kết quả cho “${u.get('q')}”` : one ? one.name : 'Sản phẩm'; $('#d').textContent = one && !u.get('q') ? one.description : '';
  let r; try { r = await api(`/api/products?${u}`); } catch (e) { $('#out').innerHTML = `<p class="note bad">${esc(e.message)}</p>`; return; }
  if (my !== seq) return;
  $('#n').textContent = `${r.total} sản phẩm`;
  $('#out').innerHTML = r.items.length ? `<div class="grid">${r.items.map(card).join('')}</div>` : '<div class="note"><b>Chưa có mẫu nào phù hợp.</b><br>Bạn thử bỏ bớt bộ lọc hoặc tìm bằng tên ngắn hơn, ví dụ “giày” hay “balo”.</div>';
  $('#pg').innerHTML = r.pages > 1 ? Array.from({ length: r.pages }, (_, i) => `<a class="btn alt sm" href="${esc(toUrl(i + 1))}" data-page="${i + 1}"${r.page === i + 1 ? ' aria-current="page"' : ''} aria-label="Trang ${i + 1}">${i + 1}</a>`).join('') : '';
}
const go = (page = 1) => { history.pushState(null, '', toUrl(page)); load(); };
f.addEventListener('change', () => go()); f.addEventListener('submit', (e) => e.preventDefault()); sort.addEventListener('change', () => go());
$('#clear').onclick = () => { $$('input[type=checkbox]', f).forEach((x) => { x.checked = false; }); $('[name=price]', f).checked = true; go(); };
$('#pg').addEventListener('click', (e) => { const a = e.target.closest('[data-page]'); if (!a || e.ctrlKey || e.metaKey) return; e.preventDefault(); go(Number(a.dataset.page)); scrollTo({ top: 0 }); });
addEventListener('popstate', () => { fill(); load(); });
fill(); load();
