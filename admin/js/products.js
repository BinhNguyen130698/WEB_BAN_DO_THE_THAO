import { $, $$, api, asset, esc, money, onSubmit, toast } from '../../js/api.js';

export default async function products(box, ctx) { return ctx.id ? edit(box, ctx) : list(box, ctx); }

async function list(box, { query, go }) {
  const q = query.get('q') ?? '', r = await api(`/api/admin/products?q=${encodeURIComponent(q)}`);
  box.innerHTML = `<div class="row between"><h1>Sản phẩm</h1><a class="btn sm" href="#/san-pham/moi">Thêm sản phẩm</a></div><form class="tools" id="f"><label>Tên hoặc mã<input class="input" name="q" value="${esc(q)}"></label><button class="btn alt sm">Tìm</button></form><p>${r.total} sản phẩm</p>
  <div class="scroll"><table><thead><tr><th></th><th>Tên</th><th>Mã</th><th class="num">Giá</th><th class="num">Tồn kho</th><th></th></tr></thead><tbody>${r.items.map((p) => `<tr class="${p.is_active ? '' : 'off'}"><td>${p.thumb_path ? `<img src="${asset(p.thumb_path)}" alt="" loading="lazy">` : ''}</td><td><a href="#/san-pham/${p.id}">${esc(p.name)}</a></td><td>${esc(p.code)}</td><td class="num">${money(p.sale_price ?? p.price)}${p.sale_price ? `<br><s class="small muted">${money(p.price)}</s>` : ''}</td><td class="num">${p.stock}</td><td>${p.is_active ? '' : '<span class="tag">Đang ẩn</span>'} ${p.is_featured ? '<span class="tag">Nổi bật</span>' : ''}</td></tr>`).join('')}</tbody></table></div>`;
  $('#f').onsubmit = (e) => { e.preventDefault(); const v = e.target.q.value.trim(); go(`#/san-pham${v ? `?q=${encodeURIComponent(v)}` : ''}`); };
}

const CATS = { giay: 'Giày thể thao', dep: 'Dép thể thao', balo: 'Balo thể thao', quan: 'Quần thể thao', ao: 'Áo thể thao' };
async function edit(box, { id, info, go }) {
  const isNew = id === 'moi', p = isNew ? { sports: [], is_active: 1, gender: 'unisex', category: 'giay', variants: [] } : await api(`/api/admin/products/${encodeURIComponent(id)}`);
  const inp = (n, label, extra = '', hint = '') => `<label class="field"><span>${label}</span><input name="${n}" value="${esc(p[n])}" ${extra}>${hint ? `<small>${hint}</small>` : ''}</label>`, sel = (n, label, map) => `<label class="field"><span>${label}</span><select name="${n}">${Object.entries(map).map(([k, t]) => `<option value="${k}"${p[n] === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const fresh = () => (p.model_path.startsWith('data:') ? p.model_path : `${asset(p.model_path)}?${Date.now()}`); let viewer;
  box.innerHTML = `<p><a href="#/san-pham">← Sản phẩm</a></p><h1>${isNew ? 'Thêm sản phẩm' : esc(p.name)}</h1><div class="cols"><form id="f">${inp('name', 'Tên sản phẩm', 'maxlength="120"')}<div class="two">${inp('code', 'Mã', 'maxlength="20"')}${sel('category', 'Danh mục', CATS)}${inp('price', 'Giá bán (đ)', 'type="number" min="1000" step="1000"')}${inp('sale_price', 'Giá khuyến mãi (đ)', 'type="number" min="1000" step="1000"', 'Để trống nếu không giảm giá')}${sel('gender', 'Đối tượng', info.genders)}${inp('color_name', 'Màu sắc', 'maxlength="80"')}</div>
    <fieldset name="sports"><legend>Môn thể thao</legend><div class="checks">${Object.entries(info.sports).map(([k, t]) => `<label><input type="checkbox" name="sport" value="${k}"${p.sports.includes(k) ? ' checked' : ''}>${t}</label>`).join('')}</div></fieldset>
    <label class="field"><span>Mô tả ngắn</span><textarea name="description" maxlength="1000">${esc(p.description)}</textarea></label>${inp('highlights', 'Điểm nổi bật', 'maxlength="500"', 'Ngăn cách các ý bằng dấu chấm phẩy')}<div class="two">${inp('material', 'Chất liệu', 'maxlength="200"')}${inp('capacity', 'Dung tích (balo)', 'maxlength="20"')}</div>
    <div class="checks" style="margin-bottom:18px"><label><input type="checkbox" name="is_active"${p.is_active ? ' checked' : ''}>Hiện trên web</label><label><input type="checkbox" name="is_featured"${p.is_featured ? ' checked' : ''}>Nổi bật ở trang chủ</label></div><button class="btn" type="submit">${isNew ? 'Tạo sản phẩm' : 'Lưu thông tin'}</button></form>
  ${isNew ? '<p class="note">Tạo xong, bạn thêm size, mẫu 3D và ảnh ở bước tiếp theo.</p>' : `<div><section style="margin-bottom:34px"><h2>Size và tồn kho</h2><form id="v"><table class="vars" style="width:auto"><thead><tr><th>Size</th><th>Tồn kho</th><th>Đang bán</th></tr></thead><tbody></tbody></table><p><button type="button" class="link" id="addv">Thêm size</button></p><button class="btn alt" type="submit">Lưu size</button></form></section>
    <section><h2>Mẫu 3D và ảnh</h2><div class="card preview3d"><div class="view3d" id="view">${p.thumb_path ? `<img src="${asset(p.thumb_path)}" alt="">` : ''}</div></div><label class="field"><span>Tải mẫu 3D (.glb, tối đa 5 MB)</span><input type="file" id="glb" accept=".glb"></label><label class="field"><span>Tải ảnh đại diện (.png, tối đa 1 MB)</span><input type="file" id="png" accept="image/png"></label><p class="err" id="fe" role="alert" hidden></p><button class="btn alt sm" id="shot"${p.model_path ? '' : ' disabled'}>Chụp ảnh từ mẫu 3D</button> <a class="small" href="../san-pham.html?sp=${p.slug}" target="_blank" style="margin-left:12px">Xem trên web</a></section></div>`}</div>`;
  onSubmit($('#f'), async (d, f) => {
    const r = await api(`/api/admin/products${isNew ? '' : `/${p.id}`}`, { method: isNew ? 'POST' : 'PUT', body: { ...d, sports: $$('[name=sport]:checked', f).map((x) => x.value), is_active: f.is_active.checked, is_featured: f.is_featured.checked } });
    toast('Đã lưu sản phẩm'); if (isNew) go(`#/san-pham/${r.id}`); else $('h1', box).textContent = r.name;
  });
  if (isNew) return;
  const tb = $('#v tbody'), row = (v = { size: '', stock: 0, is_active: 1 }) => tb.insertAdjacentHTML('beforeend', `<tr><td><input type="text" data-size value="${esc(v.size)}" maxlength="20" aria-label="Size"${v.id ? ' readonly' : ''}></td><td><input type="number" data-stock min="0" value="${v.stock}" aria-label="Tồn kho"></td><td><input type="checkbox" data-on aria-label="Đang bán"${v.is_active ? ' checked' : ''}></td></tr>`);
  p.variants.forEach(row); if (!p.variants.length) row(); $('#addv').onclick = () => { row(); $('tr:last-child [data-size]', tb).focus(); };
  onSubmit($('#v'), async () => {
    const variants = $$('tr', tb).map((r) => ({ size: $('[data-size]', r).value.trim(), stock: $('[data-stock]', r).value, is_active: $('[data-on]', r).checked })).filter((v) => v.size);
    const r = await api(`/api/admin/products/${p.id}/variants`, { method: 'PUT', body: { variants } }); tb.innerHTML = ''; r.variants.forEach(row); toast('Đã lưu size và tồn kho');
  });
  const three = () => import('../../js/viewer3d.js'), fail = (m) => { $('#fe').textContent = m; $('#fe').hidden = !m; };
  const view = async () => { if (!p.model_path) return; const m = await three(), v = await m.mount($('#view'), fresh()); if (box.isConnected) { viewer?.destroy(); viewer = v; } else v.destroy(); };
  view().catch(() => {});
  const send = (kind, file) => api(`/api/admin/products/${p.id}/${kind}`, { method: 'PUT', raw: file });
  $('#glb').onchange = async (e) => { fail(''); try { Object.assign(p, await send('model', e.target.files[0])); await view(); $('#shot').disabled = false; toast('Đã tải mẫu 3D'); } catch (x) { fail(x.message); } };
  $('#png').onchange = async (e) => { fail(''); try { Object.assign(p, await send('thumb', e.target.files[0])); toast('Đã thay ảnh đại diện'); } catch (x) { fail(x.message); } };
  $('#shot').onclick = async (e) => { fail(''); e.target.disabled = true; try { await send('thumb', await (await three()).snapshot(fresh())); toast('Đã chụp và lưu ảnh đại diện'); } catch (x) { fail(x.message); } e.target.disabled = false; };
  return () => viewer?.destroy();
}
