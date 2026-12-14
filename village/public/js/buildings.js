// 建築物模型：小木屋、穀倉、水井、柵欄、路燈、果樹、花圃、長椅
import * as THREE from 'three';
import { TILE, footprint } from './shared.js';
import { planks, shingles, stone } from './textures.js';
import { makeTree, rand } from './world.js';

const cache = new Map();
function M(color, opts = {}) {
  const k = color + JSON.stringify(Object.keys(opts).map((k) => k + (opts[k]?.uuid || opts[k])));
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...opts }));
  return cache.get(k);
}
function texClone(t, rx, ry) { const c = t.clone(); c.repeat.set(rx, ry); c.needsUpdate = true; return c; }

function box(p, w, h, d, mat, x, y, z, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; p.add(m); return m;
}
function cyl(p, rt, rb, h, mat, x, y, z, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m;
}
function prism(p, shape, depth, mat, x, y, z) { // 山牆（屋頂三角形牆）
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4);
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m;
}

const ROOF_COLORS = ['#c8553d', '#3f6fb5', '#4f8f5b', '#8b5fbf', '#d2873a', '#b8434f'];
const WALL_COLORS = ['#f7e7cf', '#ffe1c4', '#e9f1f7', '#fbe9e9', '#e8dcc2'];
const SHUTTERS = ['#4f8fbf', '#5fa35f', '#c0504d', '#8a6bbf', '#3d6b7a'];

function windowUnit(p, x, y, z, ry, shutter) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; p.add(g);
  box(g, 0.95, 0.95, 0.08, M('#f7f2e8'), 0, 0, 0);
  box(g, 0.78, 0.78, 0.06, M('#ffe7a6', { emissive: '#ffcf6b', emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.1 }), 0, 0, 0.03);
  box(g, 0.06, 0.8, 0.07, M('#f7f2e8'), 0, 0, 0.05); box(g, 0.8, 0.06, 0.07, M('#f7f2e8'), 0, 0, 0.05);
  [-1, 1].forEach((s) => box(g, 0.32, 0.95, 0.05, M(shutter, { map: texClone(planks(true), 0.5, 1) }), s * 0.66, 0, 0.02));
  // 花箱
  box(g, 1.0, 0.2, 0.25, M('#8a5a3a', { map: texClone(planks(), 1, 0.3) }), 0, -0.56, 0.12);
  const r = rand(Math.floor(x * 100 + z * 10));
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), M(['#ff6b8b', '#ffd166', '#ffffff', '#b28dff'][i % 4], { flatShading: true }));
    f.position.set(-0.4 + i * 0.16, -0.4 + r() * 0.05, 0.14); g.add(f);
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), M('#5c9e3e', { flatShading: true })); l.position.set(-0.36 + i * 0.15, -0.45, 0.16); g.add(l);
  }
}

function cottage(b) {
  const g = new THREE.Group(), r = rand(b.seed || 1);
  const roofC = ROOF_COLORS[Math.floor(r() * ROOF_COLORS.length)], wallC = WALL_COLORS[Math.floor(r() * WALL_COLORS.length)], sh = SHUTTERS[Math.floor(r() * SHUTTERS.length)];
  const W = 5.0, D = 4.6, H = 2.7;
  box(g, W + 0.5, 0.45, D + 0.5, M('#ffffff', { map: texClone(stone(), 3, 0.3) }), 0, 0.22, 0);
  const wall = M(wallC, { map: texClone(planks(), 2, 1.3) });
  box(g, W, H, D, wall, 0, 0.45 + H / 2, 0);
  const beam = M('#6e4a30', { map: texClone(planks(true), 0.3, 1) });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, 0.28, H, 0.28, beam, x * W / 2, 0.45 + H / 2, z * D / 2);
  box(g, W + 0.1, 0.2, D + 0.1, beam, 0, 0.45 + H, 0);
  // 山牆
  const RH = 1.9, ov = 0.45;
  const s = new THREE.Shape(); s.moveTo(-D / 2, 0); s.lineTo(D / 2, 0); s.lineTo(0, RH); s.closePath();
  [-1, 1].forEach((k) => { const m = prism(g, s, 0.2, wall, k * (W / 2 - 0.1), 0.45 + H + 0.1, 0); m.rotation.y = Math.PI / 2; });
  // 屋頂
  const slope = Math.hypot(D / 2 + ov, RH + ov * RH / (D / 2)), ang = Math.atan2(RH, D / 2);
  const roofM = M(roofC, { map: texClone(shingles(), 3, 2), roughness: 0.7 });
  [-1, 1].forEach((k) => {
    const m = box(g, W + ov * 2, 0.16, slope, roofM, 0, 0.45 + H + 0.1 + RH / 2 - ov * 0.45, k * (D / 4 + ov * 0.1));
    m.rotation.x = k * ang;
  });
  box(g, W + ov * 2 + 0.05, 0.22, 0.3, M('#6e4a30'), 0, 0.45 + H + RH + 0.12, 0);
  // 煙囪
  box(g, 0.7, 2.0, 0.7, M('#ffffff', { map: texClone(stone(), 0.6, 1) }), W * 0.28, 0.45 + H + RH * 0.65, -D * 0.22);
  box(g, 0.85, 0.15, 0.85, M('#5a5550'), W * 0.28, 0.45 + H + RH * 0.65 + 1.05, -D * 0.22);
  const smokeAt = new THREE.Object3D(); smokeAt.name = 'chimney'; smokeAt.position.set(W * 0.28, 0.45 + H + RH * 0.65 + 1.25, -D * 0.22); g.add(smokeAt);
  // 門
  const fz = D / 2 + 0.02;
  box(g, 1.25, 2.05, 0.12, M('#f7f2e8'), 0, 0.45 + 1.02, fz);
  box(g, 1.05, 1.9, 0.1, M('#8a4f2c', { map: texClone(planks(true), 0.5, 1) }), 0, 0.45 + 0.95, fz + 0.03);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), M('#ffcc4d', { metalness: 0.8, roughness: 0.3 })); knob.position.set(0.35, 1.4, fz + 0.12); g.add(knob);
  const arch = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20, 0, Math.PI), M('#ffe7a6', { emissive: '#ffcf6b', emissiveIntensity: 0.5 })); arch.position.set(0, 2.15, fz + 0.09); g.add(arch);
  // 門前階梯與雨棚
  box(g, 1.7, 0.18, 0.7, M('#ffffff', { map: texClone(stone(), 1, 0.2) }), 0, 0.09, fz + 0.45);
  const awn = box(g, 1.8, 0.1, 0.8, roofM, 0, 2.75, fz + 0.35); awn.rotation.x = 0.35;
  [-1, 1].forEach((k) => box(g, 0.1, 2.3, 0.1, beam, k * 0.8, 1.6, fz + 0.65));
  // 窗戶
  windowUnit(g, -1.55, 1.95, fz, 0, sh); windowUnit(g, 1.55, 1.95, fz, 0, sh);
  windowUnit(g, W / 2 + 0.02, 1.95, 0, Math.PI / 2, sh); windowUnit(g, -W / 2 - 0.02, 1.95, 0, -Math.PI / 2, sh);
  // 門口小燈籠
  box(g, 0.2, 0.3, 0.2, M('#fff3c4', { emissive: '#ffcf6b', emissiveIntensity: 1.2 }), 0.95, 2.3, fz + 0.15);
  // 樹叢
  [[-2.2, 2.9], [2.3, 2.9], [-2.9, -1.5]].forEach(([x, z]) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), M('#4f9a3a', { flatShading: true })); m.position.set(x, 0.4, z); m.scale.set(1.2, 0.8, 1); m.castShadow = true; g.add(m); });
  return g;
}

function barn(b) {
  const g = new THREE.Group();
  const W = 7.0, D = 5.6, H = 2.8;
  const red = M('#b8433a', { map: texClone(planks(true), 3, 1.2) }), trim = M('#f5f0e6');
  box(g, W + 0.4, 0.3, D + 0.4, M('#ffffff', { map: texClone(stone(), 3, 0.25) }), 0, 0.15, 0);
  box(g, W, H, D, red, 0, 0.3 + H / 2, 0);
  // 馬薩式（雙斜）山牆
  const s = new THREE.Shape(); s.moveTo(-D / 2, 0); s.lineTo(D / 2, 0); s.lineTo(D / 2 - 0.6, 1.3); s.lineTo(0, 2.1); s.lineTo(-D / 2 + 0.6, 1.3); s.closePath();
  [-1, 1].forEach((k) => { const m = prism(g, s, 0.2, red, k * (W / 2 - 0.1), 0.3 + H, 0); m.rotation.y = Math.PI / 2; });
  const roofM = M('#4a4f5a', { map: texClone(shingles(), 4, 1.5), roughness: 0.75 });
  const yb = 0.3 + H;
  [-1, 1].forEach((k) => {
    const a = box(g, W + 0.6, 0.15, 1.55, roofM, 0, yb + 0.65, k * (D / 2 - 0.28)); a.rotation.x = k * 1.13;
    const c = box(g, W + 0.6, 0.15, 2.5, roofM, 0, yb + 1.72, k * (D / 4 - 0.3)); c.rotation.x = k * 0.35;
  });
  // 正面大門 (+z)
  const fz = D / 2 + 0.03;
  box(g, 2.6, 2.4, 0.08, M('#8f2f28', { map: texClone(planks(true), 1, 1) }), 0, 0.3 + 1.2, fz);
  [[0, 2.55, 2.8, 0.14], [0, 0.35, 2.8, 0.14]].forEach(([x, y, w, h]) => box(g, w, h, 0.1, trim, x, y + 0.05, fz + 0.04));
  [-1.33, 0, 1.33].forEach((x) => box(g, 0.14, 2.4, 0.1, trim, x, 1.5, fz + 0.04));
  [-0.66, 0.66].forEach((x) => { const d1 = box(g, 0.12, 2.9, 0.06, trim, x, 1.5, fz + 0.08); d1.rotation.z = 0.5; const d2 = box(g, 0.12, 2.9, 0.06, trim, x, 1.5, fz + 0.08); d2.rotation.z = -0.5; });
  // 乾草窗
  box(g, 1.1, 0.9, 0.08, trim, 0, yb + 0.9, fz); box(g, 0.9, 0.7, 0.06, M('#3a2418'), 0, yb + 0.9, fz + 0.03);
  for (const x of [-W / 2, W / 2]) for (const z of [-D / 2, D / 2]) box(g, 0.18, H, 0.18, trim, x, 0.3 + H / 2, z);
  // 乾草堆
  const hay = M('#e6c35c', { roughness: 1 });
  [[-2.6, 3.6], [-1.6, 3.9], [-2.1, 3.7, 1]].forEach(([x, z, up]) => { const m = cyl(g, 0.45, 0.45, 0.8, hay, x, up ? 1.0 : 0.45, z, 16); m.rotation.z = Math.PI / 2; });
  return g;
}

function well() {
  const g = new THREE.Group();
  const st = M('#ffffff', { map: texClone(stone(), 2, 0.5) });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.1, 0.9, 20, 1, true), st); ring.position.y = 0.45; ring.castShadow = true; g.add(ring);
  const top = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.12, 8, 24), M('#8e8a84')); top.rotation.x = Math.PI / 2; top.position.y = 0.9; g.add(top);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.95, 24), M('#2c8db8', { roughness: 0.05 })); water.rotation.x = -Math.PI / 2; water.position.y = 0.55; g.add(water);
  const wood = M('#7a5233', { map: texClone(planks(true), 0.3, 1) });
  [-1, 1].forEach((k) => box(g, 0.16, 2.2, 0.16, wood, k * 0.95, 1.1, 0));
  cyl(g, 0.08, 0.08, 2.0, wood, 0, 1.75, 0).rotation.z = Math.PI / 2;
  const roofM = M('#c8553d', { map: texClone(shingles(), 1, 1) });
  [-1, 1].forEach((k) => { const r = box(g, 2.5, 0.1, 1.2, roofM, 0, 2.45, k * 0.48); r.rotation.x = k * 0.65; });
  const bucket = cyl(g, 0.17, 0.13, 0.25, M('#9b6b43'), 0.25, 1.35, 0, 10);
  const rope = cyl(g, 0.015, 0.015, 0.3, M('#e8d5a8'), 0.25, 1.6, 0, 4);
  return g;
}

function fence() {
  const g = new THREE.Group(), w = M('#a5784e', { map: texClone(planks(), 0.4, 0.3) });
  [-1, 1].forEach((k) => { box(g, 0.16, 1.0, 0.16, w, k * TILE / 2, 0.5, 0); const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.15, 4), w); cap.position.set(k * TILE / 2, 1.07, 0); cap.rotation.y = Math.PI / 4; g.add(cap); });
  box(g, TILE, 0.1, 0.07, w, 0, 0.75, 0); box(g, TILE, 0.1, 0.07, w, 0, 0.4, 0);
  return g;
}

function lamp() {
  const g = new THREE.Group(), iron = M('#2f3238', { metalness: 0.6, roughness: 0.4 });
  cyl(g, 0.2, 0.25, 0.2, iron, 0, 0.1, 0); cyl(g, 0.06, 0.07, 2.6, iron, 0, 1.4, 0);
  box(g, 0.5, 0.05, 0.08, iron, 0.18, 2.6, 0);
  const lan = new THREE.Group(); lan.position.set(0.4, 2.35, 0); g.add(lan);
  box(lan, 0.34, 0.42, 0.34, M('#fff1b8', { emissive: '#ffc95a', emissiveIntensity: 1.6 }), 0, 0, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 4), iron); cap.position.y = 0.32; cap.rotation.y = Math.PI / 4; lan.add(cap);
  box(lan, 0.4, 0.05, 0.4, iron, 0, -0.23, 0);
  return g;
}

function fruittree(b) { const t = makeTree('broad', rand(b.seed || 3), true); t.scale.setScalar(0.85); return t; }

function flowerbed(b) {
  const g = new THREE.Group(), r = rand(b.seed || 5);
  const w = M('#8a5a3a', { map: texClone(planks(), 1, 0.3) });
  box(g, TILE * 2 - 0.1, 0.3, TILE - 0.1, w, 0, 0.15, 0);
  box(g, TILE * 2 - 0.3, 0.05, TILE - 0.3, M('#5a3a24'), 0, 0.3, 0);
  const cols = ['#ff4f6d', '#ffd166', '#ffffff', '#b28dff', '#ff9f43', '#ff8fc4'];
  for (let i = 0; i < 26; i++) {
    const x = (r() - 0.5) * (TILE * 2 - 0.5), z = (r() - 0.5) * (TILE - 0.5), h = 0.25 + r() * 0.3;
    cyl(g, 0.015, 0.015, h, M('#4f8f35'), x, 0.3 + h / 2, z, 4);
    const c = cols[Math.floor(r() * cols.length)];
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 0), M(c, { flatShading: true })); head.position.set(x, 0.32 + h, z); head.castShadow = true; g.add(head);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), M('#5c9e3e', { flatShading: true })); leaf.position.set(x + 0.05, 0.38, z); leaf.scale.y = 0.5; g.add(leaf);
  }
  return g;
}

function bench() {
  const g = new THREE.Group(), w = M('#b07a4a', { map: texClone(planks(), 1, 0.2) }), iron = M('#2f3238', { metalness: 0.5, roughness: 0.4 });
  for (let i = 0; i < 3; i++) box(g, 2.4, 0.07, 0.16, w, 0, 0.5, -0.18 + i * 0.18);
  for (let i = 0; i < 2; i++) { const s = box(g, 2.4, 0.16, 0.06, w, 0, 0.8 + i * 0.22, -0.34); s.rotation.x = -0.15; }
  [-1, 1].forEach((k) => { box(g, 0.08, 0.5, 0.5, iron, k * 1.05, 0.25, -0.05); box(g, 0.08, 0.6, 0.08, iron, k * 1.05, 0.8, -0.32); });
  return g;
}

const BUILDERS = { cottage, barn, well, fence, lamp, fruittree, flowerbed, bench };

export function createBuilding(b) {
  const inner = BUILDERS[b.type](b);
  const g = new THREE.Group(); g.add(inner);
  inner.rotation.y = b.rot * Math.PI / 2; // rot 1 = 門朝 +x
  const f = footprint(b.type, b.rot);
  g.position.set((b.tx + f.w / 2) * TILE, 0, (b.tz + f.d / 2) * TILE);
  g.userData.building = b;
  return g;
}

// 建造預覽（半透明）
const ghostOk = new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0.45, depthWrite: false });
const ghostBad = new THREE.MeshBasicMaterial({ color: '#ff6b6b', transparent: true, opacity: 0.45, depthWrite: false });
export function createGhost(type, rot) {
  const g = createBuilding({ type, rot, tx: 0, tz: 0, seed: 1 });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.userData.setOk = (ok) => g.traverse((o) => { if (o.isMesh) o.material = ok ? ghostOk : ghostBad; });
  return g;
}
