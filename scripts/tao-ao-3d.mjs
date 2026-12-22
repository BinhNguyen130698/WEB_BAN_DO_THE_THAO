#!/usr/bin/env node
// Tạo các mẫu áo thể thao 3D phong cách hoạt hình (cartoon).
// Đầu ra trong thư mục "Images/Áo thể thao":
//   - WBDTT_<tên áo>.glb  : mô hình 3D chuẩn glTF, dùng được trên web (three.js, <model-viewer>, ...)
// Áo đứng thẳng như trên ma-nơ-canh vô hình: chiều cao theo +Y, mặt trước hướng về +Z.
// Chạy lại:  node scripts/tao-ao-3d.mjs
// Tạo kèm trang xem thử (.html + index.html):  node scripts/tao-ao-3d.mjs --html

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PI, sgnPow, lerp, clamp, grid, blob, Model, decal, sweep, writeCategory, sub, cross, norm, interp, tube3, loft, disk } from './lib-3d.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'Images', 'Áo thể thao');

const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// Dáng thân áo: [y, nửa bề ngang, nửa bề dày]
const BODY = {
  male: [[0, 0.62, 0.36], [0.55, 0.6, 0.35], [1.1, 0.64, 0.38], [1.45, 0.66, 0.38], [1.64, 0.6, 0.34], [1.76, 0.42, 0.28], [1.82, 0.21, 0.17]],
  female: [[0, 0.56, 0.33], [0.55, 0.5, 0.31], [1.1, 0.58, 0.37], [1.42, 0.58, 0.35], [1.6, 0.52, 0.31], [1.72, 0.36, 0.25], [1.78, 0.19, 0.16]],
};
// áo bra: dáng crop, mép trên ngang ngực, dây vai vắt qua vai
BODY.bra = [[1.0, 0.46, 0.3], [1.12, 0.52, 0.35], [1.3, 0.54, 0.36], [1.46, 0.5, 0.33], [1.56, 0.42, 0.28], [1.6, 0.34, 0.23]];

// ───────────────────────── Dựng một chiếc áo ─────────────────────────
function buildShirt(c) {
  const M = new Model();
  for (const [key, [name, hex]] of Object.entries(c.colors)) M.mat(key, name, hex);

  const puff = c.puff ?? 1;
  const keys = c.body.map(([y, wx, wz]) => [y, wx * puff, wz * puff]);
  const y0 = keys[0][0], yTop = keys[keys.length - 1][0];
  const W = (y) => interp(keys, y);
  const E = 0.85;   // độ "vuông" của mặt cắt thân áo
  const torsoPt = (y, ang, off = 0) => {
    const [wx, wz] = W(y);
    const p = [wx * sgnPow(Math.cos(ang), E), y, wz * sgnPow(Math.sin(ang), E)];
    if (!off) return p;
    const n = norm([Math.cos(ang) / wx, 0, Math.sin(ang) / wz]);
    return add3(p, n, off);
  };
  const front = PI / 2;

  // ── 1. Thân áo (+ đáy trong tối) và các mảng phối màu
  M.add('Thân áo', 'fabric', loft(64, 56, (u, v) => torsoPt(lerp(y0, yTop, v), u * 2 * PI), (u, v) => [0, lerp(y0, yTop, v), 0]));
  M.add('Lòng áo', 'lining', disk(64, (u) => torsoPt(y0 + 0.03, u * 2 * PI, -0.01), [0, y0 + 0.04, 0], -1));
  for (const b of c.blocks || []) {
    M.add(b.name, b.mat, loft(64, 16, (u, v) => torsoPt(lerp(b.y0, b.y1, v), u * 2 * PI, 0.008), (u, v) => [0, lerp(b.y0, b.y1, v), 0]));
  }

  // Vòng bo (cổ, gấu, tay áo…) theo một đường tròn khép kín: ringFn(s) -> { c, U (hướng ra ngoài), V (hướng dọc) }
  const band = (part, mat, ringFn, t, h, n = 64) => M.add(part, mat, sweep({
    n, m: 14, closed: true, frame: ringFn,
    section: (be) => [t * sgnPow(Math.cos(be), 0.4), (h / 2) * sgnPow(Math.sin(be), 0.4)],
  }));
  const torsoRing = (y, off) => (s) => {
    const ang = s * 2 * PI, [wx, wz] = W(y);
    return { c: torsoPt(y, ang, off), U: norm([Math.cos(ang) / wx, 0, Math.sin(ang) / wz]), V: [0, 1, 0] };
  };

  // ── 2. Gấu áo
  const hemH = c.hemH ?? 0.06;
  band('Gấu áo', c.hemMat ?? 'trim', torsoRing(y0 + hemH / 2 - 0.005, 0.012), 0.022, hemH);

  // ── 3. Cổ áo
  const yNeck = yTop;
  M.add('Lòng cổ áo', 'lining', disk(48, (u) => torsoPt(yNeck - 0.01, u * 2 * PI, -0.004), [0, yNeck - 0.05, 0], 1));
  const collar = c.collar ?? 'crew';
  if (collar === 'crew' || collar === 'wide') band('Cổ áo', 'collar', torsoRing(yNeck - 0.02, 0.012), 0.026, 0.07, 48);
  if (collar === 'scoop') {
    const sw = c.scoop?.w ?? 0.18, sd = c.scoop?.d ?? 0.28, yS = yNeck - 0.03;
    const angX = (x, y) => front - x / W(y)[0];
    const uPt = (t, k, off) => { const y = yS - sd * k * Math.sin(t); return torsoPt(y, angX(sw * k * Math.cos(t), y), off); };
    // mảng tối: lưới nửa elip bám mặt áo
    const g = grid(24, 6, false, (u, v) => uPt(PI * u, v, 0.006));
    g.ref = [0, yS - sd / 2, 0];
    M.add('Cổ khoét', 'lining', g);
    M.add('Viền cổ khoét', 'collar', tube3((q) => uPt(PI * q, 1, 0.018), 0.022, { n: 40, m: 10 }));
    const a0 = front + 0.95, a1 = front - 0.95 + 2 * PI;
    M.add('Viền cổ sau', 'collar', sweep({
      n: 40, m: 12, frame: (q) => torsoRing(yNeck - 0.02, 0.012)(lerp(a0, a1, q) / (2 * PI)),
      section: (be) => [0.022 * sgnPow(Math.cos(be), 0.4), 0.03 * sgnPow(Math.sin(be), 0.4)],
    }));
  }
  if (collar === 'stand') band('Cổ đứng', 'collar', torsoRing(yNeck + 0.04, 0), 0.03, 0.16, 48);
  if (collar === 'polo') {
    band('Chân cổ', 'collar', torsoRing(yNeck - 0.01, 0.012), 0.024, 0.06, 48);
    // bản cổ bẻ nằm trên vai, mở ở phía trước
    const a0 = front + 0.32, a1 = front - 0.32 + 2 * PI;
    M.add('Cổ bẻ', 'collar', sweep({
      n: 60, m: 14,
      frame: (s) => {
        const ang = lerp(a0, a1, s), [wx, wz] = W(yNeck);
        const out = norm([Math.cos(ang) / wx, 0, Math.sin(ang) / wz]);
        const U = norm([out[0] * 0.75, -0.66, out[2] * 0.75]);
        const V = norm(cross(U, norm(sub(torsoPt(yNeck, ang + 0.01), torsoPt(yNeck, ang - 0.01)))));
        const base = torsoPt(yNeck + 0.02, ang, 0.03);
        return { c: add3(base, U, 0.1), U, V: V[1] < 0 ? V.map((v) => -v) : V };
      },
      section: (be, s) => { const tip = 1 + 0.35 * Math.pow(Math.abs(2 * s - 1), 6); return [0.1 * tip * sgnPow(Math.cos(be), 0.35), 0.014 * sgnPow(Math.sin(be), 0.35)]; },
    }));
    // nẹp cổ + cúc
    const pl = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]];
    decal(M, 'Nẹp cổ', 'placket', pl, (p, q, off) => torsoPt(yNeck - 0.2 + q * 0.38, front - (p * 0.11) / W(yNeck - 0.2)[0], off), { offIn: 0.003, offOut: 0.016, maxEdge: 0.25, ref: [0, yNeck - 0.2, 0] });
    for (const k of [0.1, 0.24]) M.add('Cúc áo', 'button', blob({ c: torsoPt(yNeck - k - 0.02, front, 0.025), r: [0.028, 0.028, 0.014], nu: 14, nv: 8 }));
  }

  // ── 4. Tay áo hoặc nách áo (áo ba lỗ / bra)
  const yA = c.armY ?? (keys[keys.length - 1][0] - 0.32);
  for (const side of c.noArms ? [] : [-1, 1]) {
    const angC = side > 0 ? 0 : PI;
    if (c.sleeve) {
      const S = c.sleeve, th = (S.angle ?? 52) * PI / 180;
      const d = [side * Math.sin(th), -Math.cos(th), 0];
      const P0 = [side * (W(yA)[0] - 0.14), yA, 0];
      const L = S.len;
      const rAt = (t) => lerp(S.r0, S.r1, Math.pow(t, 0.8)) * puff;
      const axis = (t) => add3(P0, d, t * L);
      const U0 = [0, 0, 1], V0 = norm(cross(d, U0));
      const sl = (t, be, off = 0) => { const r = rAt(t) + off; return add3(add3(axis(t), U0, r * Math.cos(be)), V0, r * Math.sin(be)); };
      M.add('Tay áo', S.mat ?? 'fabric', loft(36, 30, (u, v) => sl(v, u * 2 * PI), (u, v) => axis(v)));
      for (const st of S.stripes || []) M.add('Sọc tay áo', st.mat, loft(36, 3, (u, v) => sl(lerp(st.t0, st.t1, v), u * 2 * PI, 0.008), (u, v) => axis(st.t0)));
      // bo tay + lòng tay áo
      const cuffH = S.cuff ?? 0.05;
      band(S.cuff ? 'Bo tay áo' : 'Viền tay áo', S.cuffMat ?? 'trim', (s) => {
        const be = s * 2 * PI, t = 1 - cuffH / 2 / L;
        return { c: sl(t, be, 0.012), U: norm(add3(U0.map((x) => x * Math.cos(be)), V0, Math.sin(be))), V: d.map((x) => -x) };
      }, 0.022, cuffH, 36);
      const end = axis(1 - 0.02);
      M.add('Lòng tay áo', 'lining', (() => { const g = disk(36, (u) => sl(1 - 0.02, u * 2 * PI, -0.01), end, 1); g.ref = add3(end, d, -1); return g; })());
    } else {
      // nách áo: mảng tối + viền bo
      const ry = c.armhole?.ry ?? 0.27, ra = c.armhole?.ra ?? 0.5;
      const ah = (t, rho, off) => torsoPt(yA + ry * rho * Math.sin(t), angC + ra * rho * Math.cos(t), off);
      const g = loft(40, 6, (u, v) => ah(u * 2 * PI, v, 0.006), (u, v) => [side * 0.2, yA, 0]);
      M.add('Nách áo', 'lining', g);
      M.add('Viền nách', 'collar', sweep({
        n: 48, m: 10, closed: true,
        frame: (s) => {
          const t = s * 2 * PI, cc = ah(t, 1, 0.02);
          const T = norm(sub(ah(t + 0.01, 1, 0.02), ah(t - 0.01, 1, 0.02)));
          const N = norm(sub(ah(t, 1, 0.05), ah(t, 1, 0)));
          return { c: cc, U: norm(cross(N, T)), V: N };
        },
        section: (be) => [0.022 * Math.cos(be), 0.016 * Math.sin(be)],
      }));
    }
  }

  // ── 4b. Dây vai (áo bra): vắt từ mép trước, qua đỉnh vai, xuống mép sau, bám theo dáng vai
  if (c.straps) {
    const full = c.straps.body, yMax = full[full.length - 1][0];
    const F = (y) => interp(full, y);
    const inside = (x, y, z) => { const [wx, wz] = F(y); return Math.pow(Math.abs(x / wx), 2 / E) + Math.pow(Math.abs(z / wz), 2 / E); };
    // độ cao mặt vai tại (x, z): tìm y cao nhất mà điểm còn nằm trong thân
    const shoulderY = (x, z) => {
      let lo = 1.0, hi = yMax;
      if (inside(x, lo, z) > 1) return lo;
      for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (inside(x, mid, z) <= 1) lo = mid; else hi = mid; }
      return lo;
    };
    const surf = (x, z, off) => {
      const y = shoulderY(x, z), h = 1e-3;
      const nx = shoulderY(x - h, z) - shoulderY(x + h, z), nz = shoulderY(x, z - h) - shoulderY(x, z + h);
      return add3([x, y, z], norm([nx, 2 * h, nz]), off);
    };
    const zF = W(yTop)[1] * 0.98;
    for (const side of [-1, 1]) {
      const sp = (q) => surf(side * c.straps.x, lerp(zF, -zF, q), 0.03);
      M.add('Dây vai', 'collar', sweep({
        n: 50, m: 12,
        frame: (q) => {
          const cc = sp(q), T = norm(sub(sp(clamp(q + 1e-3, 0, 1)), sp(clamp(q - 1e-3, 0, 1))));
          const N = norm(sub(surf(side * c.straps.x, lerp(zF, -zF, q), 0.05), surf(side * c.straps.x, lerp(zF, -zF, q), 0)));
          return { c: cc, U: norm(cross(N, T)), V: N };
        },
        section: (be) => [c.straps.w * sgnPow(Math.cos(be), 0.4), 0.02 * sgnPow(Math.sin(be), 0.4)],
      }));
    }
  }

  // ── 5. Mũ trùm (hoodie)
  if (c.hood) {
    const [wx, wz] = W(yNeck);
    M.add('Mũ trùm', 'hood', blob({ c: [0, yNeck - 0.02, -wz - 0.2], r: [0.36, 0.3, 0.24], e1: 0.7, e2: 0.8, rot: [-0.35, 0, 0], nu: 36, nv: 24 }));
    M.add('Viền mũ', 'hood', sweep({
      n: 64, m: 14, closed: true,
      frame: (s) => { const ang = s * 2 * PI; const out = norm([Math.cos(ang) / wx, 0, Math.sin(ang) / wz]); return { c: [wx * 1.35 * Math.cos(ang), yNeck + 0.03 - 0.04 * Math.sin(ang), wz * 1.4 * Math.sin(ang) - 0.02], U: out, V: [0, 1, 0] }; },
      section: (be) => [0.06 * Math.cos(be), 0.05 * Math.sin(be)],
    }));
    M.add('Lòng mũ', 'lining', disk(48, (u) => { const ang = u * 2 * PI; return [wx * 1.2 * Math.cos(ang), yNeck + 0.0, wz * 1.25 * Math.sin(ang) - 0.02]; }, [0, yNeck - 0.03, -0.02], 1));
    for (const sd of [-1, 1]) {
      const st = [sd * 0.11, yNeck - 0.02, wz * 1.38];
      const cp = (s) => [st[0] + sd * 0.03 * s, st[1] - 0.36 * s, st[2] + 0.06 * Math.sin(PI * s * 0.8) - 0.04 * s * s];
      M.add('Dây mũ', 'cord', tube3(cp, 0.016, { n: 24, m: 8 }));
      const e = cp(1);
      M.add('Đầu dây', 'aglet', blob({ c: [e[0], e[1] - 0.035, e[2]], r: [0.022, 0.05, 0.022], nu: 12, nv: 8 }));
    }
  }

  // ── 6. Khóa kéo giữa (áo khoác)
  if (c.zipper) {
    const zp = (s) => torsoPt(lerp(y0 + 0.02, yNeck + 0.1, s), front, s > 0.93 ? 0.045 : 0.012);
    M.add('Nẹp khóa', 'trim', sweep({
      n: 60, m: 12,
      frame: (s) => { const cc = zp(s), T = norm(sub(zp(clamp(s + 1e-3, 0, 1)), zp(clamp(s - 1e-3, 0, 1)))); return { c: cc, U: [1, 0, 0], V: norm(cross([1, 0, 0], T)) }; },
      section: (be) => [0.04 * sgnPow(Math.cos(be), 0.4), 0.008 * sgnPow(Math.sin(be), 0.4)],
    }));
    M.add('Khóa kéo', 'zipper', tube3((s) => add3(zp(s), [0, 0, 1], 0.01), 0.014, { n: 60, m: 8 }));
    const top = torsoPt(yNeck - 0.08, front, 0.05);
    M.add('Đầu kéo', 'zipper', blob({ c: [top[0], top[1] - 0.05, top[2]], r: [0.03, 0.065, 0.014], e1: 0.5, e2: 0.5, nu: 14, nv: 10 }));
  }

  // ── 7. Túi kangaroo (hoodie)
  if (c.pouch) {
    const yP = y0 + 0.36, poly = [[-0.5, -0.35], [0.5, -0.35], [0.36, 0.35], [-0.36, 0.35]];
    decal(M, 'Túi trước', 'pocket', poly, (p, q, off) => torsoPt(yP + q * 0.55, front - (p * 0.8) / W(yP)[0], off), { offIn: 0.004, offOut: 0.03, maxEdge: 0.08, ref: [0, yP, 0] });
  }

  // ── 8. Sọc dọc hai bên hông
  if (c.sidePanel) {
    for (const side of [-1, 1]) {
      const ang = side > 0 ? 0 : PI, yTopS = c.sleeve ? yA - 0.25 : yA - 0.32;
      const sp = (s) => torsoPt(lerp(y0 + hemH, yTopS, s), ang, 0.01);
      M.add('Sọc hông', 'panel', sweep({
        n: 40, m: 12,
        frame: (s) => { const cc = sp(s), T = norm(sub(sp(clamp(s + 1e-3, 0, 1)), sp(clamp(s - 1e-3, 0, 1)))); const V = [side, 0, 0]; return { c: cc, U: norm(cross(V, T)), V }; },
        section: (be) => [c.sidePanel * sgnPow(Math.cos(be), 0.3), 0.008 * sgnPow(Math.sin(be), 0.3)],
      }));
    }
  }

  // ── 9. Logo / hình in
  for (const L of c.logos || []) {
    const yL = L.y, ang0 = front - (L.x ?? 0) / W(yL)[0];
    decal(M, L.name ?? 'Logo', L.mat ?? 'logo', L.poly, (p, q, off) => torsoPt(yL + q * L.size, ang0 - (p * L.size) / W(yL)[0], off), { offIn: 0.003, offOut: L.h ?? 0.018, maxEdge: 0.06 / L.size, ref: [0, yL, 0] });
  }

  // ── 10. Căn giữa, đặt chạm đất
  const { mn, mx } = M.bounds();
  M.deform((x, y, z) => [x - (mn[0] + mx[0]) / 2, y - mn[1], z]);
  return M;
}

// ───────────────────────── Hình in 2D ─────────────────────────
const rrect = (w, h, r = 0.1, n = 6) => {
  const pts = [], cs = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, PI / 2], [-w / 2 + r, -h / 2 + r, PI], [w / 2 - r, -h / 2 + r, 1.5 * PI]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= n; i++) { const t = a0 + (i / n) * (PI / 2); pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
  return pts;
};
const POLY = {
  bolt: [[-0.2, 0.5], [0.25, 0.5], [0.05, 0.1], [0.3, 0.1], [-0.2, -0.6], [-0.05, -0.1], [-0.3, -0.1]],
  star: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.2 : 0.5, an = PI / 2 + (i * PI) / 5; return [r * Math.cos(an), r * Math.sin(an)]; }),
  heart: Array.from({ length: 40 }, (_, i) => {
    const t = (i / 40) * 2 * PI;
    return [0.032 * 16 * Math.pow(Math.sin(t), 3), 0.032 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
  }),
  dumbbell: [[-0.5, -0.1], [-0.42, -0.1], [-0.42, -0.28], [-0.24, -0.28], [-0.24, -0.05], [0.24, -0.05], [0.24, -0.28], [0.42, -0.28], [0.42, -0.1], [0.5, -0.1], [0.5, 0.1], [0.42, 0.1], [0.42, 0.28], [0.24, 0.28], [0.24, 0.05], [-0.24, 0.05], [-0.24, 0.28], [-0.42, 0.28], [-0.42, 0.1], [-0.5, 0.1]],
  circle: Array.from({ length: 28 }, (_, i) => [0.5 * Math.cos((i / 28) * 2 * PI), 0.5 * Math.sin((i / 28) * 2 * PI)]),
  wing: [[0.6, -0.05], [-0.55, 0.45], [-0.32, 0.18], [-0.62, 0.2], [-0.38, -0.02], [-0.6, -0.08], [-0.3, -0.22], [0.25, -0.25]],
  chevron: [[-0.5, 0.3], [0, -0.1], [0.5, 0.3], [0.5, 0.05], [0, -0.35], [-0.5, 0.05]],
  band: rrect(1, 0.16, 0.06),
};

// ───────────────────────── 10 mẫu áo ─────────────────────────
const SHIRTS = [
  {
    name: 'Áo thun thể thao Dry Fit Nam', type: 'Áo thun thể thao', who: 'Nam',
    desc: 'Vải Dry Fit thoáng khí khô nhanh, tay raglan phối màu, logo tia chớp trước ngực.',
    bg: ['#dbe4ff', '#e9fff6'], accentUI: '#1f6feb',
    body: BODY.male, sleeve: { len: 0.5, r0: 0.25, r1: 0.21, mat: 'sleeve', cuffMat: 'trim' },
    logos: [{ poly: POLY.bolt, x: 0.24, y: 1.36, size: 0.2 }],
    colors: {
      fabric: ['Vải xanh dương', '#1f6feb'], sleeve: ['Tay áo xanh đậm', '#123f8c'], trim: ['Viền xanh đậm', '#123f8c'],
      collar: ['Cổ áo xanh đậm', '#123f8c'], lining: ['Lòng áo', '#0b1f47'], logo: ['Tia chớp vàng', '#ffe14d'],
    },
  },
  {
    name: 'Áo ba lỗ Gym Power Nam', type: 'Áo ba lỗ', who: 'Nam',
    desc: 'Nách khoét sâu khoe cơ bắp, vải co giãn mát lạnh, logo quả tạ to bản.',
    bg: ['#ffe0e0', '#eceef2'], accentUI: '#d62828',
    body: BODY.male, armY: 1.47, armhole: { ry: 0.31, ra: 0.78 }, collar: 'scoop', scoop: { w: 0.17, d: 0.3 },
    logos: [{ poly: POLY.dumbbell, x: 0, y: 1.05, size: 0.42 }],
    colors: {
      fabric: ['Vải đen', '#23252e'], trim: ['Viền đỏ', '#d62828'], collar: ['Viền cổ đỏ', '#d62828'],
      lining: ['Lòng áo', '#0d0e12'], logo: ['Quả tạ đỏ', '#d62828'],
    },
  },
  {
    name: 'Áo polo Sport Court Nam', type: 'Áo polo', who: 'Nam',
    desc: 'Cổ bẻ lịch sự, nẹp cúc gọn gàng, viền sọc tay áo phong cách sân đấu.',
    bg: ['#e0f2e9', '#fff4dc'], accentUI: '#1b7f5a',
    body: BODY.male, collar: 'polo',
    sleeve: { len: 0.46, r0: 0.25, r1: 0.215, cuffMat: 'collar', cuff: 0.06, stripes: [{ t0: 0.8, t1: 0.84, mat: 'trim' }] },
    logos: [{ poly: POLY.circle, x: 0.25, y: 1.36, size: 0.1 }],
    colors: {
      fabric: ['Vải xanh lá đậm', '#1b7f5a'], collar: ['Cổ áo trắng', '#ffffff'], placket: ['Nẹp xanh đậm', '#13604a'],
      button: ['Cúc trắng', '#ffffff'], trim: ['Sọc vàng', '#ffd23f'], lining: ['Lòng áo', '#0b3326'], logo: ['Logo vàng', '#ffd23f'],
    },
  },
  {
    name: 'Áo khoác gió Wind Run Nam', type: 'Áo khoác gió', who: 'Nam',
    desc: 'Chắn gió nhẹ tênh, cổ đứng, khóa kéo giữa, phối màu vai và sọc phản quang trên tay.',
    bg: ['#e0f4ff', '#fff1dc'], accentUI: '#0077b6',
    body: BODY.male, puff: 1.06, collar: 'stand', zipper: true, hemH: 0.08,
    blocks: [{ name: 'Phối vai', mat: 'block', y0: 1.38, y1: 1.79 }],
    sleeve: { len: 1.3, r0: 0.26, r1: 0.16, cuff: 0.1, cuffMat: 'trim', mat: 'fabric', stripes: [{ t0: 0.55, t1: 0.6, mat: 'reflect' }] },
    logos: [{ poly: POLY.chevron, x: 0.27, y: 1.2, size: 0.16 }],
    colors: {
      fabric: ['Vải xanh biển', '#0077b6'], block: ['Phối vai xanh than', '#023e8a'], trim: ['Bo tay đen', '#1b1e25'],
      collar: ['Cổ đứng xanh than', '#023e8a'], zipper: ['Khóa kéo bạc', '#d3d8e2'], reflect: ['Sọc phản quang', '#f4f6fb'],
      lining: ['Lòng áo', '#021c40'], logo: ['Logo cam', '#ff9f1c'],
    },
  },
  {
    name: 'Áo thun chạy bộ Air Light Nữ', type: 'Áo thun chạy bộ', who: 'Nữ',
    desc: 'Siêu nhẹ, ôm dáng eo thon, mảng lưới thoáng khí chạy dọc hai bên hông.',
    bg: ['#ffe4ec', '#e4f7ff'], accentUI: '#ff5d8f',
    body: BODY.female, sidePanel: 0.07,
    sleeve: { len: 0.4, r0: 0.22, r1: 0.19, cuffMat: 'trim', angle: 50 },
    logos: [{ poly: POLY.wing, x: 0.2, y: 1.32, size: 0.2 }],
    colors: {
      fabric: ['Vải hồng', '#ff8fab'], trim: ['Viền hồng đậm', '#ff5d8f'], collar: ['Cổ hồng đậm', '#ff5d8f'],
      panel: ['Lưới trắng', '#ffffff'], lining: ['Lòng áo', '#7a2140'], logo: ['Đôi cánh trắng', '#ffffff'],
    },
  },
  {
    name: 'Áo ba lỗ Active Tank Nữ', type: 'Áo ba lỗ', who: 'Nữ',
    desc: 'Dáng ôm nhẹ, nách rộng thoải mái vận động, màu cam đào tươi tắn.',
    bg: ['#ffeede', '#e9f5ff'], accentUI: '#ff7b54',
    body: BODY.female, armY: 1.43, armhole: { ry: 0.29, ra: 0.78 }, collar: 'scoop', scoop: { w: 0.16, d: 0.26 },
    logos: [{ poly: POLY.heart, x: 0, y: 1.12, size: 0.16 }],
    colors: {
      fabric: ['Vải cam đào', '#ffb38a'], trim: ['Viền cam', '#ff7b54'], collar: ['Viền cổ cam', '#ff7b54'],
      lining: ['Lòng áo', '#7a3420'], logo: ['Tim trắng', '#ffffff'],
    },
  },
  {
    name: 'Áo bra thể thao Flex Support Nữ', type: 'Áo bra thể thao', who: 'Nữ',
    desc: 'Nâng đỡ chắc chắn khi vận động mạnh, đai chun bản to, dáng crop năng động.',
    bg: ['#efe0ff', '#dffaf3'], accentUI: '#8338ec',
    body: BODY.bra, noArms: true, collar: 'crew', straps: { body: BODY.female, x: 0.24, w: 0.075 }, hemH: 0.16, hemMat: 'band',
    logos: [{ poly: POLY.star, x: 0, y: 1.1, size: 0.11, mat: 'logo', h: 0.03 }],
    colors: {
      fabric: ['Vải tím', '#8338ec'], band: ['Đai chun đen', '#1b1e25'], trim: ['Viền tím nhạt', '#c3a6ff'],
      collar: ['Viền cổ tím nhạt', '#c3a6ff'], lining: ['Lòng áo', '#2e0f5c'], logo: ['Ngôi sao xanh ngọc', '#3ddbb3'],
    },
  },
  {
    name: 'Áo polo Tennis Style Nữ', type: 'Áo polo', who: 'Nữ',
    desc: 'Polo trắng tinh khôi dáng ôm, cổ bẻ viền hồng, tay ngắn xinh xắn.',
    bg: ['#fff0f5', '#e6fbef'], accentUI: '#ff5d8f',
    body: BODY.female, collar: 'polo',
    sleeve: { len: 0.32, r0: 0.22, r1: 0.2, cuffMat: 'collar', cuff: 0.05, angle: 50, stripes: [{ t0: 0.72, t1: 0.76, mat: 'trim' }] },
    logos: [{ poly: POLY.heart, x: 0.22, y: 1.3, size: 0.09 }],
    colors: {
      fabric: ['Vải trắng', '#ffffff'], collar: ['Cổ áo hồng', '#ff8fab'], placket: ['Nẹp trắng', '#f4f6fb'],
      button: ['Cúc hồng', '#ff5d8f'], trim: ['Sọc xanh lá', '#2ec27e'], lining: ['Lòng áo', '#6b2a3e'], logo: ['Tim hồng', '#ff5d8f'],
    },
  },
  {
    name: 'Áo dài tay Running Pro Unisex', type: 'Áo dài tay chạy bộ', who: 'Unisex',
    desc: 'Dài tay giữ ấm buổi sáng sớm, sọc phản quang trên tay, ôm vừa vặn.',
    bg: ['#e2f7f1', '#e8ecf6'], accentUI: '#0f9d8a',
    body: BODY.male.map(([y, wx, wz]) => [y, wx * 0.95, wz * 0.97]),
    sleeve: { len: 1.28, r0: 0.235, r1: 0.14, cuff: 0.09, cuffMat: 'trim', stripes: [{ t0: 0.3, t1: 0.34, mat: 'reflect' }, { t0: 0.38, t1: 0.42, mat: 'reflect' }] },
    blocks: [{ name: 'Sọc ngực', mat: 'block', y0: 1.22, y1: 1.3 }],
    logos: [{ poly: POLY.bolt, x: 0.24, y: 1.45, size: 0.14 }],
    colors: {
      fabric: ['Vải xanh ngọc', '#14b8a6'], block: ['Sọc ngực xanh đậm', '#0f766e'], trim: ['Bo tay xanh đậm', '#0f766e'],
      collar: ['Cổ xanh đậm', '#0f766e'], reflect: ['Sọc phản quang', '#f4f6fb'], lining: ['Lòng áo', '#073b36'], logo: ['Tia chớp trắng', '#ffffff'],
    },
  },
  {
    name: 'Áo hoodie Sport Street Unisex', type: 'Áo hoodie', who: 'Unisex',
    desc: 'Nỉ dày ấm áp, mũ trùm có dây rút, túi kangaroo phía trước, bo gấu và tay gân.',
    bg: ['#fff1d6', '#e6e9f2'], accentUI: '#f4a259',
    body: BODY.male, puff: 1.1, collar: 'none', hood: true, pouch: true, hemH: 0.14, hemMat: 'rib',
    sleeve: { len: 1.28, r0: 0.27, r1: 0.17, cuff: 0.13, cuffMat: 'rib' },
    logos: [{ poly: POLY.star, x: 0, y: 1.3, size: 0.24 }],
    colors: {
      fabric: ['Nỉ cam đất', '#f4a259'], hood: ['Mũ cam đất', '#f4a259'], rib: ['Bo gân nâu', '#bc6c25'], pocket: ['Túi cam đậm', '#e08e45'],
      cord: ['Dây rút trắng', '#ffffff'], aglet: ['Đầu dây trắng', '#ffffff'], trim: ['Viền nâu', '#bc6c25'], collar: ['Cổ nâu', '#bc6c25'],
      lining: ['Lòng áo', '#5a3311'], logo: ['Ngôi sao trắng', '#ffffff'],
    },
  },
];

// ───────────────────────── Chạy ─────────────────────────
writeCategory({ outDir: OUT_DIR, items: SHIRTS, build: buildShirt, html: process.argv.includes('--html'), title: 'Áo thể thao', icon: '👕' });
