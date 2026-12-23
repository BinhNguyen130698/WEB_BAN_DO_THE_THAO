// Hiển thị một đơn hàng, dùng ở trang Thành công, Tra cứu và Tài khoản
import { asset, esc, money, when } from './api.js';

const STEPS = [['moi', 'Mới'], ['da-xac-nhan', 'Đã xác nhận'], ['dang-giao', 'Đang giao'], ['da-giao', 'Đã giao']];
export function track(status) {
  if (status === 'da-huy') return '<p class="note">Đơn này đã hủy.</p>';
  const at = STEPS.findIndex(([k]) => k === status);
  return `<ol class="track">${STEPS.map(([, t], i) => `<li class="${i <= at ? 'done' : ''}"${i === at ? ' aria-current="step"' : ''}>${t}</li>`).join('')}</ol>`;
}
export const orderView = (o) => `${track(o.status)}
  ${o.items.map((i) => `<div class="mini">${i.thumb_path ? `<img src="${asset(i.thumb_path)}" alt="">` : ''}<span>${i.slug ? `<a href="san-pham.html?sp=${i.slug}">${esc(i.product_name)}</a>` : esc(i.product_name)}<br><span class="small muted">${i.size === 'Freesize' ? '' : `Size ${esc(i.size)} · `}SL ${i.quantity}</span></span><span>${money(i.unit_price * i.quantity)}</span></div>`).join('')}
  <div class="sum" style="position:static"><div class="t"><span>Phí giao hàng</span><b>${o.shipping_fee ? money(o.shipping_fee) : 'Miễn phí'}</b></div><div class="t total"><span>Trả khi nhận hàng</span><span class="price">${money(o.total)}</span></div></div>
  <p class="small muted">Đặt lúc ${when(o.created_at)} · Giao tới ${esc([o.address, o.ward, o.province].filter(Boolean).join(', '))}</p>`;
