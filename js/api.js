// Gọi API, định dạng, thông báo: dùng chung cho cả trang khách và trang quản trị
export const ROOT = new URL('..', import.meta.url).href;
/** Máy chủ Node.js đánh dấu data-server vào trang; không có thì chạy SQLite ngay trong trình duyệt */
export const hasServer = document.documentElement.hasAttribute('data-server');
let csrf = '';
export const setCsrf = (t) => { csrf = t || ''; };
const local = hasServer ? null : import('./browser-db.js');

export async function api(path, { method = 'GET', body, raw } = {}) {
  let data;
  if (local) {
    try { data = await (await local).request(method, path, { body, raw, csrf }); } catch (e) {
      if (!e.status) { console.error(e); throw new Error('Không mở được dữ liệu của web. Bạn tải lại trang giúp mình nhé.'); }
      throw Object.assign(new Error(e.message), { status: e.status, data: { error: e.message, ...e.extra } });
    }
  } else {
    let res;
    try {
      res = await fetch(path, { method, headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(csrf ? { 'X-CSRF-Token': csrf } : {}) }, body: raw ?? (body ? JSON.stringify(body) : undefined) });
    } catch { throw new Error('Không kết nối được máy chủ. Bạn kiểm tra mạng rồi thử lại nhé.'); }
    data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Có lỗi xảy ra. Vui lòng thử lại.'), { status: res.status, data });
  }
  if (data?.csrf) csrf = data.csrf;
  return data;
}
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Đường dẫn ảnh, mẫu 3D trong database -> địa chỉ đầy đủ */
export const asset = (p) => esc(!p || /^(data:|https:)/.test(p) ? p : ROOT + p.replace(/^\//, ''));
export const money = (n) => `${Number(n).toLocaleString('vi-VN')}đ`;
/** Giờ trong database là UTC, hiển thị theo giờ Việt Nam */
export const when = (s) => new Date(`${s.replace(' ', 'T')}Z`).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
/** Cài đặt chung: hotline, danh mục, bảng size… */
export const boot = await api('/api/settings/public').catch((e) => { document.body.insertAdjacentHTML('afterbegin', `<p class="note bad" role="alert">${esc(e.message)}</p>`); throw e; });
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function toast(message, link) {
  $('.toast')?.remove();
  const t = Object.assign(document.createElement('div'), { className: 'toast', innerHTML: `<span>${esc(message)}</span>${link ? `<a href="${link[1]}">${esc(link[0])}</a>` : ''}` });
  t.setAttribute('role', 'status'); document.body.append(t); setTimeout(() => t.remove(), 4500);
}

/** Gắn xử lý gửi form: khóa nút khi đang gửi, hiện lỗi ngay dưới ô sai */
export function onSubmit(form, fn) {
  form.noValidate = true;
  form.addEventListener('input', (e) => { if (e.target.hasAttribute('aria-invalid')) { e.target.removeAttribute('aria-invalid'); if (e.target.nextElementSibling?.matches('.err')) e.target.nextElementSibling.remove(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter ?? $('[type=submit]', form);
    $$('.err', form).forEach((x) => x.remove()); $$('[aria-invalid]', form).forEach((x) => x.removeAttribute('aria-invalid'));
    btn.disabled = true;
    try { await fn(Object.fromEntries(new FormData(form)), form); } catch (err) {
      const input = err.target ?? (err.data?.field && form.elements[err.data.field]), p = Object.assign(document.createElement('p'), { className: 'err', textContent: err.message });
      p.setAttribute('role', 'alert');
      if (input instanceof Element && input.offsetParent) { input.setAttribute('aria-invalid', 'true'); input.after(p); input.focus(); } else btn.before(p);
      if (!err.data && !err.target && !err.shown && !(err.message ?? '').startsWith('Không kết nối')) console.error(err);
    } finally { btn.disabled = false; }
  });
}

/** Văn bản định dạng đơn giản: đoạn, danh sách, **đậm**, *nghiêng*, [link](địa chỉ), {{biến}} lấy từ cài đặt */
export function rich(md, vars = boot) {
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]*|[\w-]+\.html[^\s)]*)\)/g, '<a href="$2">$1</a>');
  const lines = String(md ?? '').split('\n').map((l) => l.replace(/\{\{(\w+)\}\}/g, (m, k) => vars[k] || '\0')).filter((l) => !l.includes('\0'));
  let html = '', list = '';
  const close = () => { if (list) { html += `</${list}>`; list = ''; } };
  for (const l of lines) {
    const li = l.match(/^\s*(?:([-*])|\d+\.)\s+(.+)/), h = l.match(/^(#{2,3})\s+(.+)/);
    if (li) { const t = li[1] ? 'ul' : 'ol'; if (list !== t) { close(); html += `<${t}>`; list = t; } html += `<li>${inline(li[2])}</li>`; continue; }
    close();
    if (h) html += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; else if (l.trim()) html += `<p>${inline(l)}</p>`;
  }
  close();
  return html;
}
