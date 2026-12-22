// Mật khẩu (scrypt) và phiên đăng nhập lưu trong SQLite
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { HttpError } from './util.js';

export function hashPassword(pw) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(pw, salt, 64).toString('hex')}`;
}
export function checkPassword(pw, stored) {
  const [salt, hash] = stored.split(':').map((x) => Buffer.from(x, 'hex'));
  return timingSafeEqual(scryptSync(String(pw), salt, 64), hash);
}
const DUMMY = hashPassword('khong-co-tai-khoan');
/** Luôn tốn thời gian như nhau dù tài khoản có tồn tại hay không */
export const verify = (pw, row) => checkPassword(pw ?? '', row?.password_hash ?? DUMMY) && !!row;

export function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 100) throw new HttpError(400, 'Mật khẩu cần từ 8 đến 100 ký tự.', { field: 'password' });
  return pw;
}

const LIFE = { customer: 30 * 86400, admin: 12 * 3600 };
export const COOKIE = { customer: 'sid', admin: 'asid' };

export function createSession(db, kind, id) {
  db.prepare("DELETE FROM sessions WHERE expires_at < datetime('now')").run();
  const token = randomBytes(32).toString('hex'), csrf = randomBytes(24).toString('hex');
  db.prepare(`INSERT INTO sessions (token, ${kind}_id, csrf_token, expires_at) VALUES (?, ?, ?, datetime('now', ?))`).run(token, id, csrf, `+${LIFE[kind]} seconds`);
  return { csrf, cookie: cookie(kind, token, LIFE[kind]) };
}
export function cookie(kind, value, maxAge) {
  return `${COOKIE[kind]}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${process.env.COOKIE_SECURE ? '; Secure' : ''}`;
}
export function readSession(db, kind, cookies) {
  const token = cookies[COOKIE[kind]];
  if (!token) return null;
  return db.prepare(`SELECT s.token, s.csrf_token, u.* FROM sessions s JOIN ${kind}s u ON u.id = s.${kind}_id WHERE s.token = ? AND s.expires_at > datetime('now')`).get(token) ?? null;
}
