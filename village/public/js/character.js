// 可自訂外觀的 Q 版角色
import * as THREE from 'three';

export const SKINS = ['#ffe3cc', '#f8cfa8', '#e9b083', '#c98b5e', '#94603d'];
export const HAIR_COLORS = ['#2b1d16', '#5b3a24', '#a8643a', '#f0c46a', '#e0574f', '#7b6cf0', '#f4f1ea', '#ff9cc0', '#4fb0a5'];
export const CLOTHES = ['#ff7a6b', '#ffb84d', '#ffe066', '#7fd17f', '#5ec2e8', '#6c8cff', '#b07cff', '#ff8fc4', '#f7f3ea', '#3d4a5c', '#8c5a3c', '#2f7d5a'];
export const HAIR_STYLES = [['short', '短髮'], ['long', '長髮'], ['bun', '丸子頭'], ['twin', '雙馬尾'], ['spiky', '刺刺頭'], ['bob', '妹妹頭']];
export const HATS = [['none', '無'], ['straw', '草帽'], ['beanie', '毛帽'], ['cap', '棒球帽'], ['flower', '花朵'], ['crown', '小皇冠']];
export const OUTFITS = [['tee', '短T'], ['overall', '吊帶褲'], ['dress', '洋裝'], ['hoodie', '帽T']];

export function randomAppearance(name = '') {
  const p = (a) => a[Math.floor(Math.random() * a.length)];
  return { name, skin: p(SKINS), hair: p(HAIR_STYLES)[0], hairColor: p(HAIR_COLORS), hat: p(HATS)[0], outfit: p(OUTFITS)[0], top: p(CLOTHES), bottom: p(CLOTHES) };
}

const G = {
  head: new THREE.SphereGeometry(0.36, 40, 28),
  eye: new THREE.SphereGeometry(1, 16, 12),
  limb: new THREE.CapsuleGeometry(1, 1, 6, 14),
  ball: new THREE.SphereGeometry(1, 24, 16),
  circle: new THREE.CircleGeometry(1, 20),
  smile: new THREE.TorusGeometry(0.05, 0.014, 6, 16, Math.PI),
};
const matCache = new Map();
function mat(color, rough = 0.65, extra = {}) {
  const k = color + rough + JSON.stringify(extra);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }));
  return matCache.get(k);
}
function darker(hex, f = 0.75) { return '#' + new THREE.Color(hex).multiplyScalar(f).getHexString(); }

function mesh(geo, material, pos, scale, parent) {
  const m = new THREE.Mesh(geo, material);
  if (pos) m.position.set(...pos);
  if (scale) typeof scale === 'number' ? m.scale.setScalar(scale) : m.scale.set(...scale);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m); return m;
}

export class Character {
  constructor(ap) {
    this.root = new THREE.Group();
    this.body = new THREE.Group(); this.root.add(this.body);
    this.phase = 0; this.emote = null; this.emoteT = 0; this.action = 0; this.speed = 0;
    this.setAppearance(ap);
  }

  setAppearance(ap) {
    this.ap = { ...ap };
    this.body.clear();
    const b = this.body, skin = mat(ap.skin, 0.55), top = mat(ap.top, 0.75), bottom = mat(ap.bottom, 0.8);
    const shoe = mat('#5a3b2a', 0.6), hairM = mat(ap.hairColor, 0.5);

    // 腿
    this.legs = [-1, 1].map((s) => {
      const pivot = new THREE.Group(); pivot.position.set(0.11 * s, 0.48, 0); b.add(pivot);
      mesh(G.limb, ap.outfit === 'dress' ? skin : bottom, [0, -0.2, 0], [0.085, 0.16, 0.085], pivot);
      mesh(G.ball, shoe, [0, -0.43, 0.04], [0.1, 0.07, 0.14], pivot);
      return pivot;
    });
    // 身體
    const torso = new THREE.Group(); torso.position.y = 0.52; b.add(torso); this.torso = torso;
    mesh(G.limb, top, [0, 0.22, 0], [0.21, 0.14, 0.17], torso);
    if (ap.outfit === 'dress') {
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.33, 0.32, 24), top); skirt.position.y = 0.02; skirt.castShadow = true; torso.add(skirt);
    } else {
      mesh(G.ball, bottom, [0, 0.02, 0], [0.215, 0.12, 0.175], torso);
    }
    if (ap.outfit === 'overall') {
      mesh(G.ball, bottom, [0, 0.16, 0.06], [0.16, 0.14, 0.13], torso);
      [-1, 1].forEach((s) => { mesh(G.limb, bottom, [0.1 * s, 0.33, 0.085], [0.025, 0.08, 0.025], torso).rotation.x = -0.2; mesh(G.ball, mat('#ffd24d', 0.3, { metalness: 0.6 }), [0.1 * s, 0.24, 0.175], 0.022, torso); });
    }
    if (ap.outfit === 'hoodie') {
      mesh(G.ball, top, [0, 0.38, -0.12], [0.2, 0.1, 0.12], torso);
      mesh(G.ball, mat(darker(ap.top), 0.8), [0, 0.12, 0.155], [0.13, 0.06, 0.04], torso);
      [-1, 1].forEach((s) => mesh(G.limb, mat('#ffffff', 0.6), [0.05 * s, 0.25, 0.16], [0.008, 0.05, 0.008], torso));
    }
    if (ap.outfit === 'tee') mesh(G.ball, mat(darker(ap.top, 0.85), 0.8), [0, 0.36, 0.06], [0.1, 0.03, 0.08], torso);
    // 手臂
    this.arms = [-1, 1].map((s) => {
      const pivot = new THREE.Group(); pivot.position.set(0.25 * s, 0.38, 0); torso.add(pivot);
      mesh(G.limb, top, [0.02 * s, -0.12, 0], [0.065, 0.1, 0.065], pivot);
      mesh(G.ball, skin, [0.03 * s, -0.29, 0], 0.07, pivot);
      return pivot;
    });
    // 頭
    const head = new THREE.Group(); head.position.y = 0.8; torso.add(head); this.head = head;
    mesh(G.head, skin, [0, 0, 0], null, head);
    this.eyes = [];
    [-1, 1].forEach((s) => {
      mesh(G.ball, skin, [0.35 * s, -0.02, 0], [0.06, 0.09, 0.06], head);
      const eye = mesh(G.eye, mat('#2a1d1a', 0.25), [0.13 * s, 0.0, 0.31], [0.05, 0.068, 0.035], head);
      eye.rotation.y = 0.35 * s; this.eyes.push(eye);
      const hl = mesh(G.eye, mat('#ffffff', 0.2, { emissive: '#ffffff', emissiveIntensity: 0.6 }), [0.13 * s + 0.017, 0.028, 0.34], [0.017, 0.02, 0.01], head); this.eyes.push(hl);
      const blush = mesh(G.circle, mat('#ff8a8a', 0.9, { transparent: true, opacity: 0.45 }), [0.2 * s, -0.08, 0.282], 0.05, head);
      blush.rotation.y = 0.62 * s; blush.castShadow = false;
    });
    const smile = mesh(G.smile, mat('#8a3b32', 0.5), [0, -0.1, 0.345], null, head); smile.rotation.set(0.15, 0, Math.PI);
    this.buildHair(head, hairM, ap);
    this.buildHat(head, ap);
    this.headTop = 1.95;
  }

  buildHair(head, m, ap) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.385, 36, 20, 0, Math.PI * 2, 0, Math.PI * 0.52), m);
    cap.rotation.x = -0.32; cap.position.set(0, 0.03, -0.02); cap.castShadow = true; head.add(cap);
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.38, 30, 18, Math.PI, Math.PI, Math.PI * 0.3, Math.PI * 0.42), m);
    back.castShadow = true; head.add(back);
    // 瀏海
    for (let i = -2; i <= 2; i++) {
      const f = mesh(G.ball, m, [i * 0.1, 0.2 - Math.abs(i) * 0.03, 0.27 - Math.abs(i) * 0.04], [0.09, 0.075, 0.06], head);
      f.rotation.z = i * 0.25;
    }
    const st = ap.hair;
    if (st === 'long') { mesh(G.ball, m, [0, -0.25, -0.2], [0.36, 0.5, 0.2], head); [-1, 1].forEach((s) => mesh(G.ball, m, [0.3 * s, -0.25, -0.02], [0.09, 0.35, 0.14], head)); }
    if (st === 'bob') { mesh(G.ball, m, [0, -0.08, -0.08], [0.42, 0.3, 0.36], head); }
    if (st === 'bun') { mesh(G.ball, m, [0, 0.36, -0.18], 0.15, head); mesh(G.ball, mat('#ff6b8b', 0.5), [0, 0.28, -0.14], [0.12, 0.03, 0.12], head); }
    if (st === 'twin') [-1, 1].forEach((s) => {
      mesh(G.ball, m, [0.42 * s, -0.12, -0.1], [0.12, 0.28, 0.12], head).rotation.z = 0.35 * s;
      mesh(G.ball, mat('#ff6b8b', 0.5), [0.36 * s, 0.08, -0.1], 0.05, head);
    });
    if (st === 'spiky') for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2, c = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 8), m);
      c.position.set(Math.cos(a) * 0.2, 0.32, Math.sin(a) * 0.2 - 0.05); c.lookAt(Math.cos(a) * 0.6, 0.9, Math.sin(a) * 0.6 - 0.05); c.rotateX(Math.PI / 2); c.castShadow = true; head.add(c);
    }
    if (st === 'short') mesh(G.ball, m, [0, 0.05, -0.12], [0.37, 0.32, 0.3], head);
  }

  buildHat(head, ap) {
    const h = ap.hat;
    if (h === 'straw') {
      const straw = mat('#f1cf7a', 0.9);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.035, 40), straw); brim.position.y = 0.22; brim.rotation.x = -0.12; brim.castShadow = true; head.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.24, 32), straw); crown.position.set(0, 0.34, -0.015); crown.rotation.x = -0.12; crown.castShadow = true; head.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.362, 0.362, 0.07, 32, 1, true), mat('#d94848', 0.6)); band.position.set(0, 0.27, -0.008); band.rotation.x = -0.12; head.add(band);
    }
    if (h === 'beanie') {
      const c = mat(ap.top, 0.95);
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.4, 30, 16, 0, Math.PI * 2, 0, Math.PI * 0.45), c); s.position.y = 0.04; s.rotation.x = -0.2; s.castShadow = true; head.add(s);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.05, 10, 30), mat(darker(ap.top), 0.95)); rim.rotation.x = Math.PI / 2 - 0.2; rim.position.set(0, 0.12, 0.02); head.add(rim);
      mesh(G.ball, mat('#ffffff', 1), [0, 0.46, -0.08], 0.09, head);
    }
    if (h === 'cap') {
      const c = mat(ap.top, 0.6);
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.395, 30, 16, 0, Math.PI * 2, 0, Math.PI * 0.42), c); s.position.y = 0.06; s.rotation.x = -0.15; s.castShadow = true; head.add(s);
      const visor = mesh(G.ball, c, [0, 0.17, 0.36], [0.24, 0.025, 0.2], head); visor.rotation.x = 0.15;
      mesh(G.ball, mat('#ffffff', 0.5), [0, 0.45, -0.05], 0.035, head);
    }
    if (h === 'flower') {
      const g = new THREE.Group(); g.position.set(0.24, 0.26, 0.17); g.rotation.set(0.4, 0.5, -0.4); head.add(g);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; mesh(G.ball, mat('#ff8fb8', 0.6), [Math.cos(a) * 0.07, Math.sin(a) * 0.07, 0], [0.055, 0.055, 0.02], g); }
      mesh(G.ball, mat('#ffd34d', 0.5), [0, 0, 0.015], 0.04, g);
    }
    if (h === 'crown') {
      const gold = mat('#ffcc33', 0.25, { metalness: 0.8 });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 24, 1, true), gold); ring.position.y = 0.4; head.add(ring);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const c = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 8), gold); c.position.set(Math.cos(a) * 0.2, 0.5, Math.sin(a) * 0.2); head.add(c); mesh(G.ball, mat(['#ff4f6d', '#4fc3ff', '#7cff7c'][i % 3], 0.2), [Math.cos(a) * 0.205, 0.4, Math.sin(a) * 0.205], 0.025, head); }
    }
  }

  playEmote(e) { this.emote = e; this.emoteT = 0; }
  playAction() { this.action = 1; }

  update(dt, speed, airborne = false) {
    // 眨眼
    this.blinkT = (this.blinkT ?? Math.random() * 3) - dt;
    if (this.blinkT < -0.13) this.blinkT = 2.2 + Math.random() * 3;
    const open = this.blinkT < 0 ? 0.12 : 1;
    this.eyes.forEach((e, i) => { e.scale.y = (i % 2 ? 0.02 : 0.068) * open; });
    this.speed += (speed - this.speed) * Math.min(1, dt * 10);
    const s = this.speed;
    this.phase += dt * (4 + s * 1.6);
    const sw = Math.sin(this.phase) * Math.min(1, s / 3);
    this.legs[0].rotation.x = sw * 0.75; this.legs[1].rotation.x = -sw * 0.75;
    this.arms[0].rotation.x = -sw * 0.6; this.arms[1].rotation.x = sw * 0.6;
    this.arms[0].rotation.z = -0.12; this.arms[1].rotation.z = 0.12;
    this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.06 * Math.min(1, s / 3) + Math.sin(this.phase * 0.5) * 0.008;
    this.torso.rotation.z = 0; this.body.rotation.y = 0; this.head.rotation.set(0, 0, 0);
    this.torso.rotation.x = Math.min(1, s / 6) * 0.12;
    if (airborne) { this.legs[0].rotation.x = -0.5; this.legs[1].rotation.x = 0.3; this.arms[0].rotation.z = -1.1; this.arms[1].rotation.z = 1.1; }

    if (this.action > 0) {
      this.action = Math.max(0, this.action - dt * 2.2);
      const k = Math.sin((1 - this.action) * Math.PI);
      this.arms[1].rotation.x = -2.2 * k; this.arms[0].rotation.x = -1.2 * k; this.torso.rotation.x = 0.3 * k;
    }
    if (this.emote) {
      this.emoteT += dt; const t = this.emoteT;
      if (this.emote === 'wave') { this.arms[1].rotation.z = 2.6 + Math.sin(t * 12) * 0.35; this.head.rotation.z = Math.sin(t * 3) * 0.1; }
      if (this.emote === 'dance') {
        this.body.rotation.y = t * 6; this.body.position.y = Math.abs(Math.sin(t * 8)) * 0.15;
        this.arms[0].rotation.z = -2.5 + Math.sin(t * 8) * 0.4; this.arms[1].rotation.z = 2.5 - Math.sin(t * 8) * 0.4;
      }
      if (this.emote === 'heart' || this.emote === 'laugh') { this.head.rotation.x = Math.sin(t * 10) * 0.12; this.arms[0].rotation.z = -0.5; this.arms[1].rotation.z = 0.5; this.body.position.y = Math.abs(Math.sin(t * 7)) * 0.08; }
      if (this.emote === 'bow') { this.torso.rotation.x = Math.sin(Math.min(1, t / 1.5) * Math.PI) * 0.8; }
      if (t > 2.6) this.emote = null;
    }
  }
}
