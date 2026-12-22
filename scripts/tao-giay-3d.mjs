#!/usr/bin/env node
// Tạo các mẫu giày thể thao 3D phong cách hoạt hình (cartoon).
// Đầu ra trong thư mục "Images/Giày thể thao":
//   - WBDTT_<tên giày>.glb  : mô hình 3D chuẩn glTF, dùng được trên web (three.js, <model-viewer>, ...)
// Chạy lại:  node scripts/tao-giay-3d.mjs
// Tạo kèm trang xem thử (.html + index.html):  node scripts/tao-giay-3d.mjs --html

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PI, sgnPow, lerp, clamp, smooth, gauss, grid, blob, earclip, Model, writeCategory } from './lib-3d.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'Images', 'Giày thể thao');

// ───────────────────────── Dựng một chiếc giày ─────────────────────────
function buildShoe(c) {
  const M = new Model();
  for (const [key, [name, hex]] of Object.entries(c.colors)) M.mat(key, name, hex);

  const a = 1.3;                    // nửa chiều dài đế
  const W = c.width;
  const uOf = (x) => clamp((x + a) / (2 * a), 0, 1);   // 0 = gót, 1 = mũi
  const hw = (x) => { const u = uOf(x); return W * (0.30 + 0.14 * gauss(u, 0.72, 0.25) - 0.035 * gauss(u, 0.45, 0.12) + 0.03 * gauss(u, 0.12, 0.15)); };
  const tOut = c.outsoleT;
  const soleTop = (x) => tOut + c.midsoleT + c.heelExtra * Math.pow(1 - uOf(x), 1.5);

  // ── Đế: khối đùn theo đường viền bàn chân, bo cạnh
  function slab({ flare, grow, yLo, yHi, bevel, N = 120, K = 4 }) {
    const outline = (phi) => {
      const x = a * sgnPow(Math.cos(phi), 0.85);
      return [x * (1 + grow / a), (hw(x) * flare + grow) * sgnPow(Math.sin(phi), 0.85), x];
    };
    const ring = [];
    for (let i = 0; i < N; i++) {
      const phi = (i / N) * 2 * PI;
      const p = outline(phi), p1 = outline(phi + 1e-3), p0 = outline(phi - 1e-3);
      let nx = p1[1] - p0[1], nz = -(p1[0] - p0[0]);
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      if (nx * p[0] + nz * p[1] < 0) { nx = -nx; nz = -nz; }
      ring.push({ x: p[0], z: p[1], x0: p[2], nx, nz });
    }
    const levels = [];
    for (let k = 0; k <= K; k++) { const al = -PI / 2 + (k / K) * (PI / 2); levels.push({ top: false, dy: bevel * (1 + Math.sin(al)), inset: bevel * (1 - Math.cos(al)) }); }
    for (let k = 0; k <= K; k++) { const al = (k / K) * (PI / 2); levels.push({ top: true, dy: -bevel + bevel * Math.sin(al), inset: bevel * (1 - Math.cos(al)) }); }
    const pt = (L, R) => [R.x - R.nx * L.inset, (L.top ? yHi(R.x0) : yLo(R.x0)) + L.dy, R.z - R.nz * L.inset];
    const side = grid(N, levels.length - 1, true, (u, v) => pt(levels[Math.round(v * (levels.length - 1))], ring[Math.round(u * N) % N]));
    const pos = side.pos, idx = side.idx;
    for (const [L, y0, flip] of [[levels[0], yLo(0), true], [levels[levels.length - 1], yHi(0), false]]) {
      const base = pos.length / 3;
      pos.push(0, y0 + L.dy, 0);
      for (const R of ring) pos.push(...pt(L, R));
      for (let i = 0; i < N; i++) {
        const b1 = base + 1 + i, b2 = base + 1 + ((i + 1) % N);
        if (flip) idx.push(base, b2, b1); else idx.push(base, b1, b2);
      }
    }
    return { pos, idx, ref: [0, (yLo(0) + yHi(0)) / 2, 0] };
  }

  // ── Thân giày: nửa siêu elip có chiều cao thay đổi dọc thân
  const e1 = 0.55, e2 = 0.6, aU = a * 0.96;
  const H = (x) => {
    const u = uOf(x);
    return c.toeH + (c.instepH - c.toeH) * smooth(0.97, 0.5, u) + (c.collarH - c.instepH) * smooth(c.high ? 0.55 : 0.5, c.high ? 0.26 : 0.22, u);
  };
  const yb = (x) => soleTop(x) - 0.04;
  const wU = (x) => hw(x) * 0.97;
  function upperPt(phi, theta, off = 0) {
    const cx = sgnPow(Math.cos(phi), e1);
    const r = Math.pow(Math.abs(Math.sin(phi)), e1);
    const x = aU * cx;
    const cy = r * Math.pow(Math.max(Math.sin(theta), 0), e2), cz = r * sgnPow(Math.cos(theta), e2);
    const k = lerp(1, 1 / Math.max(r, 0.6), smooth(-0.1 * a, -0.55 * a, x));
    const h = H(x), w = wU(x), b = yb(x);
    let X = x, Y = b + h * cy * k, Z = w * cz;
    if (off) { X = x * (1 + off / aU); Y = b + (Y - b) * (1 + off / h); Z = Z * (1 + off / w); }
    return [X, Y, Z];
  }
  const phiOfX = (x) => Math.acos(clamp(sgnPow(clamp(x / aU, -1, 1), 1 / e1), -1, 1));
  const thetaOfH = (h, side) => { const t = Math.asin(Math.min(1, Math.pow(clamp(h, 0, 1), 1 / e2))); return side > 0 ? t : PI - t; };
  const S = (x, h, side, off = 0) => upperPt(phiOfX(x), thetaOfH(h, side), off);          // điểm trên hông giày
  const T = (x, z, off = 0) => {                                                          // điểm trên mu giày
    const phi = phiOfX(x), r = Math.pow(Math.abs(Math.sin(phi)), e1);
    const ratio = clamp(z / (wU(x) * Math.max(r, 1e-3)), -1, 1);
    return upperPt(phi, Math.acos(sgnPow(ratio, 1 / e2)), off);
  };
  const ytop = (x) => upperPt(phiOfX(x), PI / 2)[1];
  const REF = [0, yb(0) + 0.15, 0];

  // Tấm dày bám theo thân giày (mũi, gót, quai)
  function sheet(part, mat, F, nu, nv, offIn, offOut) {
    const outer = grid(nu, nv, false, (s, t) => F(s, t, offOut)); outer.ref = REF; M.add(part, mat, outer, 'out');
    const inner = grid(nu, nv, false, (s, t) => F(s, t, offIn)); inner.ref = REF; M.add(part, mat, inner, 'in');
    const mid = F(0.5, 0.5, (offIn + offOut) / 2);
    const edges = [(q) => [q, 0], (q) => [q, 1], (q) => [0, q], (q) => [1, q]];
    for (const E of edges) {
      const n = E === edges[0] || E === edges[1] ? nu : nv;
      const g = grid(n, 1, false, (q, side) => { const [s, t] = E(q); return F(s, t, side ? offOut : offIn); });
      g.ref = mid; M.add(part, mat, g, 'out');
    }
  }
  const band = (x0, x1, th0 = 0, th1 = PI) => (s, t, off) => upperPt(lerp(phiOfX(x1), phiOfX(x0), t), lerp(th0, th1, s), off);

  // Hình dán nổi trên bề mặt (logo, sọc); mapper(p, q, off) -> điểm 3D
  function decal(part, mat, poly, mapper, offIn, offOut) {
    const tris = earclip(poly);
    const top = { pos: poly.flatMap(([p, q]) => mapper(p, q, offOut)), idx: [...tris], ref: REF };
    M.add(part, mat, top, 'out');
    const bot = { pos: poly.flatMap(([p, q]) => mapper(p, q, offIn)), idx: [...tris], ref: REF };
    M.add(part, mat, bot, 'in');
    const cp = poly.reduce((s, [p, q]) => [s[0] + p / poly.length, s[1] + q / poly.length], [0, 0]);
    const ctr = mapper(cp[0], cp[1], (offIn + offOut) / 2);
    const sides = { pos: [], idx: [], ref: ctr };
    poly.forEach(([p, q], i) => {
      const [p2, q2] = poly[(i + 1) % poly.length];
      const b = sides.pos.length / 3;
      sides.pos.push(...mapper(p, q, offIn), ...mapper(p2, q2, offIn), ...mapper(p2, q2, offOut), ...mapper(p, q, offOut));
      sides.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    M.add(part, mat, sides, 'out');
  }
  const sideDecal = (part, mat, poly, { cx, ch, size, sides = [1, -1], offIn = 0.004, offOut = 0.03 }) => {
    for (const sd of sides) decal(part, mat, poly, (p, q, off) => S(cx + p * size, ch + (q * size) / H(cx), sd, off), offIn, offOut);
  };

  // Ống tròn bám mu giày (dây giày, viền cổ giày)
  function tube(part, mat, path, { rt, off = 0, n = 40, m = 10, closed = false }) {
    const rows = closed ? n : n + 1;
    const centers = [];
    const g = { pos: [], idx: [], vref: [] };
    for (let i = 0; i < rows; i++) {
      const s = i / n;
      const [x, z] = path(s), [xa, za] = path(s + 1e-3), [xb, zb] = path(s - 1e-3);
      let lx = -(za - zb), lz = xa - xb; const l = Math.hypot(lx, lz) || 1; lx /= l; lz /= l;
      const rf = closed ? 1 : Math.pow(Math.max(0, Math.sin(PI * s)), 0.35);
      const ctr = T(x, z, off + rt);
      centers.push(ctr);
      for (let j = 0; j < m; j++) {
        const be = (j / m) * 2 * PI;
        const lat = rt * rf * Math.cos(be), up = rt * rf * Math.sin(be);
        g.pos.push(...T(x + lx * lat, z + lz * lat, off + rt + up));
        g.vref.push(...ctr);
      }
    }
    for (let i = 0; i < rows - (closed ? 0 : 1); i++) for (let j = 0; j < m; j++) {
      const i2 = (i + 1) % rows, a0 = i * m + j, b0 = i * m + ((j + 1) % m), c0 = i2 * m + j, d0 = i2 * m + ((j + 1) % m);
      g.idx.push(a0, b0, d0, a0, d0, c0);
    }
    M.add(part, mat, g, 'out');
  }

  // ── 1. Đế ngoài + đế giữa
  M.add('Đế ngoài', 'outsole', slab({ flare: 1.1, grow: 0.03, yLo: () => 0, yHi: () => tOut, bevel: Math.min(0.025, tOut / 2.2) }));
  M.add('Đế giữa', 'midsole', slab({ flare: 1.07, grow: 0.018, yLo: () => tOut - 0.015, yHi: soleTop, bevel: 0.05 }));

  if (c.foamLine) {
    const mid = (x) => tOut + (soleTop(x) - tOut) * 0.42;
    M.add('Sọc đế', 'accent', slab({ flare: 1.07, grow: 0.032, yLo: mid, yHi: (x) => mid(x) + 0.035, bevel: 0.015 }));
  }
  if (c.cloudBubbles) {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const phi = (i / n) * 2 * PI + 0.06;
      const x = a * sgnPow(Math.cos(phi), 0.85) * 1.01;
      const z = (hw(x) * 1.07 + 0.012) * sgnPow(Math.sin(phi), 0.85);
      const yMid = (tOut + soleTop(x)) / 2;
      const rr = (soleTop(x) - tOut) * (0.5 + 0.08 * Math.sin(i * 2.3));
      M.add('Bong bóng mây', 'midsole', blob({ c: [x, yMid, z], r: [rr * 1.25, rr, rr * 1.25], nu: 18, nv: 10 }));
    }
  }
  if (c.airWindow) {
    const x = -0.72, yMid = (tOut + soleTop(x)) / 2 + 0.01;
    for (const sd of [1, -1]) {
      const zz = sd * (hw(x) * 1.07 + 0.005);
      M.add('Đệm khí', 'air', blob({ c: [x, yMid, zz], r: [0.27, (soleTop(x) - tOut) * 0.3, 0.035], e1: 0.6, e2: 0.6, nu: 28, nv: 10 }));
      M.add('Đệm khí', 'air', blob({ c: [x + 0.12, yMid + 0.015, zz + sd * 0.03], r: [0.07, 0.016, 0.012], nu: 12, nv: 6 }));
    }
  }

  // ── 2. Thân giày
  const up = grid(40, 64, false, (s, t) => upperPt(t * PI, s * PI));
  up.ref = REF;
  M.add('Thân giày', 'upper', up);

  // ── 3. Mũi giày, gót giày
  sheet('Mũi giày', 'toe', band(c.toeCapX * a, a), 40, 14, 0.004, 0.032);
  if (c.toeGuard) sheet('Bọc mũi', 'outsole', band(0.84 * a, a, 0, PI), 40, 8, 0.03, 0.055);
  sheet('Gót giày', 'heel', band(-a, c.heelCapX * a), 40, 10, 0.004, 0.032);

  // ── 4. Cổ giày (miệng giày + viền đệm)
  const xc = c.high ? -0.55 * a : -0.5 * a;
  const rx = c.high ? 0.27 * a : 0.32 * a;
  const rz = hw(xc) * 0.66;
  const collarR = c.high ? 0.075 : 0.06;
  // bề rộng mu giày cho phép tại x (phía gót thu hẹp lại) để miệng giày không tràn xuống hông
  const zMax = (x) => Math.max(0.05, 0.86 * wU(x) * Math.pow(Math.abs(Math.sin(phiOfX(x))), e1) - collarR);
  const mouth = (s, k) => {
    const x = xc + (rx + k) * Math.cos(s * 2 * PI);
    return [x, Math.sin(s * 2 * PI) * Math.min(rz + k, zMax(x))];
  };
  const hole = grid(40, 8, true, (u, v) => { const [x, z] = mouth(u, 0); return T(lerp(xc, x, v), z * v, 0.012); });
  hole.ref = REF;
  M.add('Lòng giày', 'lining', hole);
  tube('Viền cổ giày', 'collar', (s) => mouth(s, 0.02), { rt: collarR, off: -0.01, n: 64, m: 12, closed: true });

  // Lưỡi gà
  const xT = xc + rx * 0.82;
  M.add('Lưỡi gà', 'tongue', blob({ c: [xT + 0.02, ytop(xT) + (c.high ? 0.09 : 0.07), 0], r: [0.055, c.high ? 0.16 : 0.13, hw(xT) * 0.44], e1: 0.35, e2: 0.6, rot: [0, 0, 0.38], nu: 24, nv: 14 }));

  // Quai kéo gót
  const xTab = -aU * 0.93;
  M.add('Quai kéo gót', 'tab', blob({ c: [-aU - 0.005, ytop(xTab) + 0.03, 0], r: [0.035, 0.11, 0.075], e1: 0.4, e2: 0.5, rot: [0, 0, 0.22], nu: 16, nv: 10 }));

  // ── 5. Quai dán / quai cổ chân
  for (const st of c.straps || []) {
    const x0 = st.x0 * a, x1 = st.x1 * a;
    sheet(st.name, 'strap', band(x0, x1, 0.05, PI - 0.05), 40, 6, 0.01, 0.055);
    const bx = (x0 + x1) / 2, bw = (x1 - x0) * 0.75;
    const box = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([p, q]) => [p * bw, q * 0.18]);
    decal('Khóa quai', 'buckle', box, (p, q, off) => S(bx + p, st.h + q / H(bx), 1, off), 0.05, 0.085);
  }

  // ── 6. Dây giày
  const lx0 = c.laceStart ?? (xc + rx + 0.1);
  for (let i = 0; i < c.laces; i++) {
    const x = lx0 + i * c.laceGap;
    const zl = hw(x) * 0.42;
    tube('Dây giày', 'lace', (s) => [x, lerp(-zl, zl, s)], { rt: 0.024, off: 0.004, n: 20, m: 8 });
    for (const sd of [-1, 1]) {
      M.add('Lỗ xỏ dây', 'eyelet', blob({ c: T(x, sd * zl * 1.12, 0.012), r: [0.03, 0.022, 0.03], nu: 12, nv: 8 }));
    }
  }
  if (c.bow) {
    const xb = lx0 - 0.02;
    const k = T(xb, 0, 0.06);
    M.add('Nơ', 'lace', blob({ c: k, r: [0.045, 0.04, 0.05], nu: 14, nv: 10 }));
    for (const sd of [-1, 1]) {
      M.add('Nơ', 'lace', blob({ c: [k[0] - 0.01, k[1] + 0.035, k[2] + sd * 0.1], r: [0.05, 0.035, 0.085], rot: [sd * 0.55, 0, 0.2], nu: 18, nv: 10 }));
      M.add('Nơ', 'lace', blob({ c: [k[0] + 0.06, k[1] - 0.01, k[2] + sd * 0.05], r: [0.085, 0.02, 0.022], rot: [0, sd * 0.5, -0.2], nu: 12, nv: 8 }));
    }
  }

  // ── 7. Họa tiết hông giày
  for (const d of c.decals || []) sideDecal(d.name, d.mat, d.poly, d);

  // ── 8. Uốn mũi giày (toe spring) và đặt giày chạm đất
  M.deform((x, y, z) => [x, y + c.toeSpring * Math.pow(Math.max(0, (x - 0.3 * a) / (0.75 * a)), 2), z]);
  const { mn, mx } = M.bounds();
  const cxm = (mn[0] + mx[0]) / 2;
  M.deform((x, y, z) => [x - cxm, y - mn[1], z]);
  return M;
}

// ───────────────────────── Hình dán 2D ─────────────────────────
const POLY = {
  bolt: [[-0.45, 0.5], [0.2, 0.5], [0.0, 0.1], [0.5, 0.1], [-0.3, -0.6], [-0.08, -0.12], [-0.55, -0.12]].map(([p, q]) => [p, q * 0.8]),
  star: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.22 : 0.5, an = PI / 2 + (i * PI) / 5; return [r * Math.cos(an), r * Math.sin(an)]; }),
  cloud: Array.from({ length: 72 }, (_, i) => {
    const t = (i / 72) * 2 * PI;
    let p = 0.5 * Math.cos(t), q = 0.28 * Math.sin(t);
    if (q > -0.05) { const k = 1 + 0.22 * Math.abs(Math.sin(2.5 * t)); p *= k; q *= k * 1.15; }
    return [p, Math.max(q, -0.2)];
  }),
  chevron: [[-0.5, 0.5], [-0.15, 0.5], [0.35, 0], [-0.15, -0.5], [-0.5, -0.5], [0, 0]],
  wing: [[0.6, -0.05], [-0.55, 0.45], [-0.32, 0.18], [-0.62, 0.2], [-0.38, -0.02], [-0.6, -0.08], [-0.3, -0.22], [0.25, -0.25]],
  heart: Array.from({ length: 48 }, (_, i) => {
    const t = (i / 48) * 2 * PI;
    return [0.032 * 16 * Math.pow(Math.sin(t), 3), 0.032 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
  }),
};
const wave = (x0, x1, hc, amp, w, n = 40) => {
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = lerp(x0, x1, t), q = hc + amp * Math.sin(t * PI * 2.2);
    top.push([p, q + w]); bot.push([p, q - w]);
  }
  return [...bot, ...top.reverse()];
};

// ───────────────────────── 5 mẫu giày ─────────────────────────
const SHOES = [
  {
    name: 'Giày chạy bộ Sprint X Nam', type: 'Giày chạy bộ', who: 'Nam',
    desc: 'Đế bọt dày nảy, mũi cong giúp bứt tốc. Họa tiết tia chớp cực "ngầu".',
    bg: ['#d9e6ff', '#fff1dc'], accentUI: '#2f6bff',
    width: 0.95, toeH: 0.34, instepH: 0.6, collarH: 0.66, outsoleT: 0.06, midsoleT: 0.17, heelExtra: 0.15, toeSpring: 0.17,
    toeCapX: 0.58, heelCapX: -0.86, laces: 5, laceGap: 0.13, foamLine: true,
    colors: {
      upper: ['Thân xanh điện', '#2f6bff'], toe: ['Mũi xanh đậm', '#1d3fa6'], heel: ['Gót xanh đậm', '#1d3fa6'],
      midsole: ['Đế giữa trắng', '#ffffff'], outsole: ['Đế ngoài cam', '#ff7a1a'], accent: ['Sọc chanh', '#c6ff3d'],
      lace: ['Dây trắng', '#ffffff'], eyelet: ['Khoen chanh', '#c6ff3d'], collar: ['Viền chanh', '#c6ff3d'],
      lining: ['Lòng giày', '#1b1a33'], tongue: ['Lưỡi gà xanh', '#4d84ff'], tab: ['Quai kéo cam', '#ff7a1a'],
      bolt: ['Tia chớp vàng', '#ffe14d'],
    },
    decals: [{ name: 'Tia chớp', mat: 'bolt', poly: POLY.bolt, cx: -0.05, ch: 0.42, size: 0.42 }],
  },
  {
    name: 'Giày chạy bộ Cloud Step Nữ', type: 'Giày chạy bộ', who: 'Nữ',
    desc: 'Đế "đám mây" êm ái, màu pastel ngọt ngào, nơ xinh trên mu giày.',
    bg: ['#ffe0ec', '#e7e0ff'], accentUI: '#ff6fa3',
    width: 0.92, toeH: 0.33, instepH: 0.58, collarH: 0.64, outsoleT: 0.05, midsoleT: 0.17, heelExtra: 0.1, toeSpring: 0.15,
    toeCapX: 0.6, heelCapX: -0.86, laces: 4, laceGap: 0.14, cloudBubbles: true, bow: true,
    colors: {
      upper: ['Thân hồng phấn', '#ffb3cf'], toe: ['Mũi tím lavender', '#c9b6ff'], heel: ['Gót tím lavender', '#c9b6ff'],
      midsole: ['Đế mây trắng', '#ffffff'], outsole: ['Đế ngoài xanh trời', '#8fd3ff'],
      lace: ['Dây trắng', '#ffffff'], eyelet: ['Khoen tím', '#a98bff'], collar: ['Viền hồng nhạt', '#ffe3ee'],
      lining: ['Lòng giày', '#3a2c45'], tongue: ['Lưỡi gà hồng', '#ffc7dc'], tab: ['Quai kéo tím', '#a98bff'],
      cloud: ['Mây xanh trời', '#8fd3ff'], heart: ['Tim hồng', '#ff6fa3'],
    },
    decals: [
      { name: 'Đám mây', mat: 'cloud', poly: POLY.cloud, cx: -0.3, ch: 0.47, size: 0.42 },
      { name: 'Trái tim', mat: 'heart', poly: POLY.heart, cx: -1.02, ch: 0.62, size: 0.17 },
    ],
  },
  {
    name: 'Giày tập Gym Power Flex Unisex', type: 'Giày tập Gym', who: 'Unisex',
    desc: 'Đế phẳng vững chãi cho bài nâng tạ, quai dán giữ chặt bàn chân.',
    bg: ['#e4e7ee', '#ffe6d6'], accentUI: '#ff6b2c',
    width: 1.05, toeH: 0.36, instepH: 0.6, collarH: 0.68, outsoleT: 0.07, midsoleT: 0.11, heelExtra: 0.02, toeSpring: 0.07,
    toeCapX: 0.6, heelCapX: -0.84, laces: 3, laceGap: 0.12,
    straps: [{ name: 'Quai dán', x0: 0.14, x1: 0.32, h: 0.45 }],
    colors: {
      upper: ['Thân xám than', '#3a3f4b'], toe: ['Mũi đen', '#262a33'], heel: ['Gót cam', '#ff6b2c'],
      midsole: ['Đế giữa đen', '#2a2e37'], outsole: ['Đế ngoài cam', '#ff6b2c'], strap: ['Quai cam', '#ff6b2c'],
      buckle: ['Khóa bạc', '#d3d8e2'], lace: ['Dây cam', '#ff8a4c'], eyelet: ['Khoen bạc', '#d3d8e2'],
      collar: ['Viền cam', '#ff6b2c'], lining: ['Lòng giày', '#15161c'], tongue: ['Lưỡi gà xám', '#555b69'],
      tab: ['Quai kéo cam', '#ff6b2c'], chevron: ['Mũi tên vàng cam', '#ffb02e'],
    },
    decals: [
      { name: 'Mũi tên', mat: 'chevron', poly: POLY.chevron, cx: -0.62, ch: 0.42, size: 0.2 },
      { name: 'Mũi tên', mat: 'chevron', poly: POLY.chevron, cx: -0.4, ch: 0.42, size: 0.2 },
    ],
  },
  {
    name: 'Giày bóng rổ Air Jump Nam', type: 'Giày bóng rổ', who: 'Nam',
    desc: 'Cổ cao ôm mắt cá, đệm khí ở gót, quai cổ chân chắc chắn cho cú bật nhảy.',
    bg: ['#ffe0e0', '#e0f4ff'], accentUI: '#e63946',
    width: 1.0, toeH: 0.36, instepH: 0.66, collarH: 1.12, high: true, outsoleT: 0.06, midsoleT: 0.17, heelExtra: 0.1, toeSpring: 0.13,
    toeCapX: 0.58, heelCapX: -0.83, laces: 5, laceGap: 0.12, laceStart: -0.12,
    straps: [{ name: 'Quai cổ chân', x0: -0.25, x1: -0.13, h: 0.7 }],
    colors: {
      upper: ['Thân đỏ', '#e63946'], toe: ['Mũi trắng', '#ffffff'], heel: ['Gót đen', '#1d1d24'],
      midsole: ['Đế giữa trắng', '#ffffff'], outsole: ['Đế ngoài đen', '#1d1d24'], air: ['Đệm khí xanh', '#7fe3ff'],
      strap: ['Quai đen', '#1d1d24'], buckle: ['Khóa vàng', '#ffd23f'], lace: ['Dây trắng', '#ffffff'], eyelet: ['Khoen đen', '#1d1d24'],
      collar: ['Viền đen', '#1d1d24'], lining: ['Lòng giày', '#2a1418'], tongue: ['Lưỡi gà đỏ', '#ff5a66'],
      tab: ['Quai kéo vàng', '#ffd23f'], star: ['Ngôi sao vàng', '#ffd23f'],
    },
    airWindow: true,
    decals: [{ name: 'Ngôi sao', mat: 'star', poly: POLY.star, cx: -0.72, ch: 0.5, size: 0.34 }],
  },
  {
    name: 'Giày cầu lông Speed Court Unisex', type: 'Giày cầu lông', who: 'Unisex',
    desc: 'Đế cao su bám sân, bọc mũi chống mòn, nhẹ và linh hoạt khi đổi hướng.',
    bg: ['#e3f3ff', '#fff6d6'], accentUI: '#1f3a93',
    width: 1.0, toeH: 0.33, instepH: 0.58, collarH: 0.62, outsoleT: 0.09, midsoleT: 0.08, heelExtra: 0.03, toeSpring: 0.1,
    toeCapX: 0.56, heelCapX: -0.86, laces: 5, laceGap: 0.13, toeGuard: true,
    colors: {
      upper: ['Thân trắng', '#ffffff'], toe: ['Mũi xanh navy', '#1f3a93'], heel: ['Gót xanh navy', '#1f3a93'],
      midsole: ['Đế giữa trắng', '#f4f6fb'], outsole: ['Đế cao su', '#d9a066'],
      lace: ['Dây navy', '#1f3a93'], eyelet: ['Khoen vàng', '#ffd23f'], collar: ['Viền vàng', '#ffd23f'],
      lining: ['Lòng giày', '#16213f'], tongue: ['Lưỡi gà xanh', '#3bb2ff'], tab: ['Quai kéo vàng', '#ffd23f'],
      stripe: ['Sọc sóng xanh', '#3bb2ff'], wing: ['Đôi cánh vàng', '#ffd23f'],
    },
    decals: [
      { name: 'Sọc sóng', mat: 'stripe', poly: wave(-1.0, 0.62, 0, 0.0, 0.05), cx: 0, ch: 0.26, size: 1 },
      { name: 'Đôi cánh', mat: 'wing', poly: POLY.wing, cx: -0.42, ch: 0.58, size: 0.4 },
    ],
  },
];
// Sọc sóng: q tính theo đơn vị tuyệt đối, thêm độ uốn lượn
SHOES[4].decals[0].poly = wave(-1.0, 0.62, 0, 0.035, 0.035);

// ───────────────────────── Chạy ─────────────────────────
writeCategory({ outDir: OUT_DIR, items: SHOES, build: buildShoe, html: process.argv.includes('--html'), title: 'Giày thể thao', icon: '👟' });
