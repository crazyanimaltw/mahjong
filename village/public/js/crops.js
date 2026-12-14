// 田地與作物模型（四個生長階段）
import * as THREE from 'three';
import { TILE } from './shared.js';
import { soil } from './textures.js';

const M = (color, rough = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
const MAT = {
  soilDry: M('#a97c55', 1), soilWet: M('#6b4a32', 0.75),
  leaf: M('#5fae3e', 0.7, { flatShading: true }), leafLight: M('#8fd05a', 0.7, { flatShading: true }), leafDark: M('#3f8a35', 0.8, { flatShading: true }),
  carrot: M('#ff8a2b', 0.55), tomato: M('#ec3b2f', 0.3), tomatoGreen: M('#9ccf4f', 0.4), stake: M('#b88a5a', 0.9),
  wheatG: M('#a8c65a', 0.8), wheatY: M('#e8c25a', 0.7), pumpkin: M('#ff922b', 0.5), pumpkinG: M('#c9cf5a', 0.6), stem: M('#6a8a3a', 0.8),
  petal: M('#ffd02e', 0.5), disc: M('#6b3b1f', 0.9), seed: M('#5a3a22', 0.9),
};
[MAT.soilDry, MAT.soilWet].forEach((m) => { m.map = soil(); });

const G = {
  plot: (() => { const g = new THREE.BoxGeometry(TILE * 0.94, 0.16, TILE * 0.94, 1, 1, 1); g.translate(0, 0.02, 0); return g; })(),
  ball: new THREE.SphereGeometry(1, 16, 12), ico: new THREE.IcosahedronGeometry(1, 0), cone: new THREE.ConeGeometry(1, 1, 10), cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  pumpkin: (() => { const g = new THREE.SphereGeometry(1, 28, 18), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const a = Math.atan2(v.z, v.x); const k = 1 - 0.09 * Math.pow(Math.abs(Math.cos(a * 4)), 0.5); p.setXYZ(i, v.x * k, v.y * 0.72, v.z * k); }
    g.computeVertexNormals(); return g; })(),
};

function add(parent, geo, mat, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz);
  m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
function sprout(g, x, z, s = 1) {
  add(g, G.cyl, MAT.stem, x, 0.15 * s, z, 0.015, 0.14 * s, 0.015);
  add(g, G.ball, MAT.leafLight, x + 0.05 * s, 0.22 * s, z, 0.07 * s, 0.025 * s, 0.04 * s, 0, 0, 0.4);
  add(g, G.ball, MAT.leafLight, x - 0.05 * s, 0.22 * s, z, 0.07 * s, 0.025 * s, 0.04 * s, 0, 0, -0.4);
}

const BUILD = {
  carrot(g, st) {
    for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) {
      if (st === 1) { sprout(g, x, z, 0.8); continue; }
      const s = st === 3 ? 1 : 0.65;
      for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; add(g, G.cone, i % 2 ? MAT.leaf : MAT.leafLight, x + Math.cos(a) * 0.05, 0.3 * s, z + Math.sin(a) * 0.05, 0.05 * s, 0.45 * s, 0.05 * s, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); }
      if (st === 3) add(g, G.cone, MAT.carrot, x, 0.1, z, 0.085, -0.22, 0.085);
    }
  },
  tomato(g, st) {
    if (st === 1) return sprout(g, 0, 0, 1.2);
    const s = st === 3 ? 1 : 0.7;
    add(g, G.cyl, MAT.stake, 0.18, 0.55 * s, -0.12, 0.025, 1.1 * s, 0.025);
    [[0, 0.45, 0, 0.32], [0.12, 0.75, 0.05, 0.25], [-0.12, 0.7, -0.05, 0.24], [0, 0.95, 0, 0.18]].forEach(([x, y, z, r], i) => add(g, G.ico, i % 2 ? MAT.leaf : MAT.leafDark, x * s, y * s, z * s, r * s, r * s * 0.85, r * s, i, i * 2, 0));
    const fruit = st === 3 ? MAT.tomato : MAT.tomatoGreen;
    [[0.26, 0.5, 0.12], [-0.22, 0.62, 0.17], [0.1, 0.82, 0.22], [-0.08, 0.38, -0.27], [0.24, 0.78, -0.12], [-0.27, 0.45, -0.05]].slice(0, st === 3 ? 6 : 3)
      .forEach(([x, y, z]) => add(g, G.ball, fruit, x * s, y * s, z * s, st === 3 ? 0.1 : 0.06));
  },
  wheat(g, st) {
    const n = st === 1 ? 6 : 16, h = st === 1 ? 0.25 : st === 2 ? 0.6 : 0.95;
    for (let i = 0; i < n; i++) {
      const x = ((i % 4) - 1.5) * 0.24 + Math.sin(i * 7) * 0.05, z = (Math.floor(i / 4) - 1.5) * 0.24 + Math.cos(i * 5) * 0.05, tilt = Math.sin(i * 3.1) * 0.12;
      const hh = h * (0.85 + Math.sin(i * 1.7) * 0.15);
      add(g, G.cyl, st === 3 ? MAT.wheatY : MAT.wheatG, x, hh / 2, z, 0.014, hh, 0.014, tilt, 0, tilt);
      if (st >= 2) add(g, G.ball, st === 3 ? MAT.wheatY : MAT.wheatG, x + tilt * hh, hh + 0.08, z + tilt * hh, 0.035, 0.11, 0.035, tilt, 0, tilt);
    }
  },
  pumpkin(g, st) {
    if (st === 1) return sprout(g, 0, 0, 1.1);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + 0.4; add(g, G.ball, MAT.leaf, Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42, 0.2, 0.03, 0.2, 0, a, 0.1); }
    add(g, G.cyl, MAT.stem, 0, 0.05, 0, 0.02, 0.6, 0.02, 0, 0.8, Math.PI / 2);
    const r = st === 3 ? 0.36 : 0.2;
    add(g, G.pumpkin, st === 3 ? MAT.pumpkin : MAT.pumpkinG, 0.05, r * 0.7, 0.05, r);
    add(g, G.cyl, MAT.stem, 0.05, r * 1.4 + 0.04, 0.05, 0.035, 0.12, 0.035, 0.3, 0, 0.2);
  },
  sunflower(g, st) {
    if (st === 1) return sprout(g, 0, 0, 1.3);
    const h = st === 3 ? 1.6 : 0.9;
    add(g, G.cyl, MAT.stem, 0, h / 2, 0, 0.035, h, 0.035);
    [0.35, 0.65].forEach((y, i) => add(g, G.ball, MAT.leaf, (i ? -1 : 1) * 0.14, y * h, 0, 0.15, 0.03, 0.08, 0, 0, (i ? 1 : -1) * 0.4));
    const head = new THREE.Group(); head.position.set(0, h, 0.04); head.rotation.x = 0.35; g.add(head);
    if (st === 3) {
      add(head, G.cyl, MAT.disc, 0, 0, 0, 0.17, 0.06, 0.17, Math.PI / 2);
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; add(head, G.ball, MAT.petal, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0, 0.1, 0.045, 0.02, 0, 0, a); }
    } else add(head, G.ball, MAT.leafDark, 0, 0, 0, 0.1, 0.1, 0.08);
  },
};

const seedMound = (g) => { add(g, G.ball, MAT.seed, 0, 0.1, 0, 0.18, 0.05, 0.18); [[-0.1, 0], [0.08, 0.06], [0.02, -0.09]].forEach(([x, z]) => add(g, G.ball, MAT.leafLight, x, 0.14, z, 0.025)); };

export function buildPlot(plot, stage) {
  const g = new THREE.Group();
  const wet = plot.wet;
  const base = new THREE.Mesh(G.plot, wet ? MAT.soilWet : MAT.soilDry); base.receiveShadow = true; g.add(base);
  if (plot.crop) {
    const c = new THREE.Group(); c.position.y = 0.1; g.add(c);
    if (stage === 0) seedMound(c); else BUILD[plot.crop](c, stage);
    g.userData.cropGroup = c;
  }
  return g;
}
