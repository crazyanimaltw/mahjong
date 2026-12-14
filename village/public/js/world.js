// 世界場景：地形、天空、海洋、樹木、草地、花朵、雲
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BUILD_RADIUS } from './shared.js';
import { waterNormal } from './textures.js';

// ---------- 雜訊 ----------
function hash2(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, o = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * noise(x * f, z * f); a *= 0.5; f *= 2.03; } return s; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function rand(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// ---------- 小路 ----------
const PATHS = [
  [[5.25, 21], [5.25, 3], [1.5, -0.5], [-1.5, -3]],
  [[-1.5, -3], [-6, -7], [-10.5, -8.6]],
  [[-1.5, -3], [4, -7], [9, -10]],
  [[-1.5, -3], [-10, 1.5], [-17.5, 5.25]],
  [[-1.5, -3], [-3, -18], [-9, -34], [-22, -56]],
  [[5.25, 21], [9, 32], [22, 52], [30, 66]],
];
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - ax - t * dx, pz - az - t * dz);
}
export function pathDist(x, z) {
  let d = 1e9;
  for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) d = Math.min(d, segDist(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]));
  return d + (noise(x * 0.8, z * 0.8) - 0.5) * 0.5;
}

// ---------- 高度 ----------
export function coastAt(x, z) { const a = Math.atan2(z, x); return 74 + (noise(Math.cos(a) * 3 + 10, Math.sin(a) * 3 + 10) - 0.5) * 22; }
export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const coast = coastAt(x, z);
  const hills = Math.pow(fbm(x * 0.03 + 5, z * 0.03 + 9), 1.6) * 22 + fbm(x * 0.12, z * 0.12, 3) * 1.5;
  const inland = smooth(BUILD_RADIUS + 1, 54, r) * (1 - smooth(coast - 22, coast - 6, r));
  const beach = smooth(coast - 8, coast + 6, r);
  let h = hills * inland + 0.0;
  h += 0.4 * smooth(BUILD_RADIUS + 1, 40, r);
  h = h * (1 - beach) + (-2.8) * beach + (1 - beach) * 0;
  const pd = pathDist(x, z);
  if (r > BUILD_RADIUS && pd < 3) h -= (h - (h * 0.75)) * (1 - pd / 3); // 小路稍微壓平
  return h;
}
export const SEA_LEVEL = -0.55;

// ---------- 天空 ----------
const SUN_DIR = new THREE.Vector3(0.55, 0.42, 0.72).normalize();
function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      zenith: { value: new THREE.Color('#3f8fe6') }, horizon: { value: new THREE.Color('#ffe6c4') },
      bottom: { value: new THREE.Color('#9fd3e8') }, sunDir: { value: SUN_DIR }, sunCol: { value: new THREE.Color('#fff2d0') },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 zenith, horizon, bottom, sunDir, sunCol; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = mix(horizon, zenith, pow(clamp(h,0.0,1.0), 0.5));
        c = mix(c, bottom, (1.0 - smoothstep(-0.2, 0.0, h)));
        float s = max(dot(d, sunDir), 0.0);
        c += sunCol * (pow(s, 1200.0) * 6.0 + pow(s, 60.0) * 0.5 + pow(s, 6.0) * 0.18);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  m.renderOrder = -1; m.frustumCulled = false;
  return m;
}

// ---------- 地形 ----------
const C = (h) => new THREE.Color(h);
const COL = {
  g1: C('#5f9e3f'), g2: C('#86bf4f'), g3: C('#a9c95a'), dark: C('#3f7a35'), sand: C('#ecd8a0'), wet: C('#c9b07c'),
  sea: C('#3fb3a3'), deep: C('#1f6f8a'), rock: C('#8d8a84'), path: C('#c9a275'), pathEdge: C('#a58a55'), village: C('#7cb84a'),
};
function makeTerrain() {
  const S = 300, N = 260;
  const geo = new THREE.PlaneGeometry(S, S, N, N); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z);
    pos.setY(i, h);
    const slope = Math.hypot(heightAt(x + 0.6, z) - h, heightAt(x, z + 0.6) - h) / 0.6;
    const n1 = fbm(x * 0.06, z * 0.06, 3), n2 = noise(x * 0.4, z * 0.4);
    c.copy(COL.g1).lerp(COL.g2, smooth(0.35, 0.65, n1)).lerp(COL.g3, smooth(0.62, 0.8, n1) * 0.7);
    c.lerp(COL.dark, (n2 - 0.5) * 0.35 + 0.1);
    if (h > 9) c.lerp(COL.rock, smooth(9, 16, h) * 0.6);
    c.lerp(COL.rock, smooth(0.9, 1.6, slope) * 0.8);
    const pd = pathDist(x, z);
    if (pd < 2.2) c.lerp(COL.pathEdge, smooth(2.2, 1.5, pd)).lerp(COL.path, smooth(1.6, 1.0, pd));
    const cd = coastAt(x, z) - Math.hypot(x, z);
    c.lerp(COL.sand, smooth(14, 9, cd));
    if (h < SEA_LEVEL + 0.15) c.lerp(COL.wet, smooth(SEA_LEVEL + 0.15, SEA_LEVEL - 0.1, h));
    if (h < SEA_LEVEL - 0.3) c.lerp(COL.sea, smooth(SEA_LEVEL - 0.3, -1.6, h) * 0.7).lerp(COL.deep, smooth(-1.6, -2.8, h) * 0.6);
    cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  m.receiveShadow = true; m.name = 'terrain';
  return m;
}

function makeSea() {
  const n = waterNormal();
  const mat = new THREE.MeshStandardMaterial({ color: '#2aa6c9', roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.78, normalMap: n, normalScale: new THREE.Vector2(0.35, 0.35) });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = SEA_LEVEL; m.receiveShadow = true;
  m.userData.tick = (t) => { n.offset.set(t * 0.004, t * 0.0025); };
  return m;
}

// ---------- 植物 ----------
function jitter(geo, amt, seed) {
  const r = rand(seed), p = geo.attributes.position, map = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!map.has(k)) map.set(k, [(r() - 0.5) * amt, (r() - 0.5) * amt, (r() - 0.5) * amt]);
    const d = map.get(k); p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
  }
  geo.computeVertexNormals(); return geo;
}
const blobGeos = [0, 1, 2].map((s) => jitter(new THREE.IcosahedronGeometry(1, 1), 0.28, 100 + s));
const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.2, 7); trunkGeo.translate(0, 1.1, 0);
const pineGeo = [0, 1, 2].map((i) => { const g = new THREE.ConeGeometry(1.7 - i * 0.42, 1.9, 8); g.translate(0, 2.0 + i * 1.05, 0); return jitter(g, 0.12, 40 + i); });
const MAT = {
  trunk: new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 1 }),
  leaf: ['#4f9a3a', '#64ad3f', '#7cbf47', '#3f8a3c'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, flatShading: true })),
  pine: new THREE.MeshStandardMaterial({ color: '#2f6e45', roughness: 0.9, flatShading: true }),
  blossom: ['#ffb7cf', '#ffc9dc', '#f79ac0'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true })),
  rock: new THREE.MeshStandardMaterial({ color: '#9a978f', roughness: 0.95, flatShading: true }),
  apple: new THREE.MeshStandardMaterial({ color: '#e0342f', roughness: 0.4 }),
};
export { MAT as NATURE_MAT };
const appleGeo = new THREE.SphereGeometry(0.13, 10, 8);

export function makeTree(kind, r, apples = false) {
  const g = new THREE.Group();
  const add = (geo, mat, x, y, z, s) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (s) m.scale.setScalar(s); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  if (kind === 'pine') {
    add(trunkGeo, MAT.trunk, 0, 0, 0).scale.set(0.8, 0.7, 0.8);
    pineGeo.forEach((pg) => add(pg, MAT.pine, 0, 0, 0));
  } else {
    add(trunkGeo, MAT.trunk, 0, 0, 0);
    const mats = kind === 'blossom' ? MAT.blossom : MAT.leaf;
    const blobs = [[0, 3.0, 0, 1.35], [0.8, 2.6, 0.3, 0.95], [-0.75, 2.7, -0.2, 1.0], [0.1, 3.7, -0.3, 0.9], [-0.2, 2.5, 0.8, 0.85]];
    blobs.forEach(([x, y, z, s], i) => {
      const m = add(blobGeos[(i + Math.floor(r() * 3)) % 3], mats[Math.floor(r() * mats.length)], x, y, z, s);
      m.rotation.set(r() * 3, r() * 3, r() * 3);
    });
    if (apples) for (let i = 0; i < 9; i++) {
      const a = r() * 6.28, h = 2.4 + r() * 1.4, rr = 1.05 + r() * 0.3;
      add(appleGeo, MAT.apple, Math.cos(a) * rr, h, Math.sin(a) * rr);
    }
  }
  return g;
}

function makeGrass(count, accept) {
  const blade = () => {
    const g = new THREE.BufferGeometry();
    const w = 0.03, h = 1;
    const v = [-w, 0, 0, w, 0, 0, -w * 0.6, h * 0.5, 0, w * 0.6, h * 0.5, 0, 0, h, 0];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute([0.62, 0.7, 0.5, 0.62, 0.7, 0.5, 0.85, 0.92, 0.7, 0.85, 0.92, 0.7, 1.12, 1.15, 0.85], 3));
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    return g;
  };
  const parts = [];
  for (let i = 0; i < 6; i++) { const b = blade(); b.scale(1, 0.7 + ((i * 7) % 5) * 0.12, 1); b.rotateZ((i - 2.5) * 0.17); b.rotateY(i * 1.05); b.translate(Math.cos(i * 2.1) * 0.08, 0, Math.sin(i * 2.1) * 0.08); parts.push(b); }
  const geo = mergeGeometries(parts);
  const uTime = { value: 0 };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uTime;
    s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float k = position.y * position.y;
      transformed.x += (sin(uTime*1.7 + ip.x*0.3 + ip.z*0.17) * 0.6 + 0.3) * 0.16 * k;
      transformed.z += cos(uTime*1.2 + ip.x*0.21 + ip.z*0.33) * 0.08 * k;`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.receiveShadow = true;
  const r = rand(77), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
  const pts = [];
  let n = 0, tries = 0;
  while (n < count && tries++ < count * 20) {
    const x = (r() - 0.5) * 190, z = (r() - 0.5) * 190;
    const h = heightAt(x, z);
    if (!accept(x, z, h, r)) continue;
    const s = 0.17 + r() * 0.2 * (0.6 + fbm(x * 0.1, z * 0.1, 2));
    q.setFromEuler(e.set(0, r() * 6.28, 0));
    m4.compose(new THREE.Vector3(x, h - 0.02, z), q, new THREE.Vector3(1 + r() * 0.4, s, 1 + r() * 0.4));
    mesh.setMatrixAt(n, m4);
    col.setHSL(0.25 + (r() - 0.5) * 0.04 + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 0.08, 0.5, 0.4 + r() * 0.08);
    mesh.setColorAt(n, col);
    pts.push([x, z, m4.clone()]); n++;
  }
  mesh.count = n;
  mesh.userData = { uTime, pts };
  return mesh;
}

function makeFlowers(count, accept) {
  const head = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshStandardMaterial({ roughness: 0.6, flatShading: true }), count);
  const stemGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4); stemGeo.translate(0, 0.5, 0);
  const stem = new THREE.InstancedMesh(stemGeo, new THREE.MeshLambertMaterial({ color: '#4f8f35' }), count);
  const palette = ['#ff6b8b', '#ffd166', '#ffffff', '#b28dff', '#ff9f43', '#7ad7ff', '#ff4f6d'].map(C);
  const r = rand(5), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  let n = 0, tries = 0;
  while (n < count && tries++ < count * 30) {
    const x = (r() - 0.5) * 180, z = (r() - 0.5) * 180, h = heightAt(x, z);
    if (!accept(x, z, h, r)) continue;
    if (fbm(x * 0.07 + 30, z * 0.07, 2) < 0.48) continue; // 一叢一叢
    const hh = 0.25 + r() * 0.25;
    m4.compose(new THREE.Vector3(x, h, z), q, new THREE.Vector3(1, hh, 1)); stem.setMatrixAt(n, m4);
    m4.compose(new THREE.Vector3(x, h + hh, z), q, new THREE.Vector3(1, 0.7, 1).multiplyScalar(0.8 + r() * 0.6)); head.setMatrixAt(n, m4);
    head.setColorAt(n, palette[Math.floor(r() * palette.length)]); n++;
  }
  head.count = stem.count = n;
  const g = new THREE.Group(); g.add(stem, head); head.castShadow = false;
  return g;
}

function makeClouds() {
  const g = new THREE.Group(), r = rand(31);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.35, roughness: 1, flatShading: true, fog: false });
  for (let i = 0; i < 16; i++) {
    const c = new THREE.Group();
    const n = 4 + Math.floor(r() * 4);
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(blobGeos[k % 3], mat);
      m.position.set((k - n / 2) * 4 + r() * 2, r() * 2.5, (r() - 0.5) * 4);
      m.scale.setScalar(3.2 + r() * 3 - Math.abs(k - n / 2) * 0.6);
      c.add(m);
    }
    const a = r() * 6.28, d = 140 + r() * 200;
    c.position.set(Math.cos(a) * d, 55 + r() * 40, Math.sin(a) * d);
    c.scale.y = 0.55;
    g.add(c);
  }
  return g;
}

// 海岸浪花：沿著海岸線的一圈，白色泡沫一波波往岸上推
function makeFoam() {
  const N = 900, inner = 2.5, outer = 5, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
    let r = 40; while (r < 140 && heightAt(cx * r, cz * r) > SEA_LEVEL) r += 0.2;
    pos.push(cx * (r - inner), SEA_LEVEL + 0.03, cz * (r - inner), cx * (r + outer), SEA_LEVEL + 0.03, cz * (r + outer));
    uv.push(i / N * 140, -inner, i / N * 140, outer);
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, ...THREE.UniformsLib.fog },
    vertexShader: `varying vec2 vUv; #include <fog_pars_vertex>
      void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition; #include <fog_vertex> }`.replace(/#include <(\w+)>/g, '\n#include <$1>\n'),
    fragmentShader: `uniform float uTime; varying vec2 vUv; #include <fog_pars_fragment>
      void main(){
        float d = vUv.y; float s = vUv.x;
        float wob = sin(s * 1.7 + uTime * 0.7) * 0.25 + sin(s * 4.3 - uTime) * 0.12;
        float shore = (1.0 - smoothstep(0.0, 1.6, d + wob * 0.6)) * smoothstep(-2.5, -0.2, d);
        float ph = fract(d * 0.32 + uTime * 0.22 + wob * 0.15);
        float band = smoothstep(0.0, 0.07, ph) * (1.0 - smoothstep(0.07, 0.22, ph)) * (1.0 - smoothstep(0.5, 5.0, d)) * step(0.0, d);
        float a = max(shore * 0.9, band * 0.7) * (0.75 + 0.25 * sin(s * 9.0 + d * 3.0));
        gl_FragColor = vec4(vec3(1.0), a);
        #include <fog_fragment>
      }`.replace(/#include <(\w+)>/g, '\n#include <$1>\n'),
  });
  const m = new THREE.Mesh(g, mat); m.renderOrder = 2;
  m.userData.tick = (t) => { mat.uniforms.uTime.value = t; };
  return m;
}

// 漂浮的光點（花粉）
function makePollen() {
  const n = 260, p = new Float32Array(n * 3), r = rand(8);
  for (let i = 0; i < n; i++) { p[i * 3] = (r() - 0.5) * 70; p[i * 3 + 1] = 0.5 + r() * 5; p[i * 3 + 2] = (r() - 0.5) * 70; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
  const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(1, 'rgba(255,250,210,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.18, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.userData.tick = (t) => { pts.rotation.y = t * 0.01; pts.position.y = Math.sin(t * 0.3) * 0.3; };
  return pts;
}

// ---------- 組合 ----------
export function createWorld(scene) {
  scene.background = new THREE.Color('#ffe6c4');
  scene.fog = new THREE.Fog('#f3e1c8', 70, 330);
  const sky = makeSky(); scene.add(sky);

  const hemi = new THREE.HemisphereLight('#cfe8ff', '#6f8f4a', 1.15); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d6', 3.0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera; sc.left = sc.bottom = -38; sc.right = sc.top = 38; sc.near = 1; sc.far = 220;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  const terrain = makeTerrain(); scene.add(terrain);
  const sea = makeSea(); scene.add(sea);
  const foam = makeFoam(); scene.add(foam);

  // 樹木與石頭
  const obstacles = [], r = rand(2024), nature = new THREE.Group(); scene.add(nature);
  const okTree = (x, z) => { const h = heightAt(x, z); return coastAt(x, z) - Math.hypot(x, z) > 12 && pathDist(x, z) > 3 && Math.hypot(x, z) > BUILD_RADIUS + 3; };
  let placed = 0;
  for (let i = 0; i < 4000 && placed < 230; i++) {
    const x = (r() - 0.5) * 180, z = (r() - 0.5) * 180;
    if (!okTree(x, z) || fbm(x * 0.05 + 7, z * 0.05, 3) < 0.45) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < 3.4)) continue;
    const h = heightAt(x, z);
    const kind = h > 6 || r() < 0.3 ? 'pine' : r() < 0.18 ? 'blossom' : 'broad';
    const t = makeTree(kind, r); t.position.set(x, h - 0.1, z); t.rotation.y = r() * 6.28; t.scale.setScalar(0.85 + r() * 0.6);
    nature.add(t); obstacles.push({ x, z, r: 0.6 }); placed++;
  }
  // 村莊旁的櫻花樹
  for (const [x, z, k] of [[-24, -10, 'blossom'], [20, -18, 'blossom'], [-28, 14, 'broad'], [24, 22, 'broad'], [-4, -24, 'blossom'], [28, -4, 'pine'], [-20, 26, 'blossom']]) {
    const t = makeTree(k, r); t.position.set(x, heightAt(x, z) - 0.1, z); t.scale.setScalar(1.1); nature.add(t); obstacles.push({ x, z, r: 0.6 });
  }
  const rockGeo = jitter(new THREE.DodecahedronGeometry(1, 0), 0.3, 9);
  for (let i = 0; i < 90; i++) {
    const x = (r() - 0.5) * 170, z = (r() - 0.5) * 170, h = heightAt(x, z);
    if (Math.hypot(x, z) < BUILD_RADIUS + 2 || h < -1 || pathDist(x, z) < 2) continue;
    const m = new THREE.Mesh(rockGeo, MAT.rock); const s = 0.3 + r() * r() * 1.6;
    m.position.set(x, h + s * 0.2, z); m.scale.set(s * (1 + r() * 0.6), s * 0.7, s); m.rotation.y = r() * 6;
    m.castShadow = m.receiveShadow = true; nature.add(m);
    if (s > 0.9) obstacles.push({ x, z, r: s });
  }

  const farmZone = (x, z) => x > -6.5 && x < 16.5 && z > 2.5 && z < 21;
  const inland = (x, z) => coastAt(x, z) - Math.hypot(x, z) > 13;
  const grass = makeGrass(50000, (x, z, h, rr) => inland(x, z) && h < 11 && pathDist(x, z) > 1.25 && !farmZone(x, z) && !(Math.hypot(x + 1.5, z + 3) < 5) && rr() < 0.85);
  scene.add(grass);
  scene.add(makeFlowers(1800, (x, z, h) => inland(x, z) && h < 8 && pathDist(x, z) > 1.6 && !farmZone(x, z) && Math.hypot(x, z) > 14));
  const clouds = makeClouds(); scene.add(clouds);
  const pollen = makePollen(); scene.add(pollen);

  const tmp = new THREE.Matrix4().makeScale(0, 0, 0);
  function hideGrassRect(x0, z0, x1, z1) {
    const { pts } = grass.userData; let ch = false;
    pts.forEach(([x, z], i) => { if (x > x0 && x < x1 && z > z0 && z < z1) { grass.setMatrixAt(i, tmp); ch = true; } });
    if (ch) grass.instanceMatrix.needsUpdate = true;
  }

  return {
    terrain, obstacles, sun, hideGrassRect,
    update(t, focus, camera) {
      grass.userData.uTime.value = t;
      sea.userData.tick(t); pollen.userData.tick(t); foam.userData.tick(t);
      clouds.children.forEach((c, i) => { c.position.x += 0.012 * (1 + (i % 3) * 0.3); if (c.position.x > 340) c.position.x = -340; });
      sky.position.copy(camera.position);
      pollen.position.x = focus.x; pollen.position.z = focus.z;
      sun.position.set(focus.x + SUN_DIR.x * 90, SUN_DIR.y * 90, focus.z + SUN_DIR.z * 90);
      sun.target.position.set(focus.x, 0, focus.z);
    },
  };
}
