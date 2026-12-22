#!/usr/bin/env node
// Tạo các mẫu dép thể thao 3D phong cách hoạt hình (cartoon).
// Đầu ra trong thư mục "Images/Dép thể thao":
//   - WBDTT_<tên dép>.glb  : mô hình 3D chuẩn glTF, dùng được trên web (three.js, <model-viewer>, ...)
// Chạy lại:  node scripts/tao-dep-3d.mjs
// Tạo kèm trang xem thử (.html + index.html):  node scripts/tao-dep-3d.mjs --html

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PI, sgnPow, lerp, clamp, gauss, blob, Model, footOutline, footSlab, decal, sweep, roundRect, writeCategory } from './lib-3d.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'Images', 'Dép thể thao');

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ───────────────────────── Dựng một chiếc dép ─────────────────────────
function buildSlide(c) {
  const M = new Model();
  for (const [key, [name, hex]] of Object.entries(c.colors)) M.mat(key, name, hex);

  const a = 1.28, W = c.width;
  const uOf = (x) => clamp((x + a) / (2 * a), 0, 1);           // 0 = gót, 1 = mũi
  const hw = (x) => { const u = uOf(x); return W * (0.33 + 0.13 * gauss(u, 0.72, 0.25) - 0.03 * gauss(u, 0.45, 0.12) + 0.03 * gauss(u, 0.12, 0.15)); };
  const thick = (x) => c.soleT + c.heelExtra * Math.pow(1 - uOf(x), 1.5);

  // ── 1. Đế nhiều lớp
  let f0 = 0;
  c.layers.forEach((L, i) => {
    const f1 = f0 + L.f, lo = f0;
    const minT = (f1 - lo) * c.soleT;
    M.add(L.part, L.mat, footSlab({
      a, hw, flare: 1, grow: i === 0 ? 0.012 : 0,
      yLo: (x) => Math.max(0, lo * thick(x) - (i ? 0.012 : 0)), yHi: (x) => f1 * thick(x),
      bevel: Math.min(0.045, minT / 2.2),
    }));
    f0 = f1;
  });

  // ── 2. Lòng dép: gờ viền quanh mép + lót chân có gờ mũi
  const rimR = 0.035;
  const rimOut = footOutline({ a, hw, flare: 1, grow: -rimR - 0.004 });
  M.add('Gờ viền đế', c.rimMat, sweep({
    n: 140, m: 10, closed: true, section: (be) => [rimR * Math.cos(be), rimR * Math.sin(be)],
    frame: (s) => {
      const phi = s * 2 * PI, p = rimOut(phi), p1 = rimOut(phi + 1e-3), p0 = rimOut(phi - 1e-3);
      let n = norm([p1[1] - p0[1], 0, -(p1[0] - p0[0])]);
      if (n[0] * p[0] + n[2] * p[1] < 0) n = [-n[0], 0, -n[2]];
      return { c: [p[0], thick(p[2]) - 0.006, p[1]], U: n, V: [0, 1, 0] };
    },
  }));
  const bedTop = (x) => thick(x) + 0.012 + (c.toeRidge ?? 0.022) * gauss(uOf(x), 0.88, 0.06) + 0.018 * gauss(uOf(x), 0.42, 0.12);
  M.add('Lót chân', 'footbed', footSlab({ a, hw, flare: 0.9, grow: -0.045, yLo: (x) => thick(x) - 0.03, yHi: bedTop, bevel: 0.02 }));

  // Hạt massage trên lót chân
  if (c.nubs) {
    for (let ix = 0; ix < 7; ix++) for (let iz = -1; iz <= 1; iz++) {
      const x = lerp(-0.85, 0.85, ix / 6) + (iz ? 0.1 : 0);
      const z = iz * hw(x) * 0.36;
      M.add('Hạt massage', 'nub', blob({ c: [x, bedTop(x) + 0.018, z], r: [0.045, 0.03, 0.045], nu: 14, nv: 10 }));
    }
  }

  // ── 3. Quai dép (vòm cong bắc qua mu bàn chân)
  function strap({ part, mat, xa, xb, bend = 0, hu, hv, e = 0.35, height = 0.36, lift = 0 }) {
    const xAt = (s) => lerp(xa, xb, s) + bend * Math.sin(PI * s);
    const center = (s) => {
      const x = xAt(s), th = PI * s;
      const Wz = hw(x) * 0.97 - hv - 0.03;
      const y0 = thick(x) - 0.07;
      return [x, y0 + (height + lift) * Math.pow(Math.max(Math.sin(th), 0), 0.55), Wz * sgnPow(Math.cos(th), 0.55)];
    };
    const frame = (s) => {
      const cc = center(s);
      const T = norm(sub(center(Math.min(1, s + 1e-3)), center(Math.max(0, s - 1e-3))));
      const radial = sub(cc, [cc[0], thick(cc[0]) - 0.07, 0]);
      const V = norm(sub(radial, T.map((t) => t * dot(radial, T))));
      const U = norm(cross(V, T));
      return { c: cc, U: U[0] < 0 ? U.map((v) => -v) : U, V };
    };
    M.add(part, mat, sweep({ n: 64, m: 28, frame, section: roundRect(hu, hv, e) }));
    let len = 0;
    for (let i = 0; i < 200; i++) len += Math.hypot(...sub(center((i + 1) / 200), center(i / 200)));
    // mapper cho hình dán trên mặt quai: p theo bề ngang quai, q theo chiều vòm (đơn vị tuyệt đối)
    const mapper = (pc, qc, size) => (p, q, off) => {
      const s = clamp(0.5 + (qc + q * size) / len, 0, 1);
      const { c: cc, U, V } = frame(s);
      const u = pc + p * size;
      // bám theo mặt cong của tiết diện quai (siêu elip)
      const v = hv * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(u) / hu), 2 / e)), e / 2) + off;
      return [cc[0] + U[0] * u + V[0] * v, cc[1] + U[1] * u + V[1] * v, cc[2] + U[2] * u + V[2] * v];
    };
    return { center, frame, len, mapper };
  }

  const straps = c.straps.map((st) => strap(st));
  for (const d of c.decals || []) {
    const S = straps[d.strap ?? 0];
    decal(M, d.name, d.mat, d.poly, S.mapper(d.pc ?? 0, d.qc ?? 0, d.size), { offIn: 0.002, offOut: d.h ?? 0.022, maxEdge: 0.08 / d.size, ref: S.center(0.5).map((v, k) => (k === 1 ? v - 0.3 : v)) });
  }
  // Đinh tán ở chân quai
  if (c.rivets) {
    for (const S of straps) for (const s of [0.1, 0.9]) {
      const { c: cc, V } = S.frame(s);
      M.add('Đinh tán', 'rivet', blob({ c: [cc[0] + V[0] * 0.04, cc[1] + V[1] * 0.04, cc[2] + V[2] * 0.04], r: [0.035, 0.035, 0.035], nu: 14, nv: 10 }));
    }
  }
  // Nhụy hoa (Soft Fit)
  if (c.flowerCenter) {
    const S = straps[0], { c: cc, V } = S.frame(0.5);
    const hv = c.straps[0].hv;
    M.add('Nhụy hoa', 'flowerCenter', blob({ c: [cc[0] + V[0] * (hv + 0.04), cc[1] + V[1] * (hv + 0.04), cc[2] + V[2] * (hv + 0.04)], r: [0.05, 0.03, 0.05], nu: 16, nv: 10 }));
  }

  // ── 4. Hơi cong mũi dép, đặt dép chạm đất
  M.deform((x, y, z) => [x, y + c.toeSpring * Math.pow(Math.max(0, (x - 0.35 * a) / (0.7 * a)), 2), z]);
  const { mn, mx } = M.bounds();
  const cxm = (mn[0] + mx[0]) / 2;
  M.deform((x, y, z) => [x - cxm, y - mn[1], z]);
  return M;
}

// ───────────────────────── Hình dán 2D ─────────────────────────
const circle = (r, n = 32) => Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * 2 * PI), r * Math.sin((i / n) * 2 * PI)]);
const POLY = {
  // vương miện: đỉnh hướng về phía gót để đọc thuận khi nhìn từ mũi dép
  crown: [[-0.5, -0.32], [0.5, -0.32], [0.5, 0.12], [0.3, -0.02], [0.17, 0.38], [0, 0.02], [-0.17, 0.38], [-0.3, -0.02], [-0.5, 0.12]].map(([p, q]) => [-q, p]),
  flower: Array.from({ length: 80 }, (_, i) => { const t = (i / 80) * 2 * PI, r = 0.28 + 0.22 * Math.abs(Math.cos(2.5 * t)); return [r * Math.cos(t), r * Math.sin(t)]; }),
  star: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.2 : 0.5, an = PI / 2 + (i * PI) / 5; return [r * Math.cos(an), r * Math.sin(an)]; }),
  badge: circle(0.5),
  hole: circle(0.5, 20),
  // dải sóng chạy dọc theo vòm quai
  wave: (() => {
    const top = [], bot = [];
    for (let i = 0; i <= 40; i++) { const q = lerp(-0.34, 0.34, i / 40), p = 0.05 * Math.sin(q * PI * 5); top.push([p + 0.09, q]); bot.push([p - 0.09, q]); }
    return [...bot, ...top.reverse()];
  })(),
};

// ───────────────────────── 5 mẫu dép ─────────────────────────
const SLIDES = [
  {
    name: 'Dép quai ngang Slide Max Nam', type: 'Dép quai ngang', who: 'Nam',
    desc: 'Quai bản to ôm chân, đế dày êm, logo vương miện nổi bật.',
    bg: ['#dfe5ff', '#fff3cf'], accentUI: '#2b3e8f',
    width: 1.04, soleT: 0.2, heelExtra: 0.05, toeSpring: 0.05,
    layers: [{ part: 'Đế ngoài', mat: 'outsole', f: 0.3 }, { part: 'Đế giữa', mat: 'midsole', f: 0.7 }], rimMat: 'midsole',
    straps: [{ part: 'Quai ngang', mat: 'strap', xa: 0.38, xb: 0.38, hu: 0.3, hv: 0.055, e: 0.3, height: 0.36 }],
    decals: [{ name: 'Vương miện', mat: 'logo', poly: POLY.crown, size: 0.36 }],
    colors: {
      outsole: ['Đế ngoài đen', '#1d1f27'], midsole: ['Đế xanh hoàng gia', '#2b3e8f'], footbed: ['Lót chân vàng', '#ffd23f'],
      strap: ['Quai xanh hoàng gia', '#3450b8'], logo: ['Vương miện vàng', '#ffd23f'],
    },
  },
  {
    name: 'Dép quai ngang Soft Fit Nữ', type: 'Dép quai ngang', who: 'Nữ',
    desc: 'Quai phồng mềm như gối, màu pastel dịu dàng, đính bông hoa xinh.',
    bg: ['#ffe4ec', '#e9f8f1'], accentUI: '#ff7f9f',
    width: 0.96, soleT: 0.22, heelExtra: 0.04, toeSpring: 0.05,
    layers: [{ part: 'Đế ngoài', mat: 'outsole', f: 0.28 }, { part: 'Đế giữa', mat: 'midsole', f: 0.72 }], rimMat: 'midsole',
    straps: [{ part: 'Quai phồng', mat: 'strap', xa: 0.36, xb: 0.36, hu: 0.25, hv: 0.085, e: 0.85, height: 0.34 }],
    decals: [{ name: 'Hoa', mat: 'flower', poly: POLY.flower, size: 0.3, h: 0.03 }],
    flowerCenter: true,
    colors: {
      outsole: ['Đế ngoài tím nhạt', '#cdb8ff'], midsole: ['Đế giữa trắng hồng', '#fff2f6'], footbed: ['Lót chân hồng', '#ffd3e0'],
      strap: ['Quai hồng đào', '#ffb0a6'], flower: ['Hoa trắng', '#ffffff'], flowerCenter: ['Nhụy vàng', '#ffd23f'],
    },
  },
  {
    name: 'Dép thể thao Cross Strap Unisex', type: 'Dép thể thao', who: 'Unisex',
    desc: 'Hai quai bắt chéo chữ X giữ chân chắc chắn, đinh tán và huy hiệu thể thao.',
    bg: ['#e6e9ee', '#ffe7d4'], accentUI: '#ff7a1a',
    width: 1.0, soleT: 0.2, heelExtra: 0.05, toeSpring: 0.05,
    layers: [{ part: 'Đế ngoài', mat: 'outsole', f: 0.32 }, { part: 'Đế giữa', mat: 'midsole', f: 0.68 }], rimMat: 'midsole',
    straps: [
      { part: 'Quai chéo cam', mat: 'strapA', xa: 0.02, xb: 0.62, hu: 0.11, hv: 0.04, e: 0.3, height: 0.34 },
      { part: 'Quai chéo đen', mat: 'strapB', xa: 0.62, xb: 0.02, hu: 0.11, hv: 0.04, e: 0.3, height: 0.34, lift: 0.075 },
    ],
    decals: [{ name: 'Huy hiệu', mat: 'badge', poly: POLY.badge, strap: 1, size: 0.17, h: 0.03 }],
    rivets: true,
    colors: {
      outsole: ['Đế ngoài đen', '#262a33'], midsole: ['Đế giữa xám', '#8c99a8'], footbed: ['Lót chân xám đậm', '#454b59'],
      strapA: ['Quai cam', '#ff7a1a'], strapB: ['Quai đen', '#262a33'], badge: ['Huy hiệu vàng', '#ffd23f'], rivet: ['Đinh tán bạc', '#d3d8e2'],
    },
  },
  {
    name: 'Dép đúc Foam Walk Unisex', type: 'Dép đúc', who: 'Unisex',
    desc: 'Đúc liền khối từ xốp nhẹ, quai có lỗ thoáng khí, lót chân hạt massage.',
    bg: ['#dff4ff', '#effbe0'], accentUI: '#1f9bd6',
    width: 1.02, soleT: 0.24, heelExtra: 0.06, toeSpring: 0.06, toeRidge: 0.035, nubs: true,
    layers: [{ part: 'Đế ngoài', mat: 'outsole', f: 0.2 }, { part: 'Thân dép', mat: 'foam', f: 0.8 }], rimMat: 'foam',
    straps: [{ part: 'Quai đúc', mat: 'foam', xa: 0.36, xb: 0.36, hu: 0.28, hv: 0.065, e: 0.4, height: 0.37 }],
    decals: [-1, 0, 1].flatMap((i) => [-1, 1].map((j) => ({ name: 'Lỗ thoáng khí', mat: 'hole', poly: POLY.hole, pc: j * 0.12, qc: i * 0.17, size: 0.1, h: 0.006 }))),
    colors: {
      outsole: ['Đế ngoài xanh đậm', '#1f7fb0'], foam: ['Xốp xanh trời', '#5ec8f2'], footbed: ['Lót chân xanh nhạt', '#9fe0fb'],
      nub: ['Hạt massage trắng', '#ffffff'], hole: ['Lỗ thoáng', '#1f6d96'],
    },
  },
  {
    name: 'Dép đi biển Ocean Slide Unisex', type: 'Dép đi biển', who: 'Unisex',
    desc: 'Đế ba lớp cát - bọt sóng - biển xanh, quai họa tiết sóng và sao biển.',
    bg: ['#d8f6ff', '#fff1d6'], accentUI: '#0fa3b1',
    width: 1.0, soleT: 0.21, heelExtra: 0.04, toeSpring: 0.05,
    layers: [
      { part: 'Đế cát', mat: 'sand', f: 0.3 }, { part: 'Đế bọt sóng', mat: 'foam', f: 0.25 }, { part: 'Đế biển', mat: 'sea', f: 0.45 },
    ], rimMat: 'sea',
    straps: [{ part: 'Quai ngọc lam', mat: 'strap', xa: 0.37, xb: 0.37, hu: 0.27, hv: 0.055, e: 0.3, height: 0.36 }],
    decals: [
      { name: 'Sóng biển', mat: 'wave', poly: POLY.wave, pc: 0.12, size: 0.62, h: 0.03 },
      { name: 'Sao biển', mat: 'starfish', poly: POLY.star, pc: -0.09, size: 0.24, h: 0.03 },
    ],
    colors: {
      sand: ['Đế cát', '#f2d29b'], foam: ['Đế bọt trắng', '#ffffff'], sea: ['Đế xanh biển', '#2ea3f2'], footbed: ['Lót chân xanh nước', '#c4f1ff'],
      strap: ['Quai ngọc lam', '#14b8a6'], wave: ['Sóng trắng', '#ffffff'], starfish: ['Sao biển cam', '#ff8a3d'],
    },
  },
];

// ───────────────────────── Chạy ─────────────────────────
writeCategory({ outDir: OUT_DIR, items: SLIDES, build: buildSlide, html: process.argv.includes('--html'), title: 'Dép thể thao', icon: '🩴' });
