#!/usr/bin/env node
// Tạo các mẫu balo thể thao 3D phong cách hoạt hình (cartoon).
// Đầu ra trong thư mục "Images/Balo thể thao":
//   - WBDTT_<tên balo>.glb  : mô hình 3D chuẩn glTF, dùng được trên web (three.js, <model-viewer>, ...)
// Mặt trước balo hướng về +Z, chiều cao theo +Y.
// Chạy lại:  node scripts/tao-balo-3d.mjs
// Tạo kèm trang xem thử (.html + index.html):  node scripts/tao-balo-3d.mjs --html

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PI, sgnPow, lerp, clamp, blob, Model, decal, sweep, writeCategory } from './lib-3d.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'Images', 'Balo thể thao');

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Siêu elip có thể "đặt điểm" lên mặt trước/sau/trên
class SE {
  constructor(c, r, e1, e2) { Object.assign(this, { c, r, e1, e2 }); }
  F(x, y, z) {
    const [a, b, d] = this.r, { e1, e2 } = this;
    return Math.pow(Math.pow(Math.abs(x / a), 2 / e2) + Math.pow(Math.abs(z / d), 2 / e2), e2 / e1) + Math.pow(Math.abs(y / b), 2 / e1);
  }
  // z của mặt trước (side = 1) hoặc mặt sau (side = -1) tại (x, y)
  surfZ(x, y, side) {
    const [a, b, d] = this.r, { e1, e2 } = this;
    const t = 1 - Math.pow(Math.min(1, Math.abs((y - this.c[1]) / b)), 2 / e1);
    const A = Math.pow(Math.max(t, 0), e1 / e2) - Math.pow(Math.min(1, Math.abs((x - this.c[0]) / a)), 2 / e2);
    return this.c[2] + side * d * Math.pow(Math.max(A, 0), e2 / 2);
  }
  topY(x, z) {
    const [a, b, d] = this.r, { e1, e2 } = this;
    const s = Math.pow(Math.abs((x - this.c[0]) / a), 2 / e2) + Math.pow(Math.abs((z - this.c[2]) / d), 2 / e2);
    return this.c[1] + b * Math.pow(Math.max(0, 1 - Math.pow(s, e2 / e1)), e1 / 2);
  }
  normalAt(p) {
    const h = 1e-4, [x, y, z] = sub(p, this.c);
    return norm([this.F(x + h, y, z) - this.F(x - h, y, z), this.F(x, y + h, z) - this.F(x, y - h, z), this.F(x, y, z + h) - this.F(x, y, z - h)]);
  }
  pt(x, y, side = 1, off = 0) {
    const p = [x, y, this.surfZ(x, y, side)];
    if (!off) return p;
    const n = this.normalAt(p);
    return [p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off];
  }
}

// Ống/dải quét bám theo mặt trước/sau của một siêu elip
function surfStrip(se, side, path, { off = 0, closed = false, n = 64, m = 12, taper = 0.04, section }) {
  const offAt = typeof off === 'function' ? off : () => off;
  const P = (s) => { const [x, y] = path(s); return se.pt(x, y, side, offAt(s)); };
  const wrap = (s) => (closed ? ((s % 1) + 1) % 1 : clamp(s, 0, 1));
  return sweep({
    n, m, closed,
    frame: (s) => {
      const c = P(s);
      const T = norm(sub(P(wrap(s + 1e-3)), P(wrap(s - 1e-3))));
      const [x, y] = path(s);
      const N = se.normalAt([x, y, se.surfZ(x, y, side)]);
      const V = norm(sub(N, T.map((t) => t * dot(N, T))));
      return { c, U: norm(cross(V, T)), V };
    },
    section: (be, s) => {
      const rf = closed || !taper ? 1 : Math.pow(clamp(Math.min(s, 1 - s) / taper, 0, 1), 0.5);
      const [u, v] = section(be);
      return [u * rf, v * rf];
    },
  });
}
const circ = (r) => (be) => [r * Math.cos(be), r * Math.sin(be)];
const flat = (hu, hv, e = 0.4) => (be) => [hu * sgnPow(Math.cos(be), e), hv * sgnPow(Math.sin(be), e)];

// ───────────────────────── Dựng một chiếc balo ─────────────────────────
function buildBag(c) {
  const M = new Model();
  for (const [key, [name, hex]] of Object.entries(c.colors)) M.mat(key, name, hex);
  const { W, H, D } = c.size;
  const a = W / 2;
  const body = new SE([0, H / 2, 0], [a, H / 2, D / 2], c.e1, c.e2);

  // ── 1. Thân balo + đáy
  M.add('Thân balo', 'body', blob({ c: body.c, r: body.r, e1: c.e1, e2: c.e2, nu: 56, nv: 40 }));
  M.add('Đáy balo', 'bottom', blob({ c: [0, H * 0.075, 0], r: [a * 1.025, H * 0.085, D / 2 * 1.04], e1: 0.35, e2: c.e2, nu: 56, nv: 20 }));

  // ── 2. Khóa kéo ngăn chính (hình chữ U ngược trên mặt trước)
  const zipY0 = c.zipY0 ?? 0.3, zipY1 = c.zipY1 ?? 0.9;
  const mainZip = (s) => { const th = PI * s; return [a * 0.84 * sgnPow(Math.cos(th), 0.45), H * lerp(zipY0, zipY1, Math.pow(Math.sin(th), 0.45))]; };
  M.add('Viền khóa kéo', 'trim', surfStrip(body, 1, mainZip, { off: 0, section: flat(0.04, 0.008), n: 90, m: 12 }));
  M.add('Khóa kéo', 'zipper', surfStrip(body, 1, mainZip, { off: 0.008, section: circ(0.016), n: 90, m: 10 }));
  const pull = (se, pathFn, s, part = 'Đầu kéo') => {
    const [x, y] = pathFn(s), p = se.pt(x, y, 1, 0.03);
    M.add(part, 'pull', blob({ c: [p[0], p[1] - 0.06, p[2] + 0.012], r: [0.026, 0.06, 0.012], e1: 0.5, e2: 0.5, nu: 14, nv: 10 }));
    M.add(part, 'zipper', blob({ c: p, r: [0.024, 0.024, 0.018], nu: 12, nv: 8 }));
  };
  pull(body, mainZip, 0.2); pull(body, mainZip, 0.8);

  // ── 3. Túi trước
  const pockets = [];
  for (const pk of c.pockets || []) {
    const cy = H * pk.y, zf = body.surfZ(0, cy, 1);
    const se = new SE([0, cy, zf - pk.d * 0.45], [a * pk.w, H * pk.h, pk.d], pk.e1 ?? 0.45, pk.e2 ?? 0.5);
    M.add(pk.part, pk.mat, blob({ c: se.c, r: se.r, e1: se.e1, e2: se.e2, nu: 44, nv: 28 }));
    if (pk.zip !== false) {
      const zp = (s) => { const th = PI * s; return [se.r[0] * 0.8 * sgnPow(Math.cos(th), 0.5), cy + se.r[1] * lerp(-0.1, 0.7, Math.pow(Math.sin(th), 0.5))]; };
      M.add('Viền khóa kéo', 'trim', surfStrip(se, 1, zp, { section: flat(0.032, 0.007), n: 70, m: 12 }));
      M.add('Khóa kéo', 'zipper', surfStrip(se, 1, zp, { off: 0.007, section: circ(0.014), n: 70, m: 10 }));
      pull(se, zp, 0.22);
    }
    pockets.push(se);
  }

  // ── 4. Túi hông đựng bình nước
  if (c.sidePockets) {
    for (const sd of [-1, 1]) {
      const pc = [sd * (a * 0.93), H * 0.27, 0];
      M.add('Túi hông', 'side', blob({ c: pc, r: [0.11, H * 0.19, D * 0.4], e1: 0.45, e2: 0.7, nu: 32, nv: 20 }));
      // viền thun miệng túi
      const ring = (s) => [pc[0] + sd * 0.035 + 0.1 * Math.cos(2 * PI * s), pc[1] + H * 0.15, D * 0.36 * Math.sin(2 * PI * s)];
      M.add('Viền túi hông', 'accent', sweep({
        n: 48, m: 10, closed: true,
        frame: (s) => { const cc = ring(s), T = norm(sub(ring(s + 1e-3), ring(s - 1e-3))); const U = [0, 1, 0]; return { c: cc, U, V: norm(cross(T, U)) }; },
        section: circ(0.022),
      }));
    }
  }

  // ── 5. Nắp chụp đầu (balo du lịch)
  if (c.lid) {
    M.add('Nắp balo', 'lid', blob({ c: [0, H * 0.93, D * 0.03], r: [a * 1.04, H * 0.11, D / 2 * 1.1], e1: 0.5, e2: c.e2, nu: 48, nv: 22 }));
    for (const sx of [-0.45, 0.45]) {
      const lp = (s) => [a * sx, H * lerp(0.95, 0.66, s)];
      M.add('Dây nắp', 'strap', surfStrip(body, 1, lp, { off: (s) => 0.012 + 0.05 * Math.pow(1 - s, 3), section: flat(0.045, 0.01), n: 30, m: 12, taper: 0 }));
      const p = body.pt(a * sx, H * 0.7, 1, 0.03);
      M.add('Khóa cài', 'buckle', blob({ c: p, r: [0.065, 0.045, 0.02], e1: 0.35, e2: 0.35, nu: 16, nv: 10 }));
    }
  }

  // ── 6. Dây nén ngang (compression)
  for (const cy of c.compression || []) {
    const cp = (s) => [lerp(-a * 0.99, a * 0.99, s), H * cy];
    M.add('Dây nén', 'strap', surfStrip(body, 1, cp, { off: 0.014, section: flat(0.032, 0.009), n: 60, m: 12, taper: 0.02 }));
    const p = body.pt(a * 0.45, H * cy, 1, 0.03);
    M.add('Khóa cài', 'buckle', blob({ c: p, r: [0.06, 0.04, 0.02], e1: 0.35, e2: 0.35, nu: 16, nv: 10 }));
  }

  // ── 7. Dây chun đan chéo (balo chạy bộ)
  if (c.bungee) {
    const pts = [];
    const zig = 5;
    for (let i = 0; i <= zig; i++) pts.push([(i % 2 ? 1 : -1) * a * 0.62, H * lerp(0.62, 0.2, i / zig)]);
    const bp = (s) => {
      const f = clamp(s, 0, 1) * zig, i = Math.min(zig - 1, Math.floor(f)), t = f - i;
      return [lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t)];
    };
    M.add('Dây chun', 'accent', surfStrip(pockets[0] ?? body, 1, bp, { off: 0.012, section: circ(0.014), n: 120, m: 8, taper: 0.01 }));
    for (const [x, y] of pts) M.add('Móc dây chun', 'zipper', blob({ c: (pockets[0] ?? body).pt(x, y, 1, 0.012), r: [0.03, 0.03, 0.02], nu: 12, nv: 8 }));
  }

  // ── 8. Hình dán / logo / sọc phản quang
  for (const d of c.decals || []) {
    const se = d.on === 'pocket' ? pockets[d.pocket ?? 0] : body;
    decal(M, d.name, d.mat, d.poly, (p, q, off) => se.pt(d.x * a + p * d.size, H * d.y + q * d.size, 1, off),
      { offIn: 0.003, offOut: d.h ?? 0.02, maxEdge: 0.06 / d.size, ref: se.c });
  }

  // ── 9. Quai xách trên đỉnh
  {
    const z0 = -D * 0.12;
    const hp = (s) => { const x = lerp(-0.14, 0.14, s); return [x, body.topY(x, z0) - 0.03 + 0.14 * Math.pow(Math.sin(PI * s), 0.7), z0]; };
    M.add('Quai xách', 'strap', sweep({
      n: 40, m: 16,
      frame: (s) => { const cc = hp(s), T = norm(sub(hp(clamp(s + 1e-3, 0, 1)), hp(clamp(s - 1e-3, 0, 1)))); const U = [0, 0, 1]; return { c: cc, U, V: norm(cross(T, U)) }; },
      section: (be) => [0.035 * sgnPow(Math.cos(be), 0.6), 0.018 * sgnPow(Math.sin(be), 0.6)],
    }));
  }

  // ── 10. Đệm lưng + quai đeo vai
  const backPad = [0, H * 0.55, body.surfZ(0, H * 0.55, -1)];
  M.add('Đệm lưng', 'pad', blob({ c: backPad, r: [a * 0.62, H * 0.3, 0.055], e1: 0.5, e2: 0.5, nu: 36, nv: 24 }));
  for (const sd of [-1, 1]) {
    const sp = (s) => [sd * a * lerp(0.3, 0.55, Math.pow(s, 1.4)), H * lerp(0.92, 0.1, s)];
    const hv = 0.03;
    M.add('Quai đeo vai', 'strap', surfStrip(body, -1, sp, { off: (s) => hv + 0.06 + 0.13 * Math.pow(Math.sin(PI * s), 0.8), section: flat(c.strapW ?? 0.1, hv, 0.45), n: 60, m: 16, taper: 0.03 }));
    const [x, y] = sp(0.78);
    M.add('Khóa chỉnh quai', 'buckle', blob({ c: body.pt(x, y, -1, hv * 2 + 0.06 + 0.13 * Math.pow(Math.sin(PI * 0.78), 0.8)), r: [0.075, 0.04, 0.022], e1: 0.35, e2: 0.35, nu: 16, nv: 10 }));
  }

  // ── 11. Thu nhỏ phần trên cho dáng balo, đặt chạm đất
  const tx = c.taper ?? 0.1, tz = c.taperZ ?? 0.15;
  M.deform((x, y, z) => { const k = clamp(y / H, 0, 1.2); return [x * (1 - tx * k), y, z * (1 - tz * k)]; });
  const { mn, mx } = M.bounds();
  M.deform((x, y, z) => [x - (mn[0] + mx[0]) / 2, y - mn[1], z]);
  return M;
}

// ───────────────────────── Hình dán 2D ─────────────────────────
const rrect = (w, h, r = 0.25, n = 8) => {
  const pts = [];
  const cs = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, PI / 2], [-w / 2 + r, -h / 2 + r, PI], [w / 2 - r, -h / 2 + r, 1.5 * PI]];
  for (const [cx, cy, a0] of cs) for (let i = 0; i <= n; i++) { const t = a0 + (i / n) * (PI / 2); pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
  return pts;
};
const POLY = {
  // quả tạ: thanh ngang dài, hai bánh tạ hai bên
  dumbbell: [[-0.5, -0.1], [-0.42, -0.1], [-0.42, -0.28], [-0.24, -0.28], [-0.24, -0.05], [0.24, -0.05], [0.24, -0.28], [0.42, -0.28], [0.42, -0.1], [0.5, -0.1], [0.5, 0.1], [0.42, 0.1], [0.42, 0.28], [0.24, 0.28], [0.24, 0.05], [-0.24, 0.05], [-0.24, 0.28], [-0.42, 0.28], [-0.42, 0.1], [-0.5, 0.1]],
  bolt: [[-0.2, 0.5], [0.25, 0.5], [0.05, 0.1], [0.3, 0.1], [-0.2, -0.6], [-0.05, -0.1], [-0.3, -0.1]],
  mountain: [[-0.5, -0.3], [-0.15, 0.25], [0.0, 0.05], [0.15, 0.38], [0.5, -0.3]],
  star: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.2 : 0.5, an = PI / 2 + (i * PI) / 5; return [r * Math.cos(an), r * Math.sin(an)]; }),
  chevron: [[-0.5, 0.3], [0, -0.1], [0.5, 0.3], [0.5, 0.05], [0, -0.35], [-0.5, 0.05]],
  heart: Array.from({ length: 48 }, (_, i) => {
    const t = (i / 48) * 2 * PI;
    return [0.032 * 16 * Math.pow(Math.sin(t), 3), 0.032 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
  }),
  patch: rrect(1, 0.62, 0.2),
  stripe: rrect(1, 0.12, 0.05),
};

// ───────────────────────── 5 mẫu balo ─────────────────────────
const BAGS = [
  {
    name: 'Balo Gym Active 20L', type: 'Balo gym', who: '20L',
    desc: 'Ngăn đựng giày riêng phía dưới, túi hông để bình nước, logo quả tạ nổi bật.',
    bg: ['#e8ecf2', '#f2ffd9'], accentUI: '#6a9c12',
    size: { W: 1.0, H: 1.35, D: 0.5 }, e1: 0.32, e2: 0.45, zipY0: 0.42,
    pockets: [{ part: 'Ngăn đựng giày', mat: 'pocket', y: 0.24, w: 0.9, h: 0.15, d: 0.2 }],
    sidePockets: true,
    decals: [
      { name: 'Miếng logo', mat: 'accent', poly: POLY.patch, x: 0, y: 0.66, size: 0.36, h: 0.012 },
      { name: 'Logo quả tạ', mat: 'logo', poly: POLY.dumbbell, x: 0, y: 0.66, size: 0.26, h: 0.028 },
    ],
    colors: {
      body: ['Thân xám than', '#2f3542'], bottom: ['Đáy đen', '#1b1e25'], pocket: ['Ngăn giày xám', '#454e62'],
      trim: ['Viền khóa xanh chanh', '#c6ff3d'], zipper: ['Khóa kéo đen', '#15171c'], pull: ['Đầu kéo xanh chanh', '#c6ff3d'],
      side: ['Túi hông xanh chanh', '#a8e01f'], accent: ['Viền xanh chanh', '#c6ff3d'], logo: ['Quả tạ đen', '#1b1e25'],
      strap: ['Quai đen', '#1b1e25'], buckle: ['Khóa bạc', '#d3d8e2'], pad: ['Đệm lưng xám', '#454e62'],
    },
  },
  {
    name: 'Balo chạy bộ Run Pack 10L', type: 'Balo chạy bộ', who: '10L',
    desc: 'Dáng thon gọn ôm lưng, dây chun đan chéo giữ áo khoác, sọc phản quang chạy đêm.',
    bg: ['#ffe3d9', '#dff6ff'], accentUI: '#ff5a36',
    size: { W: 0.78, H: 1.3, D: 0.34 }, e1: 0.4, e2: 0.5, zipY0: 0.55, taper: 0.14, strapW: 0.085,
    pockets: [{ part: 'Túi lưới trước', mat: 'pocket', y: 0.4, w: 0.8, h: 0.27, d: 0.12, zip: false }],
    bungee: true,
    decals: [
      { name: 'Sọc phản quang', mat: 'reflect', poly: POLY.stripe, x: 0, y: 0.76, size: 0.5, h: 0.012 },
      { name: 'Sọc phản quang', mat: 'reflect', poly: POLY.stripe, x: 0, y: 0.7, size: 0.5, h: 0.012 },
      { name: 'Tia chớp', mat: 'logo', poly: POLY.bolt, x: 0, y: 0.85, size: 0.13, h: 0.02 },
    ],
    colors: {
      body: ['Thân cam san hô', '#ff5a36'], bottom: ['Đáy xám đậm', '#26303d'], pocket: ['Túi lưới cam nhạt', '#ff8a66'],
      trim: ['Viền khóa xám', '#26303d'], zipper: ['Khóa kéo đen', '#15171c'], pull: ['Đầu kéo xanh', '#2ec4f1'],
      accent: ['Dây chun xanh', '#2ec4f1'], reflect: ['Sọc phản quang', '#f4f6fb'], logo: ['Tia chớp vàng', '#ffe14d'],
      strap: ['Quai xám đậm', '#26303d'], buckle: ['Khóa xanh', '#2ec4f1'], pad: ['Đệm lưng xám', '#3a4656'],
    },
  },
  {
    name: 'Balo du lịch Sport Travel 30L', type: 'Balo du lịch', who: '30L',
    desc: 'Dung tích lớn, nắp chụp có dây cài, dây nén ngang giữ đồ gọn gàng.',
    bg: ['#dbefff', '#fff1d1'], accentUI: '#264653',
    size: { W: 1.1, H: 1.6, D: 0.62 }, e1: 0.3, e2: 0.45, zipY0: 0.38, zipY1: 0.8, taper: 0.08,
    lid: true, compression: [0.56], sidePockets: true,
    pockets: [{ part: 'Túi trước', mat: 'pocket', y: 0.24, w: 0.7, h: 0.15, d: 0.2 }],
    decals: [{ name: 'Logo núi', mat: 'logo', poly: POLY.mountain, on: 'pocket', x: 0, y: 0.26, size: 0.3, h: 0.025 }],
    colors: {
      body: ['Thân xanh rêu đậm', '#264653'], bottom: ['Đáy đen xanh', '#1b2a33'], pocket: ['Túi trước xanh ngọc', '#2a9d8f'],
      lid: ['Nắp vàng mù tạt', '#e9c46a'], trim: ['Viền khóa vàng', '#e9c46a'], zipper: ['Khóa kéo đen', '#15171c'],
      pull: ['Đầu kéo cam', '#f4a261'], side: ['Túi hông xanh ngọc', '#2a9d8f'], accent: ['Viền thun cam', '#f4a261'],
      logo: ['Núi vàng', '#e9c46a'], strap: ['Dây đen xanh', '#1b2a33'], buckle: ['Khóa cam', '#f4a261'], pad: ['Đệm lưng xanh', '#33596a'],
    },
  },
  {
    name: 'Balo đi học Urban Sport 18L', type: 'Balo đi học', who: '18L',
    desc: 'Gọn gàng cho đi học, đi chơi: túi trước to, huy hiệu ngôi sao, màu tươi sáng.',
    bg: ['#dce8ff', '#fff4cf'], accentUI: '#3a86ff',
    size: { W: 0.98, H: 1.3, D: 0.46 }, e1: 0.36, e2: 0.48, zipY0: 0.5,
    pockets: [{ part: 'Túi trước', mat: 'pocket', y: 0.32, w: 0.74, h: 0.2, d: 0.18, e1: 0.4, e2: 0.45 }],
    sidePockets: true,
    decals: [
      { name: 'Huy hiệu', mat: 'patch', poly: POLY.patch, on: 'pocket', x: 0, y: 0.27, size: 0.24, h: 0.012 },
      { name: 'Ngôi sao', mat: 'logo', poly: POLY.star, on: 'pocket', x: 0, y: 0.27, size: 0.16, h: 0.028 },
      { name: 'Sọc chữ V', mat: 'accent', poly: POLY.chevron, x: 0, y: 0.75, size: 0.3, h: 0.015 },
    ],
    colors: {
      body: ['Thân xanh dương', '#3a86ff'], bottom: ['Đáy xanh đen', '#1d2b53'], pocket: ['Túi trước vàng', '#ffbe0b'],
      trim: ['Viền khóa trắng', '#ffffff'], zipper: ['Khóa kéo xanh đen', '#1d2b53'], pull: ['Đầu kéo hồng', '#ff006e'],
      side: ['Túi hông xanh đen', '#1d2b53'], accent: ['Sọc hồng', '#ff006e'], patch: ['Huy hiệu trắng', '#ffffff'],
      logo: ['Ngôi sao hồng', '#ff006e'], strap: ['Quai xanh đen', '#1d2b53'], buckle: ['Khóa vàng', '#ffbe0b'], pad: ['Đệm lưng xanh', '#2a5fc0'],
    },
  },
  {
    name: 'Balo thể thao Mini Fit 12L', type: 'Balo thể thao', who: '12L',
    desc: 'Nhỏ xinh tròn trịa, nhẹ tênh cho buổi tập ngắn, túi trước tròn và ngôi sao vàng.',
    bg: ['#ece5ff', '#dcfaff'], accentUI: '#7b5cff',
    size: { W: 0.88, H: 1.08, D: 0.42 }, e1: 0.6, e2: 0.6, zipY0: 0.45, zipY1: 0.9, taper: 0.06, taperZ: 0.1, strapW: 0.085,
    pockets: [{ part: 'Túi trước tròn', mat: 'pocket', y: 0.33, w: 0.62, h: 0.22, d: 0.16, e1: 0.8, e2: 0.8 }],
    decals: [{ name: 'Ngôi sao', mat: 'logo', poly: POLY.star, on: 'pocket', x: 0, y: 0.31, size: 0.22, h: 0.028 }],
    colors: {
      body: ['Thân tím lilac', '#b8a1ff'], bottom: ['Đáy tím đậm', '#5a4bb0'], pocket: ['Túi trước xanh ngọc', '#7bdff2'],
      trim: ['Viền khóa trắng', '#ffffff'], zipper: ['Khóa kéo tím đậm', '#3d2f8f'], pull: ['Đầu kéo vàng', '#ffd23f'],
      logo: ['Ngôi sao vàng', '#ffd23f'], strap: ['Quai tím đậm', '#5a4bb0'], buckle: ['Khóa vàng', '#ffd23f'], pad: ['Đệm lưng tím', '#9a83f0'],
    },
  },
];

// ───────────────────────── Chạy ─────────────────────────
writeCategory({ outDir: OUT_DIR, items: BAGS, build: buildBag, html: process.argv.includes('--html'), title: 'Balo thể thao', icon: '🎒' });
