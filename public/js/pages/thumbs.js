// Công cụ tạo ảnh đại diện cho mọi sản phẩm (chỉ mở được trên máy chạy web)
import '../layout.js';
import { $, api, esc } from '../api.js';
import { snapshot } from '../viewer3d.js';

$('#main').innerHTML = '<div class="wrap page"><h1>Tạo ảnh đại diện</h1><p>Chụp từng mẫu 3D và lưu vào <code>public/images/thumbs</code>. Ảnh cũ sẽ bị thay.</p><p><button class="btn" id="go">Chụp tất cả</button></p><p id="st" role="status"></p><div class="grid" id="out"></div></div>';
$('#go').onclick = async (e) => {
  e.target.disabled = true; const { items } = await api('/api/products?limit=100'); let n = 0;
  for (const p of items) {
    try {
      const png = await snapshot(`/models/${p.slug}.glb`); await api(`/api/cong-cu/anh/${p.slug}`, { method: 'PUT', raw: png });
      $('#out').insertAdjacentHTML('beforeend', `<figure class="card pad"><img src="${URL.createObjectURL(png)}" alt=""><figcaption>${esc(p.name)}</figcaption></figure>`); $('#st').textContent = `Đã chụp ${++n}/${items.length}`;
    } catch (err) { $('#out').insertAdjacentHTML('beforeend', `<p class="err">${esc(p.name)}: ${esc(err.message)}</p>`); }
  }
  $('#st').textContent = `Xong ${n}/${items.length} ảnh`; e.target.disabled = false;
};
