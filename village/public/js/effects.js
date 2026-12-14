// 畫面特效：後製（光暈、暈影）與粒子（煙、塵土、收成、水花）
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// ---------- 後製 ----------
export function createPost(renderer, scene, camera) {
  const size = renderer.getSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.32, 0.55, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // 暈影＋一點暖色調
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tDiffuse, vUv);
        vec2 d = vUv - 0.5; float v = (1.0 - smoothstep(0.25, 0.85, length(d * vec2(1.0, 0.8))));
        c.rgb *= mix(0.78, 1.0, v);
        c.rgb = mix(c.rgb, c.rgb * vec3(1.04, 1.0, 0.94), 0.6);
        c.rgb = mix(vec3(dot(c.rgb, vec3(0.299,0.587,0.114))), c.rgb, 1.08);
        gl_FragColor = c; }`,
  }));
  return {
    render() { composer.render(); },
    setSize(w, h) { composer.setSize(w, h); bloom.setSize(w, h); },
  };
}

// ---------- 粒子 ----------
const softTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const ballGeo = new THREE.SphereGeometry(1, 10, 8);
const leafGeo = new THREE.IcosahedronGeometry(1, 0);
const matCache = new Map();
const solidMat = (c) => { if (!matCache.has(c)) matCache.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })); return matCache.get(c); };

const CROP_COLORS = { carrot: ['#ff8a2b', '#6fbf45'], tomato: ['#ec3b2f', '#5fae3e'], wheat: ['#e8c25a', '#f2d98a'], pumpkin: ['#ff922b', '#5fae3e'], sunflower: ['#ffd02e', '#6b3b1f'] };

export class Particles {
  constructor(scene) { this.scene = scene; this.list = []; }

  sprite(pos, { color = '#ffffff', size = 0.5, grow = 1, life = 2, vel = [0, 1, 0], opacity = 0.7, drag = 0.98, gravity = 0 }) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex, color, transparent: true, depthWrite: false, opacity }));
    s.position.copy(pos); s.scale.setScalar(size); this.scene.add(s);
    this.list.push({ o: s, vel: new THREE.Vector3(...vel), life, age: 0, size, grow, opacity, drag, gravity, sprite: true });
  }

  solid(pos, { color, size = 0.08, life = 1.2, vel, geo = ballGeo, gravity = 9 }) {
    const m = new THREE.Mesh(geo, solidMat(color));
    m.position.copy(pos); m.scale.setScalar(size); m.castShadow = true; this.scene.add(m);
    this.list.push({ o: m, vel: new THREE.Vector3(...vel), life, age: 0, size, gravity, spin: Math.random() * 8, drag: 0.99 });
  }

  smoke(pos) {
    this.sprite(pos, { color: '#d8d2ca', size: 0.7, grow: 4, life: 5, opacity: 0.8, vel: [0.25 + Math.random() * 0.15, 0.9 + Math.random() * 0.3, (Math.random() - 0.5) * 0.2], drag: 0.995 });
  }
  dust(pos) {
    this.sprite(pos, { color: '#d9c4a0', size: 0.25, grow: 2.2, life: 0.7, opacity: 0.5, vel: [(Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 0.6] });
  }
  harvest(pos, crop) {
    const [a, b] = CROP_COLORS[crop] || ['#ffd02e', '#6fbf45'];
    for (let i = 0; i < 14; i++) {
      const ang = Math.random() * 6.28, sp = 1.2 + Math.random() * 1.6;
      this.solid(pos, { color: i % 3 ? a : b, geo: i % 3 ? ballGeo : leafGeo, size: 0.05 + Math.random() * 0.06, life: 1.1, vel: [Math.cos(ang) * sp, 3.5 + Math.random() * 2.5, Math.sin(ang) * sp] });
    }
    for (let i = 0; i < 8; i++) this.sprite(pos.clone().add(new THREE.Vector3(0, 0.3, 0)), { color: '#fff3b0', size: 0.18, grow: 0.2, life: 0.9, opacity: 1, vel: [(Math.random() - 0.5) * 3, 2 + Math.random() * 2, (Math.random() - 0.5) * 3], gravity: 3 });
  }
  splash(pos) {
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * 6.28, sp = 0.6 + Math.random() * 1.2;
      this.solid(pos, { color: '#6fd0ff', size: 0.035 + Math.random() * 0.03, life: 0.8, vel: [Math.cos(ang) * sp, 2 + Math.random() * 2, Math.sin(ang) * sp] });
    }
    this.sprite(pos, { color: '#bfeaff', size: 0.6, grow: 2, life: 0.6, opacity: 0.6, vel: [0, 0.2, 0] });
  }
  poof(pos, w) { // 蓋房子的煙塵
    for (let i = 0; i < 26; i++) {
      const ang = Math.random() * 6.28, r = w * (0.4 + Math.random() * 0.4);
      this.sprite(pos.clone().add(new THREE.Vector3(Math.cos(ang) * r, 0.3, Math.sin(ang) * r)), { color: '#e8dcc6', size: 0.8, grow: 3, life: 1.4, opacity: 0.7, vel: [Math.cos(ang) * 1.5, 0.8 + Math.random(), Math.sin(ang) * 1.5], drag: 0.95 });
    }
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.age += dt; const k = p.age / p.life;
      if (k >= 1) { this.scene.remove(p.o); if (p.sprite) p.o.material.dispose(); this.list.splice(i, 1); continue; }
      p.vel.y -= p.gravity * dt; p.vel.multiplyScalar(p.drag);
      p.o.position.addScaledVector(p.vel, dt);
      if (p.sprite) { p.o.scale.setScalar(p.size * (1 + (p.grow - 1) * k)); p.o.material.opacity = p.opacity * (1 - k) * Math.min(1, p.age * 6); }
      else {
        if (p.o.position.y < 0.05) { p.o.position.y = 0.05; p.vel.y *= -0.35; p.vel.x *= 0.6; p.vel.z *= 0.6; }
        p.o.rotation.x += p.spin * dt; p.o.scale.setScalar(p.size * (k > 0.7 ? (1 - k) / 0.3 : 1));
      }
    }
  }
}
