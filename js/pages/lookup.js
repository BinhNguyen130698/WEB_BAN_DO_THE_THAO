import '../layout.js';
import { $, api, esc, onSubmit } from '../api.js';
import { orderView } from '../order.js';

$('#main').innerHTML = `<div class="wrap page narrow"><h1>Tra cứu đơn hàng</h1><p>Nhập mã đơn và số điện thoại bạn dùng khi đặt hàng.</p><form id="f" class="card pad"><div class="two"><label class="field"><span>Mã đơn</span><input name="code" placeholder="BS…" autocapitalize="characters" autocomplete="off" maxlength="20" required></label>
  <label class="field"><span>Số điện thoại</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="15" required></label></div><button class="btn" type="submit">Tra cứu</button></form><div id="r" style="margin-top:26px" aria-live="polite"></div></div>`;
onSubmit($('#f'), async (d) => { $('#r').innerHTML = ''; const o = await api(`/api/orders/lookup?${new URLSearchParams(d)}`); $('#r').innerHTML = `<div class="card pad"><h2>Đơn ${esc(o.code)}</h2>${orderView(o)}</div>`; });
