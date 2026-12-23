// Phiên đăng nhập. Cách mã hóa mật khẩu do nơi chạy cung cấp qua "crypto":
//   { random(bytes) -> chuỗi hex, hash(mật khẩu), check(mật khẩu, chuỗi đã lưu) }
import { HttpError } from './util.js';

const LIFE = { customer: 30 * 86400, admin: 12 * 3600 };
export const lifeOf = (kind) => LIFE[kind];

let dummy;
/** Luôn tốn thời gian như nhau dù tài khoản có tồn tại hay không */
export async function verify(crypto, pw, row) {
  dummy ??= await crypto.hash('khong-co-tai-khoan');
  return (await crypto.check(String(pw ?? ''), row?.password_hash ?? dummy)) && !!row;
}

export function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 100) throw new HttpError(400, 'Mật khẩu cần từ 8 đến 100 ký tự.', { field: 'password' });
  return pw;
}

export function createSession(db, kind, id, crypto) {
  db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();
  const token = crypto.random(32), csrf = crypto.random(24);
  db.prepare(`INSERT INTO sessions (token, ${kind}_id, csrf_token, expires_at) VALUES (?, ?, ?, datetime('now', ?))`).run(token, id, csrf, `+${LIFE[kind]} seconds`);
  return { token, csrf };
}
export function readSession(db, kind, token) {
  if (!token) return null;
  return db.prepare(`SELECT s.token, s.csrf_token, u.* FROM sessions s JOIN ${kind}s u ON u.id = s.${kind}_id WHERE s.token = ? AND s.expires_at > datetime('now')`).get(token) ?? null;
}
