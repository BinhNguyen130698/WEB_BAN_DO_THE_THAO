// Trình xem 3D phong cách hoạt hình: tô bóng 3 bậc, viền đậm, tự căn khung theo sản phẩm
import * as THREE from '../assets/vendor/three/three.module.min.js';
import { OrbitControls } from '../assets/vendor/three/OrbitControls.js';
import { GLTFLoader } from '../assets/vendor/three/GLTFLoader.js';
import { mergeVertices } from '../assets/vendor/three/BufferGeometryUtils.js';

const ramp = new THREE.DataTexture(new Uint8Array([105, 105, 105, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;

function toon(root, thickness) {
  const ink = new THREE.ShaderMaterial({
    uniforms: { t: { value: thickness }, c: { value: new THREE.Color('#19252D') } }, side: THREE.BackSide,
    vertexShader: 'uniform float t; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * t, 1.0); }',
    fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}',
  });
  const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const o of meshes) {
    o.material = new THREE.MeshToonMaterial({ color: o.material.color.clone(), gradientMap: ramp, side: THREE.DoubleSide });
    const g = o.geometry.clone(); g.deleteAttribute('normal'); g.deleteAttribute('uv');
    const smooth = mergeVertices(g, 1e-4); smooth.computeVertexNormals(); o.add(new THREE.Mesh(smooth, ink));
  }
}
function shadow() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  r.addColorStop(0, 'rgba(25,37,45,.42)'); r.addColorStop(1, 'rgba(25,37,45,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; return m;
}
/** Dựng cảnh, trả về camera đã căn vừa khung */
async function build(url, aspect) {
  const { scene: root } = await new GLTFLoader().loadAsync(url);
  const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const radius = size.length() / 2; root.position.set(-mid.x, -box.min.y, -mid.z); toon(root, radius * 0.0105);
  const scene = new THREE.Scene(); scene.add(new THREE.AmbientLight(0xffffff, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.3); sun.position.set(3, 6, 4); const back = new THREE.DirectionalLight(0xffffff, .7); back.position.set(-4, 2, -3);
  const pivot = new THREE.Group(), sh = shadow(); pivot.add(root); sh.scale.set(size.x * 1.3, size.z * 1.75, 1); scene.add(sun, back, pivot, sh);
  // Giày dép nhìn chéo bên hông, balo và quần áo nhìn gần chính diện
  const dir = size.y < size.x * .7 ? new THREE.Vector3(3.2, 1.9, 4.4) : new THREE.Vector3(1.9, 1.1, 5), camera = new THREE.PerspectiveCamera(28, aspect, .05, 100), target = new THREE.Vector3(0, size.y / 2, 0);
  const fit = (a) => radius / Math.sin(THREE.MathUtils.degToRad(14)) / Math.min(1, a) * .93;
  camera.position.copy(dir.normalize()).multiplyScalar(fit(aspect)).add(target); camera.lookAt(target);
  return { scene, camera, target, pivot, dir, fit };
}

export async function mount(el, url, { zoom = true, spin = true } = {}) {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }), canvas = renderer.domElement; // không có WebGL thì báo lỗi, trang giữ ảnh tĩnh
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const ratio = () => (el.clientWidth || 1) / (el.clientHeight || 1);
  let v; try { v = await build(url, ratio()); } catch (e) { renderer.dispose(); throw e; }
  const { scene, camera, target, pivot, dir, fit } = v, ctl = new OrbitControls(camera, canvas);
  ctl.target.copy(target); ctl.enablePan = false; ctl.enableDamping = true; ctl.autoRotate = spin && !still; ctl.autoRotateSpeed = 2.2; ctl.maxPolarAngle = Math.PI * .6;
  canvas.style.touchAction = 'pan-y'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'Mẫu 3D, kéo để xoay');
  // Lăn chuột chỉ phóng to sau khi đã bấm vào mẫu, để không chặn việc cuộn trang
  ctl.enableZoom = false;
  if (zoom) { canvas.addEventListener('pointerdown', () => { ctl.enableZoom = true; }); canvas.addEventListener('pointerleave', () => { ctl.enableZoom = false; }); }
  const resize = () => { renderer.setSize(el.clientWidth || 1, el.clientHeight || 1, false); camera.aspect = ratio(); const d = fit(camera.aspect); ctl.minDistance = d * .4; ctl.maxDistance = d * 1.5; camera.updateProjectionMatrix(); };
  resize(); const ro = new ResizeObserver(resize); ro.observe(el);
  const draw = (t) => { pivot.position.y = still ? .03 : .06 + .045 * Math.sin(t / 650); ctl.update(); renderer.render(scene, camera); };
  const io = new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? draw : null)); io.observe(el);
  el.replaceChildren(canvas); draw(0);
  const go = (d) => { const o = camera.position.clone().sub(ctl.target), n = Math.min(ctl.maxDistance, Math.max(ctl.minDistance, o.length() * d)); camera.position.copy(ctl.target).add(o.setLength(n)); };
  return {
    spinning: () => ctl.autoRotate, toggle: () => (ctl.autoRotate = !ctl.autoRotate), zoomIn: () => go(.82), zoomOut: () => go(1.22),
    reset: () => { camera.position.copy(dir).multiplyScalar(fit(camera.aspect)).add(target); }, destroy: () => { io.disconnect(); ro.disconnect(); renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss(); },
  };
}

let shot;
/** Chụp ảnh đại diện PNG nền trong suốt, tự cắt sát sản phẩm */
export async function snapshot(url, w = 560, h = 500) {
  const W = w * 2, H = h * 2;
  shot ??= new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); shot.setPixelRatio(1); shot.setSize(W, H, false);
  const { scene, camera, pivot } = await build(url, W / H); pivot.position.y = .02; shot.render(scene, camera);
  const full = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = full.getContext('2d', { willReadFrequently: true }); g.drawImage(shot.domElement, 0, 0);
  const px = g.getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (px[(y * W + x) * 4 + 3] > 200) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const k = Math.min(w * .9 / (x1 - x0), h * .9 / (y1 - y0)), out = Object.assign(document.createElement('canvas'), { width: w, height: h }), o = out.getContext('2d'); o.imageSmoothingQuality = 'high';
  o.drawImage(full, w / 2 - (x0 + x1) / 2 * k, h / 2 - (y0 + y1) / 2 * k, W * k, H * k);
  return new Promise((ok) => out.toBlob(ok, 'image/png'));
}
