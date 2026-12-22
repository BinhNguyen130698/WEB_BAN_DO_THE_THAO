// Giỏ hàng lưu trong trình duyệt: chỉ gồm mã size và số lượng, giá luôn hỏi máy chủ
const KEY = 'binhsport-cart';
export const MAX = 20;
export function read() {
  try { const c = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(c) ? c.filter((x) => x.variant_id > 0 && x.quantity > 0) : []; } catch { return []; }
}
function save(items) { localStorage.setItem(KEY, JSON.stringify(items)); dispatchEvent(new Event('cart')); }
export const count = () => read().reduce((s, x) => s + x.quantity, 0);
export function add(variant_id, quantity) {
  const items = read(), old = items.find((x) => x.variant_id === variant_id), before = old?.quantity ?? 0;
  if (old) old.quantity = Math.min(MAX, before + quantity); else items.push({ variant_id, quantity: Math.min(MAX, quantity) });
  save(items);
}
export function setQty(id, quantity) { save(read().map((x) => (x.variant_id === id ? { ...x, quantity: Math.min(MAX, Math.max(1, quantity)) } : x))); }
export function remove(id) { save(read().filter((x) => x.variant_id !== id)); }
export function swap(from, to) {
  const items = read(), a = items.find((x) => x.variant_id === from), b = items.find((x) => x.variant_id === to);
  if (!a || from === to) return;
  if (b) { b.quantity = Math.min(MAX, b.quantity + a.quantity); save(items.filter((x) => x !== a)); } else { a.variant_id = to; save(items); }
}
export const clear = () => save([]);
