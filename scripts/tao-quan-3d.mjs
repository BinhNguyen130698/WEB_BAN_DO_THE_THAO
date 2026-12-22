#!/usr/bin/env node
// Tạo các mẫu quần thể thao 3D phong cách hoạt hình (cartoon).
// Đầu ra trong thư mục "Images/Quần thể thao":
//   - WBDTT_<tên quần>.glb  : mô hình 3D chuẩn glTF, dùng được trên web (three.js, <model-viewer>, ...)
// Quần đứng thẳng: chiều cao theo +Y, mặt trước hướng về +Z.
// Chạy lại:  node scripts/tao-quan-3d.mjs
// Tạo kèm trang xem thử (.html + index.html):  node scripts/tao-quan-3d.mjs --html

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PI, lerp, clamp, blob, Model, decal, sweep, writeCategory, sub, cross, norm, interp, tube3, loft, disk } from './lib-3d.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'Images', 'Quần thể thao');

// ───────────────────────── Dựng một chiếc quần ─────────────────────────
function buildPants(c) {
  const M = new Model();
  for (const [key, [name, hex]] of Object.entries(c.colors)) M.mat(key, name, hex);

  const puff = c.puff ?? 1;
  const rise = c.rise ?? 0.75;
  const legLen = c.legLen;
  const crotchY = legLen + 0.05;
  const waistY = crotchY + rise;
  const legX = c.legX ?? 0.23;
  const splay = c.splay ?? 0.05;
  const legKeys = c.legKeys.map(([t, rx, rz]) => [t, rx * puff, rz * puff]);
  const [rxTop, rzTop] = interp(legKeys, 0);
  const W0 = (c.waistW ?? 0.42) * puff, D0 = (c.waistD ?? 0.27) * puff;
  const HW = (c.hipW ?? 0.5) * puff, HD = (c.hipD ?? 0.33) * puff;
  const pelvisKeys = [[0, W0, D0], [rise * 0.3, HW * 0.98, HD * 0.97], [rise * 0.58, HW, HD], [rise, legX + rxTop + 0.012, Math.max(rzTop + 0.01, HD * 0.92)]];

  // Bề mặt hông (cx = 0) và ống quần
  const pel = (y) => interp(pelvisKeys, waistY - y);
  const pelvisPt = (y, ang, off = 0) => {
    const [rx, rz] = pel(y), n = norm([Math.cos(ang) / rx, 0, Math.sin(ang) / rz]);
    return [rx * Math.cos(ang) + n[0] * off, y, rz * Math.sin(ang) + n[2] * off];
  };
  const legC = (side, y) => side * (legX + splay * Math.max(0, crotchY - y));
  const legR = (y) => interp(legKeys, (crotchY - y) / legLen);
  const legPt = (side, y, ang, off = 0) => {
    const [rx, rz] = legR(y), n = norm([Math.cos(ang) / rx, 0, Math.sin(ang) / rz]);
    return [legC(side, y) + rx * Math.cos(ang) + n[0] * off, y, rz * Math.sin(ang) + n[2] * off];
  };
  // điểm trên mặt quần theo chiều dọc: phía trên đáy quần là phần hông, dưới là ống
  const bodyPt = (side, y, ang, off = 0) => (y >= crotchY ? pelvisPt(y, ang, off) : legPt(side, y, ang, off));
  const outer = (side) => (side > 0 ? 0 : PI);

  // ── 1. Phần hông + đáy
  const yBot = crotchY - 0.06;
  M.add('Thân quần', 'fabric', loft(48, 40, (u, v) => pelvisPt(lerp(yBot, waistY, v), u * 2 * PI), (u, v) => [0, lerp(yBot, waistY, v), 0]));
  M.add('Thân quần', 'fabric', disk(48, (u) => pelvisPt(yBot, u * 2 * PI), [0, yBot - 0.02, 0], -1));

  // ── 2. Hai ống quần
  const yTop = crotchY + 0.2, yHem = crotchY - legLen;
  for (const side of [-1, 1]) {
    M.add('Ống quần', 'fabric', loft(36, 60, (u, v) => legPt(side, lerp(yHem, yTop, v), u * 2 * PI), (u, v) => { const y = lerp(yHem, yTop, v); return [legC(side, y), y, 0]; }));
    const yl = yHem + 0.03;
    const [rx, rz] = legR(yl);
    M.add('Lòng ống quần', 'lining', disk(36, (u) => [legC(side, yl) + rx * 0.96 * Math.cos(u * 2 * PI), yl, rz * 0.96 * Math.sin(u * 2 * PI)], [legC(side, yl), yl + 0.01, 0], -1));
    // viền gấu / bo gấu
    const hemBand = (part, mat, yC, h, t) => M.add(part, mat, sweep({
      n: 48, m: 14, closed: true,
      frame: (s) => { const ang = s * 2 * PI, p = legPt(side, yC, ang, t * 0.55), [rx2, rz2] = legR(yC); return { c: p, U: norm([Math.cos(ang) / rx2, 0, Math.sin(ang) / rz2]), V: [0, 1, 0] }; },
      section: (be) => [t * Math.sign(Math.cos(be)) * Math.pow(Math.abs(Math.cos(be)), 0.4), (h / 2) * Math.sign(Math.sin(be)) * Math.pow(Math.abs(Math.sin(be)), 0.4)],
    }));
    if (c.cuff) {
      hemBand('Bo gấu', 'cuff', yHem + c.cuff / 2, c.cuff, 0.03);
      for (const k of [0.3, 0.7]) hemBand('Gân bo gấu', 'cuffRib', yHem + c.cuff * k, 0.012, 0.038);
    } else if (c.hemTrim) hemBand('Viền gấu', c.hemTrim, yHem + 0.02, 0.04, 0.018);
    // xẻ tà (quần chạy bộ)
    if (c.split) {
      const ang0 = outer(side);
      decal(M, 'Xẻ tà', c.split, [[-0.5, 0], [0.5, 0], [0, 1]], (p, q, off) => legPt(side, yHem + 0.035 + q * 0.14, ang0 + p * 0.5, off), { offIn: 0.003, offOut: 0.016, maxEdge: 0.15, ref: [legC(side, yHem), yHem, 0] });
    }
  }

  // ── 3. Váy xếp ly (quần váy tennis)
  let skirtPt = null;
  if (c.skirt) {
    const sk = c.skirt, yS0 = waistY - 0.06, yS1 = waistY - sk.len, nP = sk.pleats;
    const skPt = (y, ang, off = 0) => {
      const t = (yS0 - y) / (yS0 - yS1);
      const [rx, rz] = pel(Math.max(y, yBot));
      const fl = lerp(1.03, sk.flare, Math.pow(t, 0.9));
      const f = (ang / (2 * PI)) * nP, tri = Math.abs(2 * (f - Math.floor(f)) - 1) * 2 - 1;
      const k = fl * (1 + sk.depth * Math.pow(t, 0.8) * tri) + off;
      const baseRx = Math.max(rx, HW), baseRz = Math.max(rz, HD);
      return [baseRx * k * Math.cos(ang), y, baseRz * k * Math.sin(ang)];
    };
    skirtPt = skPt;
    M.add('Váy xếp ly', 'fabric', loft(nP * 4, 30, (u, v) => skPt(lerp(yS1, yS0, v), u * 2 * PI), (u, v) => [0, lerp(yS1, yS0, v), 0]));
    M.add('Viền váy', sk.trim, loft(nP * 4, 2, (u, v) => skPt(lerp(yS1 - 0.005, yS1 + 0.07, v), u * 2 * PI, 0.012), (u, v) => [0, yS1, 0]));
    M.add('Viền váy', sk.trim2, loft(nP * 4, 2, (u, v) => skPt(lerp(yS1 + 0.1, yS1 + 0.14, v), u * 2 * PI, 0.012), (u, v) => [0, yS1, 0]));
  }

  // ── 4. Cạp quần + miệng quần
  const bandH = c.bandH ?? 0.13;
  const yBand = waistY - bandH / 2 + 0.015;
  M.add('Cạp quần', 'band', sweep({
    n: 64, m: 14, closed: true,
    frame: (s) => { const ang = s * 2 * PI, [rx, rz] = pel(yBand); return { c: pelvisPt(yBand, ang, 0.02), U: norm([Math.cos(ang) / rx, 0, Math.sin(ang) / rz]), V: [0, 1, 0] }; },
    section: (be) => [0.035 * Math.sign(Math.cos(be)) * Math.pow(Math.abs(Math.cos(be)), 0.4), (bandH / 2) * Math.sign(Math.sin(be)) * Math.pow(Math.abs(Math.sin(be)), 0.4)],
  }));
  if (c.bandRibs) for (const k of [0.3, 0.7]) {
    const yr = waistY - bandH + 0.015 + bandH * k;
    M.add('Gân cạp', 'bandRib', sweep({
      n: 64, m: 8, closed: true,
      frame: (s) => { const ang = s * 2 * PI, [rx, rz] = pel(yr); return { c: pelvisPt(yr, ang, 0.055), U: norm([Math.cos(ang) / rx, 0, Math.sin(ang) / rz]), V: [0, 1, 0] }; },
      section: (be) => [0.008 * Math.cos(be), 0.006 * Math.sin(be)],
    }));
  }
  {
    const yw = waistY - 0.03;
    M.add('Lòng quần', 'lining', disk(48, (u) => pelvisPt(yw, u * 2 * PI, -0.005), [0, yw - 0.01, 0], 1));
  }

  // ── 5. Dây rút
  if (c.drawstring) {
    const zf = pel(waistY - bandH * 0.55)[1];
    for (const sd of [-1, 1]) {
      const x0 = sd * 0.06, y0 = waistY - bandH * 0.55, z0 = zf + 0.05;
      M.add('Lỗ dây rút', 'aglet', blob({ c: [x0, y0, z0 - 0.005], r: [0.025, 0.025, 0.015], nu: 12, nv: 8 }));
      const cp = (s) => [x0 + sd * 0.07 * s * s, y0 - 0.3 * s, z0 + 0.02 * Math.sin(PI * s) + 0.01 * s];
      M.add('Dây rút', 'cord', tube3(cp, 0.014, { n: 24, m: 8 }));
      const e = cp(1);
      M.add('Đầu dây rút', 'aglet', blob({ c: [e[0], e[1] - 0.03, e[2]], r: [0.02, 0.045, 0.02], nu: 12, nv: 8 }));
    }
  }

  // ── 6. Túi chéo hai bên (miệng túi hoặc khóa kéo)
  if (c.pockets) {
    for (const sd of [-1, 1]) {
      const pp = (s) => { const y = lerp(waistY - bandH, waistY - bandH - 0.3, s); const ang = lerp(0.95, 0.28, s); const a2 = sd > 0 ? ang : PI - ang; return pelvisPt(y, a2, 0.008); };
      M.add(c.pockets === 'zip' ? 'Khóa kéo túi' : 'Miệng túi', c.pockets === 'zip' ? 'zipper' : 'trim', tube3(pp, 0.013, { n: 24, m: 8, taper: 0.06 }));
      if (c.pockets === 'zip') M.add('Đầu kéo túi', 'aglet', blob({ c: pp(0.08), r: [0.02, 0.04, 0.012], nu: 12, nv: 8 }));
    }
  }
  // túi sau
  if (c.backPockets) {
    for (const sd of [-1, 1]) {
      const ang0 = -PI / 2 + sd * 0.42, y0 = waistY - bandH - 0.2;
      decal(M, 'Túi sau', 'pocket', [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.3], [0, -0.5], [-0.5, -0.3]], (p, q, off) => pelvisPt(y0 + q * 0.2, ang0 - p * 0.2 / HW, off), { offIn: 0.003, offOut: 0.018, maxEdge: 0.3, ref: [0, y0, 0] });
    }
  }

  // ── 7. Sọc dọc hai bên
  if (c.stripe) {
    for (const side of [-1, 1]) {
      const y1 = waistY - bandH, y0 = yHem + (c.cuff ?? 0.04);
      const sp = (s) => bodyPt(side, lerp(y1, y0, s), outer(side), 0.008);
      M.add('Sọc dọc', 'stripe', sweep({
        n: 70, m: 12,
        frame: (s) => {
          const cc = sp(s), T = norm(sub(sp(clamp(s + 1e-3, 0, 1)), sp(clamp(s - 1e-3, 0, 1))));
          const V = [side, 0, 0], U = norm(cross(V, T));
          return { c: cc, U, V };
        },
        section: (be) => [c.stripe * Math.sign(Math.cos(be)) * Math.pow(Math.abs(Math.cos(be)), 0.3), 0.009 * Math.sign(Math.sin(be)) * Math.pow(Math.abs(Math.sin(be)), 0.3)],
      }));
    }
  }

  // ── 8. Logo trên đùi trái (nhìn từ phía trước)
  if (c.logo) {
    const L = c.logo, side = -1, ang0 = PI / 2 + 0.55;
    // quần váy: logo nằm trên thân váy; các quần khác: trên đùi
    const y0 = skirtPt ? waistY - 0.3 : crotchY - Math.min(0.25, legLen * 0.45);
    const surf = skirtPt ? (y, ang, off) => skirtPt(y, ang, off * 1.6) : (y, ang, off) => legPt(side, y, ang, off);
    const rx = skirtPt ? HW * 1.1 : legR(y0)[0];
    decal(M, 'Logo', 'logo', L.poly, (p, q, off) => surf(y0 + q * L.size, ang0 - (p * L.size) / rx, off), { offIn: 0.003, offOut: 0.02, maxEdge: 0.06 / L.size, ref: [legC(side, y0), y0, 0] });
  }

  // ── 9. Đặt quần chạm đất, căn giữa
  const { mn, mx } = M.bounds();
  M.deform((x, y, z) => [x - (mn[0] + mx[0]) / 2, y - mn[1], z]);
  return M;
}

// ───────────────────────── Hình dán 2D ─────────────────────────
const POLY = {
  bolt: [[-0.2, 0.5], [0.25, 0.5], [0.05, 0.1], [0.3, 0.1], [-0.2, -0.6], [-0.05, -0.1], [-0.3, -0.1]],
  star: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.2 : 0.5, an = PI / 2 + (i * PI) / 5; return [r * Math.cos(an), r * Math.sin(an)]; }),
  heart: Array.from({ length: 40 }, (_, i) => {
    const t = (i / 40) * 2 * PI;
    return [0.032 * 16 * Math.pow(Math.sin(t), 3), 0.032 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
  }),
  chevron: [[-0.5, 0.5], [-0.15, 0.5], [0.35, 0], [-0.15, -0.5], [-0.5, -0.5], [0, 0]],
  circle: Array.from({ length: 28 }, (_, i) => [0.5 * Math.cos((i / 28) * 2 * PI), 0.5 * Math.sin((i / 28) * 2 * PI)]),
};

// Dáng ống quần: [t (0 = đáy quần, 1 = gấu), bán kính ngang, bán kính trước-sau]
const LEG = {
  shortRun: [[0, 0.27, 0.29], [1, 0.31, 0.31]],
  shortGym: [[0, 0.28, 0.3], [1, 0.3, 0.3]],
  jogger: [[0, 0.26, 0.28], [0.5, 0.2, 0.21], [0.88, 0.145, 0.155], [1, 0.12, 0.13]],
  straight: [[0, 0.26, 0.28], [0.45, 0.2, 0.21], [1, 0.165, 0.175]],
  legging: [[0, 0.235, 0.25], [0.45, 0.165, 0.175], [1, 0.11, 0.12]],
  wide: [[0, 0.27, 0.29], [0.5, 0.3, 0.3], [1, 0.36, 0.34]],
  skortInner: [[0, 0.27, 0.29], [1, 0.29, 0.3]],
};

// ───────────────────────── 10 mẫu quần ─────────────────────────
const PANTS = [
  {
    name: 'Quần short chạy bộ Speed Run Nam', type: 'Quần short chạy bộ', who: 'Nam',
    desc: 'Siêu nhẹ, ống ngắn xẻ tà giúp sải bước thoải mái, viền xanh chanh nổi bật.',
    bg: ['#dbe4ff', '#f2ffd9'], accentUI: '#1f3a93',
    legLen: 0.42, legKeys: LEG.shortRun, splay: 0.12, drawstring: true, hemTrim: 'trim', split: 'trim',
    logo: { poly: POLY.bolt, size: 0.14 },
    colors: {
      fabric: ['Vải xanh navy', '#1f3a93'], band: ['Cạp xanh đậm', '#10204f'], lining: ['Lòng quần', '#0b1433'],
      trim: ['Viền xanh chanh', '#c6ff3d'], cord: ['Dây rút xanh chanh', '#c6ff3d'], aglet: ['Đầu dây trắng', '#ffffff'], logo: ['Logo xanh chanh', '#c6ff3d'],
    },
  },
  {
    name: 'Quần short Gym Flex Nam', type: 'Quần short gym', who: 'Nam',
    desc: 'Vải co giãn 4 chiều cho bài squat, sọc cam hai bên, túi chéo tiện lợi.',
    bg: ['#e4e7ee', '#ffe6d6'], accentUI: '#ff6b2c',
    legLen: 0.6, legKeys: LEG.shortGym, splay: 0.1, drawstring: true, pockets: 'slit', stripe: 0.035, hemTrim: 'band',
    logo: { poly: POLY.chevron, size: 0.12 },
    colors: {
      fabric: ['Vải đen than', '#2a2d36'], band: ['Cạp đen', '#1b1d24'], lining: ['Lòng quần', '#101116'], trim: ['Miệng túi đen', '#15171c'],
      stripe: ['Sọc cam', '#ff6b2c'], cord: ['Dây rút cam', '#ff6b2c'], aglet: ['Đầu dây bạc', '#d3d8e2'], logo: ['Logo cam', '#ff6b2c'],
    },
  },
  {
    name: 'Quần jogger Active Nam', type: 'Quần jogger', who: 'Nam',
    desc: 'Ống bo gọn gàng, cạp chun dây rút, túi chéo hai bên, năng động cả ngày.',
    bg: ['#e9eedc', '#fff3dc'], accentUI: '#5a6b3a',
    legLen: 1.75, legKeys: LEG.jogger, splay: 0.04, cuff: 0.14, drawstring: true, pockets: 'slit', bandRibs: true,
    logo: { poly: POLY.bolt, size: 0.13 },
    colors: {
      fabric: ['Vải xanh rêu', '#5a6b3a'], band: ['Cạp rêu đậm', '#3b4626'], bandRib: ['Gân cạp', '#2c3320'], lining: ['Lòng quần', '#1f2417'],
      cuff: ['Bo gấu rêu đậm', '#3b4626'], cuffRib: ['Gân bo gấu', '#2c3320'], trim: ['Miệng túi', '#2c3320'],
      cord: ['Dây rút kem', '#f2e8cf'], aglet: ['Đầu dây kem', '#f2e8cf'], logo: ['Logo kem', '#f2e8cf'],
    },
  },
  {
    name: 'Quần dài Training Pro Nam', type: 'Quần dài tập luyện', who: 'Nam',
    desc: 'Ống đứng chuẩn form, sọc trắng hai bên, túi khóa kéo chống rơi đồ, túi sau tiện dụng.',
    bg: ['#e3e6ec', '#e8f4ff'], accentUI: '#1d1f27',
    legLen: 1.8, legKeys: LEG.straight, splay: 0.03, pockets: 'zip', backPockets: true, stripe: 0.03, hemTrim: 'band', drawstring: true,
    logo: { poly: POLY.star, size: 0.13 },
    colors: {
      fabric: ['Vải đen', '#23252e'], band: ['Cạp đen', '#15171c'], lining: ['Lòng quần', '#0d0e12'], pocket: ['Túi sau đen', '#2f323d'],
      zipper: ['Khóa kéo bạc', '#c9ced8'], stripe: ['Sọc trắng', '#ffffff'], cord: ['Dây rút trắng', '#ffffff'], aglet: ['Đầu dây bạc', '#c9ced8'], logo: ['Logo trắng', '#ffffff'],
    },
  },
  {
    name: 'Quần nỉ Sport Comfort Unisex', type: 'Quần nỉ', who: 'Unisex',
    desc: 'Chất nỉ dày dặn mềm mại, dáng phồng ấm áp, bo gấu và cạp gân êm ái.',
    bg: ['#eceef2', '#fdf0e6'], accentUI: '#6b7280',
    legLen: 1.75, legKeys: LEG.jogger, puff: 1.12, splay: 0.04, cuff: 0.16, drawstring: true, pockets: 'slit', bandRibs: true, bandH: 0.16,
    logo: { poly: POLY.circle, size: 0.12 },
    colors: {
      fabric: ['Nỉ xám nhạt', '#b8bcc6'], band: ['Cạp xám đậm', '#8e94a1'], bandRib: ['Gân cạp', '#737a88'], lining: ['Lòng quần', '#4b505c'],
      cuff: ['Bo gấu xám đậm', '#8e94a1'], cuffRib: ['Gân bo gấu', '#737a88'], trim: ['Miệng túi', '#8e94a1'],
      cord: ['Dây rút trắng', '#ffffff'], aglet: ['Đầu dây trắng', '#ffffff'], logo: ['Logo xám đậm', '#4b505c'],
    },
  },
  {
    name: 'Quần legging Fit Move Nữ', type: 'Quần legging', who: 'Nữ',
    desc: 'Cạp cao định hình, ôm sát co giãn, mảng phối tím nhạt chạy dọc hai bên.',
    bg: ['#efe0ff', '#ffe4f0'], accentUI: '#7b2cbf',
    legLen: 1.85, legKeys: LEG.legging, rise: 0.9, waistW: 0.38, hipW: 0.46, hipD: 0.3, legX: 0.215, splay: 0.02,
    bandH: 0.24, stripe: 0.06, hemTrim: 'band',
    logo: { poly: POLY.star, size: 0.11 },
    colors: {
      fabric: ['Vải tím', '#7b2cbf'], band: ['Cạp cao tím đậm', '#5a189a'], lining: ['Lòng quần', '#2c0b4d'],
      stripe: ['Phối tím nhạt', '#c77dff'], logo: ['Logo trắng', '#ffffff'],
    },
  },
  {
    name: 'Quần short Run Light Nữ', type: 'Quần short chạy bộ', who: 'Nữ',
    desc: 'Ống ngắn nhẹ như không, xẻ tà viền trắng, dây rút xinh xắn.',
    bg: ['#ffe0e8', '#fff3e0'], accentUI: '#ff3d6e',
    legLen: 0.3, legKeys: LEG.shortRun, waistW: 0.39, hipW: 0.48, legX: 0.22, splay: 0.13, drawstring: true, hemTrim: 'trim', split: 'trim',
    logo: { poly: POLY.heart, size: 0.11 },
    colors: {
      fabric: ['Vải hồng san hô', '#ff6b8b'], band: ['Cạp hồng đậm', '#ff3d6e'], lining: ['Lòng quần', '#7a1530'],
      trim: ['Viền trắng', '#ffffff'], cord: ['Dây rút trắng', '#ffffff'], aglet: ['Đầu dây trắng', '#ffffff'], logo: ['Logo trắng', '#ffffff'],
    },
  },
  {
    name: 'Quần jogger Easy Fit Nữ', type: 'Quần jogger', who: 'Nữ',
    desc: 'Màu bạc hà dịu mát, ống bo nhẹ nhàng, mặc tập hay dạo phố đều xinh.',
    bg: ['#dcf7ee', '#fff0f5'], accentUI: '#2f9e7a',
    legLen: 1.75, legKeys: LEG.jogger, waistW: 0.39, hipW: 0.48, legX: 0.22, splay: 0.03, cuff: 0.13, drawstring: true, pockets: 'slit', bandRibs: true,
    logo: { poly: POLY.heart, size: 0.11 },
    colors: {
      fabric: ['Vải xanh bạc hà', '#9be3c7'], band: ['Cạp xanh ngọc', '#5cc3a0'], bandRib: ['Gân cạp', '#42a585'], lining: ['Lòng quần', '#2d6e58'],
      cuff: ['Bo gấu xanh ngọc', '#5cc3a0'], cuffRib: ['Gân bo gấu', '#42a585'], trim: ['Miệng túi', '#5cc3a0'],
      cord: ['Dây rút trắng', '#ffffff'], aglet: ['Đầu dây trắng', '#ffffff'], logo: ['Logo trắng', '#ffffff'],
    },
  },
  {
    name: 'Quần ống rộng Sport Style Nữ', type: 'Quần ống rộng', who: 'Nữ',
    desc: 'Cạp cao, ống suông rộng thướt tha, sọc trắng hai bên phong cách thể thao.',
    bg: ['#e2e4ee', '#fff4dc'], accentUI: '#2b2d42',
    legLen: 1.85, legKeys: LEG.wide, rise: 0.88, waistW: 0.38, hipW: 0.48, legX: 0.24, splay: 0.06, stripe: 0.03, pockets: 'slit', bandH: 0.18, hemTrim: 'band',
    logo: { poly: POLY.star, size: 0.12 },
    colors: {
      fabric: ['Vải xanh than', '#2b2d42'], band: ['Cạp xanh than đậm', '#1c1d2b'], lining: ['Lòng quần', '#111219'], trim: ['Miệng túi', '#1c1d2b'],
      stripe: ['Sọc trắng', '#ffffff'], logo: ['Logo trắng', '#ffffff'],
    },
  },
  {
    name: 'Quần short Tennis Ace Nữ', type: 'Quần váy tennis', who: 'Nữ',
    desc: 'Quần váy xếp ly trắng tinh, viền navy và xanh lá, có quần lót trong năng động.',
    bg: ['#e3f3ff', '#eafbe9'], accentUI: '#1f3a93',
    legLen: 0.28, legKeys: LEG.skortInner, waistW: 0.39, hipW: 0.47, legX: 0.22, splay: 0.06, bandH: 0.12, hemTrim: 'band',
    skirt: { len: 0.95, flare: 1.42, pleats: 16, depth: 0.05, trim: 'band', trim2: 'trim' },
    logo: { poly: POLY.circle, size: 0.1 },
    colors: {
      fabric: ['Vải trắng', '#ffffff'], band: ['Cạp xanh navy', '#1f3a93'], lining: ['Lòng quần', '#1a2a5e'],
      trim: ['Viền xanh lá', '#2ec27e'], logo: ['Logo xanh lá', '#2ec27e'],
    },
  },
];

// ───────────────────────── Chạy ─────────────────────────
writeCategory({ outDir: OUT_DIR, items: PANTS, build: buildPants, html: process.argv.includes('--html'), title: 'Quần thể thao', icon: '🩳' });
