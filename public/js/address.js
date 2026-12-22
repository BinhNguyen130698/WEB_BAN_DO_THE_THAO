// Ô chọn tỉnh/thành và phường/xã, dùng ở trang Đặt hàng và Tài khoản
import { $, boot, esc } from './api.js';

const OTHER = '__khac';
const key = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/^(phuong|p\.)\s*/, '').trim();
export const addressFields = (u = {}) => `
  <label class="field"><span>Tỉnh/thành phố</span><select name="province" autocomplete="address-level1"><option value="">Chọn tỉnh/thành phố</option>${boot.provinces.map((p) => `<option${p === u.province ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
  <label class="field" data-pick hidden><span>Phường/xã</span><select data-ward><option value="">Chọn phường</option>${boot.free_ship_wards.map((w) => `<option>${esc(w)}</option>`).join('')}<option value="${OTHER}">Phường/xã khác…</option></select></label>
  <label class="field" data-type><span>Phường/xã</span><input name="ward" maxlength="80" autocomplete="address-level3" value="${esc(u.ward)}"></label>
  <label class="field"><span>Số nhà, tên đường</span><input name="address" maxlength="200" autocomplete="street-address" value="${esc(u.address)}"></label>`;

/** TP. Hồ Chí Minh: chọn phường từ danh sách miễn phí ship; nơi khác: tự gõ */
export function bindAddress(form, onChange = () => {}) {
  const prov = form.elements.province, input = form.elements.ward, pick = $('[data-ward]', form), boxPick = $('[data-pick]', form), boxType = $('[data-type]', form);
  const sync = () => { const hcm = prov.value === boot.free_ship_province; boxPick.hidden = !hcm; boxType.hidden = hcm && pick.value !== OTHER; $('span', boxType).textContent = hcm ? 'Tên phường/xã' : 'Phường/xã'; };
  const known = [...pick.options].find((o) => o.value && key(o.value) === key(input.value));
  if (prov.value === boot.free_ship_province && input.value) pick.value = known ? known.value : OTHER;
  prov.addEventListener('change', () => { pick.value = ''; input.value = ''; sync(); onChange(); });
  pick.addEventListener('change', () => { input.value = pick.value === OTHER ? '' : pick.value; sync(); if (pick.value === OTHER) input.focus(); onChange(); });
  input.addEventListener('change', onChange); sync();
  // Lỗi của ô phường đang ẩn thì hiện ở ô chọn
  return { errorTarget: () => (boxType.hidden ? pick : input) };
}
