// Mã hóa mật khẩu trên máy chủ (scrypt)
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function hashPassword(pw) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${scryptSync(pw, salt, 64).toString('hex')}`;
}
export const secure = {
  random: (n) => randomBytes(n).toString('hex'),
  hash: hashPassword,
  check(pw, stored) { const [salt, hash] = stored.split(':').map((x) => Buffer.from(x, 'hex')); return timingSafeEqual(scryptSync(pw, salt, 64), hash); },
};
