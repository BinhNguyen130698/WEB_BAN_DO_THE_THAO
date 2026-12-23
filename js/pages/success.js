import '../layout.js';
import { $, boot, esc } from '../api.js';
import { orderView } from '../order.js';

let o; try { o = JSON.parse(sessionStorage.getItem('binhsport-order')); } catch { /* không có đơn */ }
$('#main').innerHTML = o ? `<div class="wrap page narrow"><h1>Đặt hàng thành công</h1><p>Cảm ơn ${esc(o.full_name)}. Shop sẽ gọi ${esc(o.phone)} để xác nhận trong 24 giờ.</p>
  <div class="note good">Mã đơn của bạn<br><b style="font-size:30px;line-height:1.2">${esc(o.code)}</b><br><span class="small">Lưu lại mã này để tra cứu đơn cùng số điện thoại.</span></div><div class="card pad">${orderView(o)}</div>
  <p class="row" style="margin-top:22px"><a class="btn" href="danh-muc.html">Tiếp tục mua sắm</a><a class="btn alt" href="tra-cuu-don.html">Tra cứu đơn</a></p></div>`
  : `<div class="wrap empty"><h1>Không có đơn vừa đặt</h1><p>Nếu bạn đã đặt hàng, hãy tra cứu bằng mã đơn và số điện thoại${boot.hotline ? ` hoặc gọi ${esc(boot.hotline)}` : ''}.</p><a class="btn" href="tra-cuu-don.html">Tra cứu đơn</a></div>`;
