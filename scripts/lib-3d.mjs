// Thư viện dùng chung để dựng mô hình 3D phong cách hoạt hình và xuất file .glb
// (dùng cho giày, dép và các nhóm sản phẩm khác của WBDTT).
import fs from 'node:fs';
import path from 'node:path';

// ───────────────────────── Toán học ─────────────────────────
export const PREFIX = 'WBDTT_';
const PI = Math.PI;
const sgnPow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const gauss = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));

function srgbToLinear(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    c /= 255;
    return +(c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)).toFixed(5);
  });
}

// ───────────────────────── Hình học cơ bản ─────────────────────────
// Lưới tham số (u theo cột, v theo hàng). wrapU: khép kín theo u.
function grid(nu, nv, wrapU, f) {
  const pos = [], idx = [];
  const cols = wrapU ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i < cols; i++) pos.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * cols + i, b = j * cols + (wrapU ? (i + 1) % nu : i + 1), c = a + cols, d = b + cols;
    idx.push(a, b, d, a, d, c);
  }
  return { pos, idx };
}

function transform(pos, [rx, ry, rz], [tx, ty, tz]) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
    const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
    const x3 = x2 * cz - y1 * sz, y3 = x2 * sz + y1 * cz;
    pos[i] = x3 + tx; pos[i + 1] = y3 + ty; pos[i + 2] = z2 + tz;
  }
}

// Siêu elip (bo tròn từ hình hộp đến hình cầu)
function blob({ c = [0, 0, 0], r = [1, 1, 1], e1 = 1, e2 = 1, rot = [0, 0, 0], nu = 24, nv = 14 }) {
  const g = grid(nu, nv, true, (u, v) => {
    const lon = u * 2 * PI, lat = -PI / 2 + v * PI;
    const cl = Math.pow(Math.max(Math.cos(lat), 0), e1);
    return [r[0] * cl * sgnPow(Math.cos(lon), e2), r[1] * sgnPow(Math.sin(lat), e1), r[2] * cl * sgnPow(Math.sin(lon), e2)];
  });
  transform(g.pos, rot, c);
  g.ref = c;
  return g;
}

// Cắt tai tam giác cho đa giác 2D đơn
function earclip(pts) {
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n]; area += x0 * y1 - x1 * y0; }
  const V = [...Array(n).keys()];
  if (area < 0) V.reverse();
  const cross = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
  const inTri = (p, a, b, c) => {
    const s = (u, v) => (pts[v][0] - pts[u][0]) * (p[1] - pts[u][1]) - (pts[v][1] - pts[u][1]) * (p[0] - pts[u][0]);
    return s(a, b) >= 0 && s(b, c) >= 0 && s(c, a) >= 0;
  };
  const tris = [];
  let guard = 0;
  while (V.length > 3 && guard++ < 10000) {
    let found = false;
    for (let i = 0; i < V.length; i++) {
      const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length];
      if (cross(a, b, c) <= 1e-12) continue;
      let ok = true;
      for (const j of V) { if (j !== a && j !== b && j !== c && inTri(pts[j], a, b, c)) { ok = false; break; } }
      if (ok) { tris.push(a, b, c); V.splice(i, 1); found = true; break; }
    }
    if (!found) break;
  }
  if (V.length === 3) tris.push(...V);
  return tris;
}

// Đảo chiều tam giác để mặt hướng ra ngoài ("out") hoặc vào trong ("in") so với điểm tham chiếu
function orient(g, mode) {
  if (mode === 'none') return;
  const P = g.pos, I = g.idx;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let r;
    if (g.vref) {
      const R = g.vref;
      r = [0, 1, 2].map((k) => (R[a + k] + R[b + k] + R[c + k]) / 3);
    } else r = g.ref;
    const d = nx * ((P[a] + P[b] + P[c]) / 3 - r[0]) + ny * ((P[a + 1] + P[b + 1] + P[c + 1]) / 3 - r[1]) + nz * ((P[a + 2] + P[b + 2] + P[c + 2]) / 3 - r[2]);
    if ((mode === 'out' && d < 0) || (mode === 'in' && d > 0)) { const tmp = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = tmp; }
  }
}

function computeNormals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]);
    if (l > 1e-12) { n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } else { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; }
  }
  return n;
}

// ───────────────────────── Mô hình (nhiều bộ phận) ─────────────────────────
class Model {
  constructor() { this.mats = new Map(); this.parts = new Map(); }
  mat(key, name, hex) { this.mats.set(key, { name, hex }); }
  add(part, matKey, g, mode = 'out') {
    if (!this.mats.has(matKey)) throw new Error('Thiếu vật liệu: ' + matKey);
    orient(g, mode);
    // gộp theo (tên bộ phận, vật liệu): cùng tên nhưng khác màu vẫn là 2 lưới riêng
    const key = part + '\u0000' + matKey;
    let p = this.parts.get(key);
    if (!p) { p = { name: part, mat: matKey, pos: [], idx: [] }; this.parts.set(key, p); }
    const base = p.pos.length / 3;
    for (const v of g.pos) p.pos.push(v);
    for (const i of g.idx) p.idx.push(i + base);
  }
  deform(fn) {
    for (const p of this.parts.values()) for (let i = 0; i < p.pos.length; i += 3) {
      const [x, y, z] = fn(p.pos[i], p.pos[i + 1], p.pos[i + 2]);
      p.pos[i] = x; p.pos[i + 1] = y; p.pos[i + 2] = z;
    }
  }
  bounds() {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const p of this.parts.values()) for (let i = 0; i < p.pos.length; i += 3) for (let k = 0; k < 3; k++) {
      mn[k] = Math.min(mn[k], p.pos[i + k]); mx[k] = Math.max(mx[k], p.pos[i + k]);
    }
    return { mn, mx };
  }
}


// ───────────────────────── Xuất GLB ─────────────────────────
function toGLB(model, rootName, extras) {
  const chunks = [];
  let offset = 0;
  const bufferViews = [], accessors = [], meshes = [], materials = [];
  const nodes = [{ name: rootName, children: [], extras }];
  const matIndex = new Map();
  const view = (typed, target) => {
    const pad = (4 - (offset % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
    const bytes = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, target });
    chunks.push(bytes); offset += bytes.length;
    return bufferViews.length - 1;
  };
  for (const part of model.parts.values()) {
    if (!matIndex.has(part.mat)) {
      const m = model.mats.get(part.mat);
      matIndex.set(part.mat, materials.length);
      materials.push({ name: m.name, pbrMetallicRoughness: { baseColorFactor: [...srgbToLinear(m.hex), 1], metallicFactor: 0, roughnessFactor: 0.9 }, doubleSided: true, extras: { hex: m.hex } });
    }
    const pos = new Float32Array(part.pos);
    const nrm = computeNormals(pos, part.idx);
    const count = pos.length / 3;
    const idx = count > 65535 ? new Uint32Array(part.idx) : new Uint16Array(part.idx);
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]); }
    accessors.push({ bufferView: view(pos, 34962), componentType: 5126, count, type: 'VEC3', min: mn, max: mx });
    accessors.push({ bufferView: view(nrm, 34962), componentType: 5126, count, type: 'VEC3' });
    accessors.push({ bufferView: view(idx, 34963), componentType: count > 65535 ? 5125 : 5123, count: idx.length, type: 'SCALAR' });
    const ai = accessors.length;
    meshes.push({ name: part.name, primitives: [{ attributes: { POSITION: ai - 3, NORMAL: ai - 2 }, indices: ai - 1, material: matIndex.get(part.mat) }] });
    nodes.push({ name: part.name, mesh: meshes.length - 1 });
    nodes[0].children.push(nodes.length - 1);
  }
  let bin = Buffer.concat(chunks);
  if (bin.length % 4) bin = Buffer.concat([bin, Buffer.alloc(4 - (bin.length % 4))]);
  const json = {
    asset: { version: '2.0', generator: 'WBDTT tao-giay-3d (cartoon)' },
    scene: 0, scenes: [{ name: rootName, nodes: [0] }],
    nodes, meshes, materials, accessors, bufferViews, buffers: [{ byteLength: bin.length }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  if (jsonBuf.length % 4) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(4 - (jsonBuf.length % 4), 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
  const ch = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
  return Buffer.concat([header, ch(jsonBuf.length, 0x4e4f534a), jsonBuf, ch(bin.length, 0x004e4942), bin]);
}

// ───────────────────────── Trang xem HTML ─────────────────────────
const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const href = (file) => encodeURIComponent(file).replace(/%2F/g, '/');

const HEAD = `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;700;800&display=swap" rel="stylesheet">
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>`;

// Trình xem dùng chung: chuyển vật liệu sang tô bóng hoạt hình (toon) + viền đen
const VIEWER_JS = `
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const ramp = new THREE.DataTexture(new Uint8Array([105,105,105,255, 190,190,190,255, 255,255,255,255]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.generateMipmaps = false; ramp.needsUpdate = true;

function blobShadow() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(40,30,80,0.38)'); gr.addColorStop(1, 'rgba(40,30,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.scale.set(3.4, 1.7, 1); return m;
}

function mountShoe(el, b64, { interactive = true, outline = '#2a2140', onError } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const home = new THREE.Vector3(3.6, 2.1, 4.2);
  camera.position.copy(home);
  const target = new THREE.Vector3(0, 0.5, 0);
  let controls = null;
  if (interactive) {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(target); controls.enableDamping = true; controls.enablePan = false;
    controls.autoRotate = true; controls.autoRotateSpeed = 2.2;
    controls.minDistance = 2.6; controls.maxDistance = 10; controls.maxPolarAngle = Math.PI * 0.62;
  } else camera.lookAt(target);

  scene.add(new THREE.AmbientLight(0xffffff, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.3); sun.position.set(3, 6, 4); scene.add(sun);
  const back = new THREE.DirectionalLight(0xffffff, 0.7); back.position.set(-4, 2, -3); scene.add(back);

  const shadow = blobShadow(); scene.add(shadow);
  const pivot = new THREE.Group(); scene.add(pivot);
  const ink = new THREE.ShaderMaterial({
    uniforms: { thickness: { value: 0.016 }, color: { value: new THREE.Color(outline) } },
    vertexShader: 'uniform float thickness; void main(){ vec3 p = position + normal * thickness; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'uniform vec3 color; void main(){ gl_FragColor = vec4(color, 1.0);\\n#include <colorspace_fragment>\\n}',
    side: THREE.BackSide,
  });

  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
  new GLTFLoader().parse(bytes.buffer, '', (gltf) => {
    const root = gltf.scene;
    const meshes = [];
    root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    meshes.forEach((o) => {
      o.material = new THREE.MeshToonMaterial({ color: o.material.color.clone(), gradientMap: ramp, side: THREE.DoubleSide });
      // viền: dùng pháp tuyến làm mượt để nét vẽ liền mạch ở các cạnh
      const g = o.geometry.clone(); g.deleteAttribute('normal');
      const smoothGeo = mergeVertices(g, 1e-4); smoothGeo.computeVertexNormals();
      o.add(new THREE.Mesh(smoothGeo, ink));
    });
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    target.set(0, size.y * 0.5, 0);
    // tự lùi camera cho vừa khung với mọi kích cỡ sản phẩm (giày nằm ngang, quần dài đứng…)
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    const dist = (radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2))) * (interactive ? 1.05 : 1.3);
    home.set(3.6, 1.6, 4.2).normalize().multiplyScalar(dist).add(target);
    camera.position.copy(home);
    if (controls) { controls.target.copy(target); controls.minDistance = dist * 0.45; controls.maxDistance = dist * 1.8; } else camera.lookAt(target);
    pivot.add(root);
  }, (e) => onError && onError(e));

  const resize = () => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.zoom = Math.min(1, (w / h) / 1.15) * (interactive ? 0.85 : 1);
    // trang chi tiết trên màn hình rộng: dời giày sang phải, nhường chỗ cho thẻ thông tin
    if (interactive && w > 760) camera.setViewOffset(w, h, -w * 0.12, -h * 0.04, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(el); resize();

  renderer.setAnimationLoop((t) => {
    const f = Math.sin(t / 650);
    pivot.position.y = 0.06 + 0.05 * f;
    shadow.scale.set(3.4 - 0.15 * f, 1.7 - 0.08 * f, 1);
    if (controls) controls.update(); else pivot.rotation.y = t / 2600;
    renderer.render(scene, camera);
  });
  return {
    get spinning() { return controls ? controls.autoRotate : true; },
    toggleSpin() { if (controls) controls.autoRotate = !controls.autoRotate; return controls && controls.autoRotate; },
    reset() { if (!controls) return; camera.position.copy(home); controls.target.copy(target); controls.update(); },
  };
}
`;

const ERR_TEXT = 'Không tải được thư viện 3D. Hãy kiểm tra kết nối Internet rồi tải lại trang.';

function detailPage(s, b64, all) {
  const chips = Object.values(s.colors).filter(([, hex], i, arr) => arr.findIndex(([, h]) => h === hex) === i).slice(0, 6)
    .map(([n, hex]) => `<span class="dot" title="${esc(n)}" style="background:${hex}"></span>`).join('');
  const nav = all.map((o) => `<a href="${href(o.file + '.html')}"${o === s ? ' class="on"' : ''}>${esc(o.name.replace(/^\S+\s/, ''))}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<title>${esc(s.file)}</title>
${HEAD}
<style>
  :root { --a: ${s.accentUI}; --ink: #2a2140; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; }
  body { font-family: 'Baloo 2', 'Segoe UI', system-ui, sans-serif; color: var(--ink); background: linear-gradient(160deg, ${s.bg[0]}, ${s.bg[1]}); overflow: hidden; }
  #stage { position: fixed; inset: 0; }
  #stage canvas { width: 100%; height: 100%; display: block; cursor: grab; touch-action: none; }
  #stage canvas:active { cursor: grabbing; }
  .info { position: fixed; left: 24px; top: 20px; max-width: 380px; background: #fffc; border: 3px solid var(--ink); border-radius: 22px; padding: 14px 20px 16px; box-shadow: 5px 6px 0 var(--ink); }
  .tag { display: inline-block; background: var(--a); color: #fff; border: 2px solid var(--ink); border-radius: 999px; padding: 0 12px; font-weight: 700; font-size: 14px; }
  h1 { margin: 8px 0 2px; font-size: 28px; line-height: 1.15; font-weight: 800; }
  p { margin: 0 0 10px; font-size: 16px; line-height: 1.35; }
  .dot { display: inline-block; width: 22px; height: 22px; border-radius: 50%; border: 2.5px solid var(--ink); margin-right: 6px; }
  .tools { position: fixed; right: 24px; top: 20px; display: flex; gap: 10px; }
  button, .tools a { font: inherit; font-weight: 700; font-size: 15px; background: #fff; color: var(--ink); border: 3px solid var(--ink); border-radius: 14px; padding: 4px 14px; box-shadow: 3px 4px 0 var(--ink); cursor: pointer; text-decoration: none; }
  button:active, .tools a:active { transform: translate(2px, 3px); box-shadow: 1px 1px 0 var(--ink); }
  nav { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; width: calc(100% - 32px); }
  nav a { font-weight: 700; font-size: 14px; color: var(--ink); background: #ffffffb3; border: 2.5px solid var(--ink); border-radius: 999px; padding: 2px 12px; text-decoration: none; }
  nav a.on { background: var(--a); color: #fff; }
  .hint { position: fixed; right: 24px; bottom: 64px; font-size: 14px; opacity: .7; }
  #err { position: fixed; inset: auto 24px 110px 24px; background: #fff; border: 3px solid #c0392b; border-radius: 14px; padding: 10px 14px; font-weight: 700; color: #c0392b; }
  @media (max-width: 720px) {
    .info { left: 12px; right: 12px; top: 12px; max-width: none; padding: 10px 14px; }
    h1 { font-size: 22px; } p { font-size: 14px; }
    .tools { top: auto; bottom: 64px; right: 12px; } .hint { display: none; }
  }
</style>
</head>
<body>
<div id="stage"></div>
<section class="info">
  <span class="tag">${esc(s.type)} · ${esc(s.who)}</span>
  <h1>${esc(s.name)}</h1>
  <p>${esc(s.desc)}</p>
  <div>${chips}</div>
</section>
<div class="tools">
  <button id="spin" type="button">⏸ Dừng xoay</button>
  <button id="reset" type="button">↺ Góc nhìn</button>
  <a href="index.html">☰ Tất cả</a>
</div>
<div class="hint">Kéo để xoay · Cuộn để phóng to</div>
<div id="err" hidden>${ERR_TEXT}</div>
<nav>${nav}</nav>
<script id="glb" type="application/octet-stream">${b64}</script>
<script>setTimeout(() => { if (!window.__shoeReady) document.getElementById('err').hidden = false; }, 12000);</script>
<script type="module">
${VIEWER_JS}
const v = mountShoe(document.getElementById('stage'), document.getElementById('glb').textContent.trim(), {
  onError: () => { document.getElementById('err').hidden = false; },
});
window.__shoeReady = true;
const spin = document.getElementById('spin');
spin.onclick = () => { spin.textContent = v.toggleSpin() ? '⏸ Dừng xoay' : '▶ Xoay tự động'; };
document.getElementById('reset').onclick = () => v.reset();
</script>
</body>
</html>
`;
}

function indexPage(list, { title, icon }) {
  const cards = list.map((s, i) => `
  <a class="card" href="${href(s.file + '.html')}" style="--a:${s.accentUI};--b1:${s.bg[0]};--b2:${s.bg[1]}">
    <div class="view" id="v${i}"></div>
    <div class="meta"><span class="tag">${esc(s.type)} · ${esc(s.who)}</span><h2>${esc(s.name)}</h2><span class="go">Xem 3D →</span></div>
  </a>
  <script id="glb${i}" type="application/octet-stream">${s.b64}</script>`).join('');
  return `<!DOCTYPE html>
<html lang="vi">
<head>
<title>${PREFIX}${esc(title)}</title>
${HEAD}
<style>
  :root { --ink: #2a2140; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: 'Baloo 2', 'Segoe UI', system-ui, sans-serif; color: var(--ink); background: #fff8ef; }
  header { padding: 28px 24px 6px; text-align: center; }
  h1 { margin: 0; font-size: 36px; font-weight: 800; }
  header p { margin: 2px 0 0; font-size: 17px; opacity: .75; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 22px; padding: 22px 24px 40px; max-width: 1280px; margin: 0 auto; }
  .card { display: block; color: inherit; text-decoration: none; background: linear-gradient(160deg, var(--b1), var(--b2)); border: 3px solid var(--ink); border-radius: 24px; box-shadow: 6px 7px 0 var(--ink); overflow: hidden; transition: transform .15s; }
  .card:hover { transform: translateY(-4px) rotate(-.6deg); }
  .view { height: 240px; }
  .view canvas { width: 100%; height: 100%; display: block; }
  .meta { background: #fffd; border-top: 3px solid var(--ink); padding: 10px 16px 14px; }
  .tag { display: inline-block; background: var(--a); color: #fff; border: 2px solid var(--ink); border-radius: 999px; padding: 0 10px; font-weight: 700; font-size: 13px; }
  h2 { margin: 6px 0 2px; font-size: 21px; line-height: 1.2; }
  .go { font-weight: 700; color: var(--a); }
  #err { margin: 0 24px; background: #fff; border: 3px solid #c0392b; border-radius: 14px; padding: 10px 14px; font-weight: 700; color: #c0392b; }
</style>
</head>
<body>
<header><h1>${icon} ${esc(title)}</h1><p>Chọn một mẫu để xem 3D và xoay 360°</p></header>
<div id="err" hidden>${ERR_TEXT}</div>
<main>${cards}
</main>
<script>setTimeout(() => { if (!window.__shoeReady) document.getElementById('err').hidden = false; }, 12000);</script>
<script type="module">
${VIEWER_JS}
${list.map((_, i) => `mountShoe(document.getElementById('v${i}'), document.getElementById('glb${i}').textContent.trim(), { interactive: false });`).join('\n')}
window.__shoeReady = true;
</script>
</body>
</html>
`;
}


// ───────────────────────── Khối dựng dùng chung ─────────────────────────
// Đường viền bàn chân: phi ∈ [0, 2π) -> [x, z, x gốc]; a = nửa chiều dài, hw(x) = nửa bề ngang
function footOutline({ a, hw, flare = 1, grow = 0 }) {
  return (phi) => {
    const x = a * sgnPow(Math.cos(phi), 0.85);
    return [x * (1 + grow / a), (hw(x) * flare + grow) * sgnPow(Math.sin(phi), 0.85), x];
  };
}

// Khối đế đùn theo đường viền, bo tròn cạnh trên và dưới
function footSlab({ a, hw, flare, grow, yLo, yHi, bevel, N = 120, K = 4 }) {
  const outline = footOutline({ a, hw, flare, grow });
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
  // mặt hông: hướng ra xa trục dọc của đế
  const vref = [];
  for (let i = 0; i < pos.length; i += 3) vref.push(0, pos[i + 1], 0);
  // nắp trên/dưới: lưới vòng đồng tâm để mặt trên bám theo yHi(x) (gờ, lõm…); hướng lên trên / xuống dưới
  for (const [L, isTop] of [[levels[0], false], [levels[levels.length - 1], true]]) {
    const R = 6, base = pos.length / 3;
    for (let k = 0; k <= R; k++) {
      const t = k / R;
      for (const P of ring) {
        const x = P.x - P.nx * L.inset, z = P.z - P.nz * L.inset;
        const x0 = P.x0 * t;
        const y = (isTop ? yHi(x0) : yLo(x0)) + L.dy;
        pos.push(x * t, y, z * t);
        vref.push(x * t, y + (isTop ? -1 : 1), z * t);
      }
    }
    for (let k = 0; k < R; k++) for (let i = 0; i < N; i++) {
      const a0 = base + k * N + i, b0 = base + k * N + ((i + 1) % N), c0 = a0 + N, d0 = b0 + N;
      idx.push(a0, b0, d0, a0, d0, c0);
    }
  }
  return { pos, idx, vref };
}

// Hình dán nổi (đa giác 2D đùn dày) bám theo bề mặt; mapper(p, q, off) -> điểm 3D
// maxEdge: chia nhỏ tam giác (đơn vị của đa giác) để hình dán ôm sát mặt cong
function decal(M, part, mat, poly, mapper, { offIn = 0.004, offOut = 0.03, ref, maxEdge = Infinity }) {
  const pts = poly.map((p) => [...p]);
  let tris = earclip(poly);
  if (maxEdge < Infinity) {
    const mid = new Map();
    const midpoint = (i, j) => {
      const key = i < j ? i + ',' + j : j + ',' + i;
      if (!mid.has(key)) { mid.set(key, pts.length); pts.push([(pts[i][0] + pts[j][0]) / 2, (pts[i][1] + pts[j][1]) / 2]); }
      return mid.get(key);
    };
    const len = (i, j) => Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
    for (let pass = 0; pass < 6; pass++) {
      const out = [];
      let split = false;
      for (let t = 0; t < tris.length; t += 3) {
        const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]];
        if (Math.max(len(a, b), len(b, c), len(c, a)) <= maxEdge) { out.push(a, b, c); continue; }
        split = true;
        const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
        out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      }
      tris = out;
      if (!split) break;
    }
  }
  M.add(part, mat, { pos: pts.flatMap(([p, q]) => mapper(p, q, offOut)), idx: [...tris], ref }, 'out');
  M.add(part, mat, { pos: pts.flatMap(([p, q]) => mapper(p, q, offIn)), idx: [...tris], ref }, 'in');
  const cp = poly.reduce((s, [p, q]) => [s[0] + p / poly.length, s[1] + q / poly.length], [0, 0]);
  const sides = { pos: [], idx: [], ref: mapper(cp[0], cp[1], (offIn + offOut) / 2) };
  poly.forEach(([p, q], i) => {
    const [p2, q2] = poly[(i + 1) % poly.length];
    const b = sides.pos.length / 3;
    sides.pos.push(...mapper(p, q, offIn), ...mapper(p2, q2, offIn), ...mapper(p2, q2, offOut), ...mapper(p, q, offOut));
    sides.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  M.add(part, mat, sides, 'out');
}

// Quét một tiết diện dọc theo đường: frame(s) -> { c, U, V } ; section(β) -> [u, v]
function sweep({ n, m, closed = false, frame, section }) {
  const rows = closed ? n : n + 1;
  const g = { pos: [], idx: [], vref: [] };
  for (let i = 0; i < rows; i++) {
    const { c, U, V } = frame(i / n);
    for (let j = 0; j < m; j++) {
      const [u, v] = section((j / m) * 2 * PI, i / n);
      g.pos.push(c[0] + U[0] * u + V[0] * v, c[1] + U[1] * u + V[1] * v, c[2] + U[2] * u + V[2] * v);
      g.vref.push(...c);
    }
  }
  for (let i = 0; i < rows - (closed ? 0 : 1); i++) for (let j = 0; j < m; j++) {
    const i2 = (i + 1) % rows, a0 = i * m + j, b0 = i * m + ((j + 1) % m), c0 = i2 * m + j, d0 = i2 * m + ((j + 1) % m);
    g.idx.push(a0, b0, d0, a0, d0, c0);
  }
  return g;
}
// Tiết diện chữ nhật bo tròn (e nhỏ = vuông hơn, e = 1 = elip)
const roundRect = (hu, hv, e = 0.35) => (be) => [hu * sgnPow(Math.cos(be), e), hv * sgnPow(Math.sin(be), e)];

// ───────────────────────── Xuất cả nhóm sản phẩm ─────────────────────────
function writeCategory({ outDir, items, build, html = false, title, icon = '🛍️' }) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const s of items) {
    s.file = (PREFIX + s.name).normalize('NFC');
    const model = build(s);
    const glb = toGLB(model, s.file, { ten: s.name, loai: s.type, doiTuong: s.who, moTa: s.desc });
    fs.writeFileSync(path.join(outDir, s.file + '.glb'), glb);
    s.b64 = glb.toString('base64');
    const tris = [...model.parts.values()].reduce((n, p) => n + p.idx.length / 3, 0);
    console.log(`✔ ${s.file}.glb  ${(glb.length / 1024).toFixed(0)} KB, ${model.parts.size} bộ phận, ${tris} tam giác`);
  }
  // Mặc định chỉ xuất file 3D (.glb). Cờ --html tạo kèm trang xem thử.
  if (html) {
    for (const s of items) fs.writeFileSync(path.join(outDir, s.file + '.html'), detailPage(s, s.b64, items));
    fs.writeFileSync(path.join(outDir, 'index.html'), indexPage(items, { title, icon }));
    console.log('✔ Đã tạo kèm trang xem thử (.html) và index.html');
  }
  console.log('✔ Xong. Thư mục:', outDir);
}

// ───────────────────────── Vector, nội suy, ống, lưới tròn ─────────────────────────
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const perp = (T) => norm(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));

// Nội suy mượt (Hermite) qua các mốc [t, v1, v2, ...]
function interp(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1].slice(1);
  let i = 0;
  while (keys[i + 1][0] < t) i++;
  const k0 = keys[i], k1 = keys[i + 1], h = k1[0] - k0[0], u = (t - k0[0]) / h;
  const m = (j, d) => { const A = keys[Math.max(0, j - 1)], B = keys[Math.min(keys.length - 1, j + 1)]; return (B[d] - A[d]) / (B[0] - A[0]); };
  const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2;
  return k0.slice(1).map((_, k) => h00 * k0[k + 1] + h10 * h * m(i, k + 1) + h01 * k1[k + 1] + h11 * h * m(i + 1, k + 1));
}

// Ống tròn theo đường 3D bất kỳ
function tube3(pathFn, r, { n = 30, m = 10, closed = false, taper = 0 } = {}) {
  return sweep({
    n, m, closed,
    frame: (s) => {
      const w = (v) => (closed ? ((v % 1) + 1) % 1 : clamp(v, 0, 1));
      const c = pathFn(s), T = norm(sub(pathFn(w(s + 1e-3)), pathFn(w(s - 1e-3))));
      const U = perp(T);
      return { c, U, V: norm(cross(T, U)) };
    },
    section: (be, s) => { const rf = taper ? Math.pow(clamp(Math.min(s, 1 - s) / taper, 0, 1), 0.5) : 1; return [r * rf * Math.cos(be), r * rf * Math.sin(be)]; },
  });
}

// Lưới ống ellipse có trục (để định hướng mặt ra ngoài)
function loft(nu, nv, f, axis) {
  const g = grid(nu, nv, true, f);
  g.vref = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) g.vref.push(...axis(i / nu, j / nv));
  return g;
}
// Mặt đĩa (miệng quần, lòng ống quần)
function disk(nu, ring, center, up) {
  const g = grid(nu, 6, true, (u, v) => { const p = ring(u); return [lerp(center[0], p[0], v), lerp(center[1], p[1], v), lerp(center[2], p[2], v)]; });
  g.ref = [center[0], center[1] - up, center[2]];
  return g;
}


export {
  sub, cross, norm, perp, interp, tube3, loft, disk,
  PI, sgnPow, lerp, clamp, smooth, gauss, srgbToLinear,
  grid, transform, blob, earclip, orient, computeNormals, Model, toGLB,
  footOutline, footSlab, decal, sweep, roundRect, writeCategory,
};
