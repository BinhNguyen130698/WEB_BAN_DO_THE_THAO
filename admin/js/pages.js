import { $, api, esc, onSubmit, rich, toast } from '/js/api.js';

export default async function pages(box, { id }) {
  const list = await api('/api/admin/pages'), p = list.find((x) => x.slug === id) ?? list[0], vars = await api('/api/settings/public');
  box.innerHTML = `<h1>Nội dung trang</h1><div class="cols" style="grid-template-columns:minmax(180px,240px) 1fr"><nav class="toc" style="position:static">${list.map((x) => `<a href="/admin/noi-dung/${x.slug}" class="${x === p ? 'on' : ''}">${esc(x.title)}</a>`).join('')}</nav>
    <div><form id="f"><label class="field"><span>Tiêu đề</span><input name="title" maxlength="120" value="${esc(p.title)}"></label><label class="field"><span>Nội dung</span><textarea class="big" name="content" maxlength="20000">${esc(p.content)}</textarea><small>**chữ đậm** · *chữ nghiêng* · dòng bắt đầu bằng "- " là danh sách · "## " là tiêu đề nhỏ · [chữ](/dia-chi) là liên kết. {{hotline}}, {{email}}, {{zalo}}, {{address}}, {{opening_hours}} tự lấy từ Cài đặt; chỗ nào trống thì ẩn cả dòng.</small></label><button class="btn" type="submit">Lưu nội dung</button></form><h2 style="margin-top:34px">Xem trước</h2><div class="prose preview" id="pv"></div></div></div>`;
  const t = $('[name=content]'), draw = () => { $('#pv').innerHTML = rich(t.value, vars); }; t.oninput = draw; draw();
  onSubmit($('#f'), async (d) => { await api(`/api/admin/pages/${p.slug}`, { method: 'PUT', body: d }); toast('Đã lưu nội dung'); });
}
