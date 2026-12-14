// 田園小鎮 Online — 主程式
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import * as S from './shared.js';
import { createWorld, heightAt, SEA_LEVEL } from './world.js';
import { Character, SKINS, HAIR_COLORS, CLOTHES, HAIR_STYLES, HATS, OUTFITS, randomAppearance } from './character.js';
import { buildPlot } from './crops.js';
import { createBuilding, createGhost } from './buildings.js';
import { createPost, Particles } from './effects.js';

const $ = (id) => document.getElementById(id);

// ---------- 繪圖 ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
$('app').appendChild(renderer.domElement);
const labels = new CSS2DRenderer();
labels.setSize(innerWidth, innerHeight);
Object.assign(labels.domElement.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
document.body.insertBefore(labels.domElement, $('creator'));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 2000);
const world = createWorld(scene);
const post = createPost(renderer, scene, camera);
const particles = new Particles(scene);
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); labels.setSize(innerWidth, innerHeight); post.setSize(innerWidth, innerHeight);
});

// ---------- 狀態 ----------
const st = {
  mode: 'creator', id: null, offset: 0, inv: S.newInventory(),
  world: S.createWorldState(), players: new Map(),
  tool: 'till', seed: 'carrot', bType: 'cottage', rot: 0, hover: null,
};
const now = () => Date.now() + st.offset;
const plotMeshes = new Map(), bMeshes = new Map();
const farmGroup = new THREE.Group(), townGroup = new THREE.Group(); scene.add(farmGroup, townGroup);

// ---------- 角色 ----------
function makeLabel(cls, text) { const d = document.createElement('div'); d.className = cls; d.textContent = text; return new CSS2DObject(d); }
function spawnPlayer(p, isMe = false) {
  const char = new Character(p.ap);
  const label = makeLabel('nametag' + (isMe ? ' me' : ''), p.name);
  label.position.y = 2.2; char.root.add(label);
  char.root.position.set(p.x, p.y ?? heightAt(p.x, p.z), p.z); char.root.rotation.y = p.ry || 0;
  char.root.traverse((o) => { o.userData.playerId = p.id; });
  scene.add(char.root);
  const rec = { id: p.id, name: p.name, ap: p.ap, char, label, target: { x: p.x, y: p.y || 0, z: p.z, ry: p.ry || 0 }, anim: p.anim, isMe };
  st.players.set(p.id, rec);
  refreshOnline();
  return rec;
}
function removePlayer(id) { const r = st.players.get(id); if (!r) return; r.label.removeFromParent(); r.bubble?.removeFromParent(); scene.remove(r.char.root); st.players.delete(id); refreshOnline(); }

function sayBubble(rec, text) {
  if (rec.bubble) rec.bubble.removeFromParent();
  const b = makeLabel('bubble', text); b.position.y = 2.25; rec.char.root.add(b); rec.bubble = b;
  clearTimeout(rec.bubbleT); rec.bubbleT = setTimeout(() => { b.removeFromParent(); if (rec.bubble === b) rec.bubble = null; }, 5000);
}
function fx(icon, x, y, z) {
  const o = makeLabel('fx', icon); o.position.set(x, y, z); scene.add(o);
  setTimeout(() => o.removeFromParent(), 1600);
}
const EMOTE_ICON = { wave: '👋', dance: '🎵', heart: '❤️', laugh: '😆', bow: '🙇' };

// ---------- 田地與建築 ----------
function plotVisual(key) {
  const plot = st.world.plots[key];
  const old = plotMeshes.get(key);
  if (!plot) { if (old) farmGroup.remove(old.mesh); plotMeshes.delete(key); return; }
  const t = now(), stage = S.stageOf(S.cropProgress(plot, t)), wet = (plot.dryAt || 0) > t;
  const sig = `${plot.crop}|${stage}|${wet}`;
  if (old && old.sig === sig) return;
  if (old) farmGroup.remove(old.mesh);
  const [tx, tz] = key.split(',').map(Number), [x, z] = S.tileCenter(tx, tz);
  const mesh = buildPlot({ ...plot, wet }, stage);
  mesh.position.set(x, 0, z); mesh.userData.key = key;
  farmGroup.add(mesh);
  plotMeshes.set(key, { mesh, sig });
  if (!old) world.hideGrassRect(x - S.TILE / 2, z - S.TILE / 2, x + S.TILE / 2, z + S.TILE / 2);
}
function addBuilding(b) {
  st.world.buildings[b.id] = b;
  const g = createBuilding(b); townGroup.add(g); bMeshes.set(b.id, g);
  const f = S.footprint(b.type, b.rot);
  world.hideGrassRect(b.tx * S.TILE - 0.3, b.tz * S.TILE - 0.3, (b.tx + f.w) * S.TILE + 0.3, (b.tz + f.d) * S.TILE + 0.3);
}
function removeBuilding(id) { const g = bMeshes.get(id); if (g) townGroup.remove(g); bMeshes.delete(id); delete st.world.buildings[id]; }
function colliders() {
  const out = [];
  for (const b of Object.values(st.world.buildings)) {
    const f = S.footprint(b.type, b.rot), x0 = b.tx * S.TILE, z0 = b.tz * S.TILE, x1 = (b.tx + f.w) * S.TILE, z1 = (b.tz + f.d) * S.TILE;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (b.type === 'fence') out.push(b.rot % 2 ? [cx - 0.12, z0, cx + 0.12, z1] : [x0, cz - 0.12, x1, cz + 0.12]);
    else if (b.type === 'lamp' || b.type === 'fruittree') out.push([cx - 0.25, cz - 0.25, cx + 0.25, cz + 0.25]);
    else out.push([x0 + 0.25, z0 + 0.25, x1 - 0.25, z1 - 0.25]);
  }
  return out;
}

// ---------- 網路 ----------
let ws = null, offline = false;
function send(m) {
  if (!offline) { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); return; }
  // 離線模式：在本機套用規則
  const meRec = st.players.get(st.id);
  if (m.t === 'move') return;
  if (m.t === 'chat') return handle({ t: 'chat', id: st.id, name: meRec.name, text: m.text });
  if (m.t === 'emote') return handle({ t: 'emote', id: st.id, e: m.e });
  const r = S.applyAction(st.world, { name: meRec.name, inv: st.inv, x: me.x, z: me.z }, m, now());
  [...r.pub, ...r.priv].forEach(handle);
}

function handle(m) {
  switch (m.t) {
    case 'welcome': {
      st.id = m.id; st.offset = m.now - Date.now(); st.inv = m.inv;
      loadWorld(m.world);
      for (const p of m.players) if (p.id !== m.id) spawnPlayer(p);
      break;
    }
    case 'join': spawnPlayer(m.p); break;
    case 'leave': removePlayer(m.id); break;
    case 'move': { const r = st.players.get(m.id); if (r) { Object.assign(r.target, m); r.anim = m.anim; } break; }
    case 'chat': {
      addLog(m.sys ? null : m.name, m.text);
      const r = st.players.get(m.id); if (r) sayBubble(r, m.text);
      break;
    }
    case 'emote': { const r = st.players.get(m.id); if (r) { r.char.playEmote(m.e); const p = r.char.root.position; fx(EMOTE_ICON[m.e] || '✨', p.x, p.y + 2.6, p.z); } break; }
    case 'gift': {
      const a = st.players.get(m.from), b = st.players.get(m.to), c = S.CROPS[m.item];
      if (b) { const p = b.char.root.position; fx('🎁', p.x, p.y + 2.6, p.z); b.char.playEmote('heart'); }
      addLog(null, `${a?.name ?? '某人'} 送給 ${b?.name ?? '某人'} ${c.icon} ${c.name}！`);
      break;
    }
    case 'plot': st.world.plots[m.key] = m.plot; plotVisual(m.key); break;
    case 'building': { addBuilding(m.b); const [x, z] = S.buildingCenter(m.b), f = S.footprint(m.b.type, m.b.rot); particles.poof(new THREE.Vector3(x, 0, z), Math.max(f.w, f.d) * S.TILE / 2); break; }
    case 'unbuild': removeBuilding(m.id); break;
    case 'inv': st.inv = m.inv; refreshInv(); break;
    case 'toast': toast(m.text, m.bad); break;
    case 'fx': { fx(m.icon, m.x, 1.2, m.z); const crop = Object.keys(S.CROPS).find((k) => S.CROPS[k].icon === m.icon); particles.harvest(new THREE.Vector3(m.x, 0.4, m.z), crop); break; }
  }
}

function loadWorld(w) {
  for (const id of [...bMeshes.keys()]) removeBuilding(id);
  for (const [k, v] of plotMeshes) farmGroup.remove(v.mesh);
  plotMeshes.clear();
  st.world = w;
  for (const b of Object.values(w.buildings)) addBuilding(b);
  for (const k of Object.keys(w.plots)) plotVisual(k);
}

function connect(ap) {
  return new Promise((resolve) => {
    let done = false;
    const goOffline = () => {
      if (done) return; done = true; offline = true;
      st.id = 'me';
      loadWorld(S.seedWorld(Date.now()));
      resolve({ id: 'me', name: ap.name, ap, x: 6, z: -1, ry: 0 });
      setTimeout(() => toast('無法連線伺服器，進入單人離線模式'), 600);
    };
    try {
      ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws');
    } catch { return goOffline(); }
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', ap }));
    ws.onerror = goOffline;
    ws.onclose = () => { if (done && !offline) toast('與伺服器的連線中斷了', true); };
    ws.onmessage = (e) => {
      if (offline) return;
      const m = JSON.parse(e.data);
      if (m.t === 'welcome') { handle(m); done = true; const p = m.players.find((p) => p.id === m.id); resolve(p); return; }
      handle(m);
    };
    setTimeout(() => { if (ws.readyState !== 1) { ws.close(); goOffline(); } }, 8000);
  });
}

// ---------- 本機玩家 ----------
const me = { x: 6, y: 0, z: -1, ry: 0, vy: 0, ground: true, rec: null, lastSend: 0, sent: '' };
const cam = { yaw: Math.PI, pitch: 0.42, dist: 13, tYaw: Math.PI, tPitch: 0.42, tDist: 13 };
const keys = new Set();

function updateMe(dt) {
  const typing = document.activeElement === $('chatIn');
  let mx = 0, mz = 0;
  if (!typing) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) mz -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) mz += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  }
  const len = Math.hypot(mx, mz);
  let speed = 0;
  if (len > 0) {
    mx /= len; mz /= len;
    // 以相機方向為準
    const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
    const dx = mx * c + mz * s, dz = -mx * s + mz * c;
    const v = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 8.5 : 5;
    const nx = me.x + dx * v * dt, nz = me.z + dz * v * dt;
    if (heightAt(nx, nz) > SEA_LEVEL + 0.15) { me.x = nx; me.z = nz; }
    const want = Math.atan2(dx, dz);
    let d = want - me.ry; d = Math.atan2(Math.sin(d), Math.cos(d));
    me.ry += d * Math.min(1, dt * 12);
    speed = v;
  }
  // 碰撞
  for (const [x0, z0, x1, z1] of colliders()) {
    const cx = Math.max(x0, Math.min(me.x, x1)), cz = Math.max(z0, Math.min(me.z, z1));
    const ddx = me.x - cx, ddz = me.z - cz, dd = Math.hypot(ddx, ddz), R = 0.38;
    if (dd < R) { if (dd < 1e-4) { me.z = z1 + R; } else { me.x = cx + ddx / dd * R; me.z = cz + ddz / dd * R; } }
  }
  for (const o of world.obstacles) {
    const ddx = me.x - o.x, ddz = me.z - o.z, dd = Math.hypot(ddx, ddz), R = o.r + 0.38;
    if (dd < R && dd > 1e-4) { me.x = o.x + ddx / dd * R; me.z = o.z + ddz / dd * R; }
  }
  // 跳躍與高度
  const gh = Math.max(heightAt(me.x, me.z), SEA_LEVEL);
  if (!typing && keys.has('Space') && me.ground) { me.vy = 6.5; me.ground = false; }
  me.vy -= 20 * dt; me.y += me.vy * dt;
  if (me.y <= gh) { me.y = gh; me.vy = 0; me.ground = true; }
  const root = me.rec.char.root;
  root.position.set(me.x, me.y, me.z); root.rotation.y = me.ry;
  me.rec.char.update(dt, speed, !me.ground);
  const anim = speed > 0 ? 'walk' : 'idle';
  const sig = [me.x.toFixed(2), me.y.toFixed(2), me.z.toFixed(2), me.ry.toFixed(2), anim].join();
  const t = performance.now();
  if (sig !== me.sent && t - me.lastSend > 90) { me.lastSend = t; me.sent = sig; send({ t: 'move', x: me.x, y: me.y, z: me.z, ry: me.ry, anim }); }
}

function updateOthers(dt) {
  for (const r of st.players.values()) {
    if (r.isMe) continue;
    const p = r.char.root.position, k = Math.min(1, dt * 10);
    const ox = p.x, oz = p.z;
    p.x += (r.target.x - p.x) * k; p.z += (r.target.z - p.z) * k; p.y += (r.target.y - p.y) * k;
    let d = r.target.ry - r.char.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    r.char.root.rotation.y += d * k;
    const sp = Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-3);
    r.char.update(dt, r.anim === 'walk' ? Math.max(sp, 3.5) : sp * 0.5, p.y > heightAt(p.x, p.z) + 0.3);
  }
}

function updateCamera(dt, focus) {
  const k = Math.min(1, dt * 8);
  cam.yaw += (cam.tYaw - cam.yaw) * k; cam.pitch += (cam.tPitch - cam.pitch) * k; cam.dist += (cam.tDist - cam.dist) * k;
  const tx = focus.x, ty = focus.y + 1.3, tz = focus.z;
  const cx = tx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
  const cz = tz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist;
  let cy = ty + Math.sin(cam.pitch) * cam.dist;
  cy = Math.max(cy, heightAt(cx, cz) + 0.8);
  camera.position.set(cx, cy, cz);
  camera.lookAt(tx, ty, tz);
}

// ---------- 輸入 ----------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
let drag = null;
const el = renderer.domElement;
el.addEventListener('contextmenu', (e) => e.preventDefault());
el.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: false, btn: e.button }; el.setPointerCapture(e.pointerId); hideMenu(); });
el.addEventListener('pointermove', (e) => {
  mouse.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 5) drag.moved = true;
  if (drag.moved) {
    if (st.mode === 'creator') { creatorSpin += dx * 0.01; }
    else { cam.tYaw -= dx * 0.006; cam.tPitch = Math.max(0.12, Math.min(1.35, cam.tPitch + dy * 0.004)); }
    drag.x = e.clientX; drag.y = e.clientY;
  }
});
el.addEventListener('pointerup', (e) => { const d = drag; drag = null; if (d && !d.moved && d.btn === 0 && st.mode === 'play') clickWorld(e); });
el.addEventListener('wheel', (e) => { cam.tDist = Math.max(5, Math.min(30, cam.tDist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: true });
addEventListener('keydown', (e) => {
  if (st.mode !== 'play') return;
  const chat = $('chatIn');
  if (document.activeElement === chat) {
    if (e.key === 'Enter') { const v = chat.value.trim(); if (v) send({ t: 'chat', text: v }); chat.value = ''; chat.blur(); }
    if (e.key === 'Escape') chat.blur();
    return;
  }
  keys.add(e.code);
  if (e.key === 'Enter') { chat.focus(); e.preventDefault(); }
  const n = '12345'.indexOf(e.key); if (n >= 0) setTool(TOOLS[n].id);
  if (e.code === 'KeyR') { st.rot = (st.rot + 1) % 4; ghostType = null; }
  if (e.code === 'KeyQ') cycleSub();
  const em = { KeyZ: 'wave', KeyX: 'dance', KeyC: 'heart', KeyV: 'laugh', KeyB: 'bow' }[e.code];
  if (em) send({ t: 'emote', e: em });
  if (e.code === 'Escape') hideMenu();
  if (e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

function pick(objects) { ray.setFromCamera(mouse, camera); return ray.intersectObjects(objects, true)[0]; }
function hoverTile() {
  const h = pick([world.terrain, farmGroup]);
  if (!h) return null;
  const [tx, tz] = S.worldToTile(h.point.x, h.point.z);
  return { tx, tz, point: h.point };
}

function clickWorld(e) {
  // 點到其他玩家 → 互動選單
  const ph = pick([...st.players.values()].filter((r) => !r.isMe).map((r) => r.char.root));
  if (ph) { let o = ph.object; while (o && !o.userData.playerId) o = o.parent; if (o) return showMenu(o.userData.playerId, e.clientX, e.clientY); }
  if (st.tool === 'build') {
    if (st.bType === 'demolish') {
      const bh = pick(townGroup.children); if (!bh) return;
      let o = bh.object; while (o && !o.userData.building) o = o.parent;
      if (o) send({ t: 'demolish', id: o.userData.building.id });
      return;
    }
    const a = buildAnchor(); if (!a) return;
    send({ t: 'build', type: st.bType, tx: a.tx, tz: a.tz, rot: st.rot });
    me.rec.char.playAction();
    return;
  }
  const h = hoverTile(); if (!h) return;
  const [cx, cz] = S.tileCenter(h.tx, h.tz);
  me.ry = Math.atan2(cx - me.x, cz - me.z);
  me.rec.char.playAction();
  const msg = { t: st.tool, tx: h.tx, tz: h.tz };
  if (st.tool === 'plant') msg.crop = st.seed;
  send(msg);
  const icon = { till: '⛏️', plant: S.CROPS[st.seed].icon, water: '💦', harvest: '' }[st.tool];
  if (icon && Math.hypot(cx - me.x, cz - me.z) <= S.ACTION_RANGE) {
    fx(icon, cx, 0.8, cz);
    if (st.tool === 'water') particles.splash(new THREE.Vector3(cx, 0.25, cz));
    if (st.tool === 'till') for (let i = 0; i < 6; i++) particles.dust(new THREE.Vector3(cx + (Math.random() - 0.5), 0.15, cz + (Math.random() - 0.5)));
  }
}

// ---------- 游標與建造預覽 ----------
const cursorTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 10; g.beginPath(); g.roundRect(8, 8, 112, 112, 22); g.stroke(); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fill(); return new THREE.CanvasTexture(c); })();
const cursor = new THREE.Mesh(new THREE.PlaneGeometry(S.TILE, S.TILE), new THREE.MeshBasicMaterial({ map: cursorTex, transparent: true, depthWrite: false, color: '#ffffff' }));
cursor.rotation.x = -Math.PI / 2; cursor.renderOrder = 5; cursor.visible = false; scene.add(cursor);
let ghost = null, ghostType = null;

function buildAnchor() {
  const h = st.hover; if (!h) return null;
  const f = S.footprint(st.bType, st.rot);
  return { tx: h.tx - Math.floor((f.w - 1) / 2), tz: h.tz - Math.floor((f.d - 1) / 2), f };
}
function buildValid(a) {
  const def = S.BUILDINGS[st.bType]; if (st.inv.coins < def.cost) return false;
  for (let x = a.tx; x < a.tx + a.f.w; x++) for (let z = a.tz; z < a.tz + a.f.d; z++) {
    if (!S.isBuildableTile(x, z) || st.world.plots[S.tileKey(x, z)]) return false;
    for (const b of Object.values(st.world.buildings)) { const f = S.footprint(b.type, b.rot); if (x >= b.tx && x < b.tx + f.w && z >= b.tz && z < b.tz + f.d) return false; }
  }
  return true;
}
function updateCursor() {
  st.hover = st.mode === 'play' && !drag ? hoverTile() : null;
  const building = st.tool === 'build' && st.bType !== 'demolish';
  if (!building && ghost) { scene.remove(ghost); ghost = null; ghostType = null; }
  if (!st.hover) { cursor.visible = false; if (ghost) ghost.visible = false; return; }
  if (building) {
    cursor.visible = false;
    const key = st.bType + st.rot;
    if (ghostType !== key) { if (ghost) scene.remove(ghost); ghost = createGhost(st.bType, st.rot); ghostType = key; scene.add(ghost); }
    const a = buildAnchor();
    ghost.visible = true;
    ghost.position.set((a.tx + a.f.w / 2) * S.TILE, 0.02, (a.tz + a.f.d / 2) * S.TILE);
    ghost.userData.setOk(buildValid(a));
    return;
  }
  const { tx, tz } = st.hover, [x, z] = S.tileCenter(tx, tz);
  cursor.visible = true; cursor.position.set(x, (st.world.plots[S.tileKey(tx, tz)] ? 0.13 : heightAt(x, z)) + 0.03, z);
  const far = Math.hypot(x - me.x, z - me.z) > S.ACTION_RANGE;
  const plot = st.world.plots[S.tileKey(tx, tz)];
  let ok = !far;
  if (st.tool === 'till') ok = ok && !plot && S.isBuildableTile(tx, tz);
  if (st.tool === 'plant') ok = ok && plot && !plot.crop;
  if (st.tool === 'water') ok = ok && !!plot;
  if (st.tool === 'harvest') ok = ok && plot?.crop && S.cropProgress(plot, now()) >= 1;
  cursor.material.color.set(ok ? '#9dff8a' : '#ffb0a0');
}

// ---------- HUD ----------
const TOOLS = [
  { id: 'till', icon: '⛏️', name: '翻土' }, { id: 'plant', icon: '🌱', name: '播種' }, { id: 'water', icon: '💧', name: '澆水' },
  { id: 'harvest', icon: '🧺', name: '收成' }, { id: 'build', icon: '🔨', name: '建造' },
];
function setTool(id) {
  st.tool = id;
  $('hotbar').innerHTML = TOOLS.map((t, i) => `<div class="slot ${t.id === id ? 'on' : ''}" data-t="${t.id}"><span class="k">${i + 1}</span>${t.icon}<span class="n">${t.name}</span></div>`).join('');
  $('hotbar').querySelectorAll('.slot').forEach((s) => (s.onclick = () => setTool(s.dataset.t)));
  renderSub();
  const help = { till: '在村莊平地上點一下翻土', plant: '選種子，點翻好的土播種（Q 切換）', water: '澆水讓作物長得更快 💧', harvest: '作物成熟後點一下收成', build: '選建築後點地面蓋房子 · R 旋轉 · Q 切換' }[id];
  $('help').textContent = help + '　|　WASD 移動 · Shift 跑步 · 空白鍵跳 · 右鍵拖曳轉視角 · 點其他玩家互動';
}
function renderSub() {
  const sb = $('subbar');
  if (st.tool === 'plant') {
    sb.classList.remove('hidden');
    sb.innerHTML = Object.entries(S.CROPS).map(([k, c]) => `<div class="card ${k === st.seed ? 'on' : ''}" data-k="${k}"><div class="i">${c.icon}</div><div class="l">${c.name}</div><div class="c">💰${c.seed} · ${c.grow}s</div></div>`).join('');
    sb.querySelectorAll('.card').forEach((c) => (c.onclick = () => { st.seed = c.dataset.k; renderSub(); }));
  } else if (st.tool === 'build') {
    sb.classList.remove('hidden');
    sb.innerHTML = Object.entries(S.BUILDINGS).map(([k, b]) => `<div class="card ${k === st.bType ? 'on' : ''}" data-k="${k}"><div class="i">${b.icon}</div><div class="l">${b.name}</div><div class="c">💰${b.cost}</div></div>`).join('')
      + `<div class="card ${st.bType === 'demolish' ? 'on' : ''}" data-k="demolish"><div class="i">🧨</div><div class="l">拆除</div><div class="c">退一半</div></div>`;
    sb.querySelectorAll('.card').forEach((c) => (c.onclick = () => { st.bType = c.dataset.k; renderSub(); }));
  } else sb.classList.add('hidden');
}
function cycleSub() {
  if (st.tool === 'plant') { const k = Object.keys(S.CROPS); st.seed = k[(k.indexOf(st.seed) + 1) % k.length]; }
  if (st.tool === 'build') { const k = [...Object.keys(S.BUILDINGS), 'demolish']; st.bType = k[(k.indexOf(st.bType) + 1) % k.length]; }
  renderSub();
}
function refreshInv() {
  $('coins').textContent = st.inv.coins;
  const items = Object.entries(st.inv.items).filter(([, n]) => n > 0);
  $('bag').innerHTML = items.length ? items.map(([k, n]) => `<span>${S.CROPS[k].icon}${n}</span>`).join('') : '<span>背包是空的</span>';
}
function refreshOnline() {
  const list = [...st.players.values()];
  $('online').innerHTML = `<div class="t">🟢 線上玩家 ${list.length} 人</div>` + list.map((r) => `<div class="p"><span class="dot" style="background:${r.ap.top}"></span>${r.name}${r.isMe ? '（你）' : ''}</div>`).join('');
}
function addLog(name, text) {
  const d = document.createElement('div');
  if (name) { d.className = 'm'; d.innerHTML = '<b></b>：<span></span>'; d.querySelector('b').textContent = name; d.querySelector('span').textContent = text; }
  else { d.className = 'sys'; d.textContent = '✦ ' + text; }
  $('log').appendChild(d); $('log').scrollTop = 1e9;
}
let toastT;
function toast(text, bad) { const t = $('toast'); t.textContent = text; t.className = 'glass' + (bad ? ' bad' : ''); t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (t.style.opacity = 0), 2400); }

let menuFor = null;
function showMenu(id, x, y) {
  const r = st.players.get(id); if (!r) return;
  menuFor = id;
  const m = $('pmenu'); m.classList.remove('hidden');
  m.style.left = x + 'px'; m.style.top = (y - 10) + 'px';
  const gift = Object.entries(st.inv.items).find(([, n]) => n > 0);
  m.innerHTML = `<div class="h">${r.name}</div>
    <button data-a="hi">👋 打招呼</button>
    <button data-a="gift">🎁 送禮物 ${gift ? S.CROPS[gift[0]].icon : '（背包空）'}</button>
    <button data-a="dance">💃 一起跳舞</button>
    <button data-a="follow">👣 走到他身邊</button>`;
  m.querySelectorAll('button').forEach((b) => (b.onclick = () => {
    const a = b.dataset.a, p = r.char.root.position;
    me.ry = Math.atan2(p.x - me.x, p.z - me.z);
    if (a === 'hi') { send({ t: 'emote', e: 'wave' }); send({ t: 'chat', text: `嗨 ${r.name}！👋` }); }
    if (a === 'gift') { if (gift) send({ t: 'gift', to: id, item: gift[0] }); else toast('背包裡沒有東西可以送', true); }
    if (a === 'dance') { send({ t: 'emote', e: 'dance' }); send({ t: 'chat', text: `${r.name}，一起跳舞吧！💃` }); }
    if (a === 'follow') { me.x = p.x + Math.sin(me.ry + Math.PI) * 1.4; me.z = p.z + Math.cos(me.ry + Math.PI) * 1.4; }
    hideMenu();
  }));
}
function hideMenu() { $('pmenu').classList.add('hidden'); menuFor = null; }
$('emotes').querySelectorAll('button').forEach((b) => (b.onclick = () => send({ t: 'emote', e: b.dataset.e })));

// ---------- 小地圖 ----------
const mm = $('minimap'), mg = mm.getContext('2d'), MR = 95;
const mmBg = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 190; const g = c.getContext('2d'), img = g.createImageData(190, 190);
  for (let j = 0; j < 190; j++) for (let i = 0; i < 190; i++) {
    const x = (i / 190 * 2 - 1) * MR, z = (j / 190 * 2 - 1) * MR, h = heightAt(x, z), o = (j * 190 + i) * 4;
    let col = h < SEA_LEVEL ? [74, 170, 205] : h < 0.4 ? [236, 216, 160] : h > 9 ? [150, 160, 130] : [110 + h * 4, 178 - h * 2, 80];
    if (h < SEA_LEVEL - 1) col = [52, 140, 190];
    img.data.set([...col, 255], o);
  }
  g.putImageData(img, 0, 0); return c;
})();
function drawMinimap() {
  const W = mm.width, s = W / (MR * 2), tx = (x) => (x + MR) * s;
  mg.clearRect(0, 0, W, W); mg.drawImage(mmBg, 0, 0, W, W);
  mg.fillStyle = '#8b5a3c';
  for (const k of Object.keys(st.world.plots)) { const [a, b] = k.split(',').map(Number); mg.fillRect(tx(a * S.TILE), tx(b * S.TILE), S.TILE * s + 0.5, S.TILE * s + 0.5); }
  for (const b of Object.values(st.world.buildings)) {
    const f = S.footprint(b.type, b.rot); mg.fillStyle = b.type === 'barn' ? '#c0392b' : b.type === 'cottage' ? '#e67e22' : '#6d4c33';
    mg.fillRect(tx(b.tx * S.TILE), tx(b.tz * S.TILE), f.w * S.TILE * s, f.d * S.TILE * s);
  }
  for (const r of st.players.values()) {
    const p = r.char.root.position;
    mg.beginPath(); mg.arc(tx(p.x), tx(p.z), r.isMe ? 9 : 7, 0, 7); mg.fillStyle = r.isMe ? '#ff7a3d' : r.ap.top; mg.fill(); mg.lineWidth = 3; mg.strokeStyle = '#fff'; mg.stroke();
  }
}

// ---------- 角色建立畫面 ----------
let ap = JSON.parse(localStorage.getItem('village.ap') || 'null') || randomAppearance('');
let preview = null, creatorSpin = 0;
const PREVIEW_POS = new THREE.Vector3(6.2, 0, 0.5);
function rebuildPreview() { if (preview) scene.remove(preview.root); preview = new Character(ap); preview.root.position.copy(PREVIEW_POS); scene.add(preview.root); }
function sw(id, list, field) {
  const el = $(id); el.innerHTML = list.map((c) => `<div class="sw ${ap[field] === c ? 'on' : ''}" style="background:${c}" data-v="${c}"></div>`).join('');
  el.querySelectorAll('.sw').forEach((d) => (d.onclick = () => { ap[field] = d.dataset.v; renderCreator(); }));
}
function chips(id, list, field) {
  const el = $(id); el.innerHTML = list.map(([v, n]) => `<div class="chip ${ap[field] === v ? 'on' : ''}" data-v="${v}">${n}</div>`).join('');
  el.querySelectorAll('.chip').forEach((d) => (d.onclick = () => { ap[field] = d.dataset.v; renderCreator(); }));
}
function renderCreator() {
  sw('skinSw', SKINS, 'skin'); chips('hairCh', HAIR_STYLES, 'hair'); sw('hairSw', HAIR_COLORS, 'hairColor');
  chips('hatCh', HATS, 'hat'); chips('outfitCh', OUTFITS, 'outfit'); sw('topSw', CLOTHES, 'top'); sw('botSw', CLOTHES, 'bottom');
  rebuildPreview();
}
$('nameIn').value = ap.name || '';
$('rndBtn').onclick = () => { ap = randomAppearance($('nameIn').value); renderCreator(); };
$('playBtn').onclick = startGame;
$('nameIn').addEventListener('keydown', (e) => { if (e.key === 'Enter') startGame(); });

async function startGame() {
  ap.name = ($('nameIn').value.trim() || '旅人' + Math.floor(Math.random() * 900 + 100)).slice(0, 12);
  localStorage.setItem('village.ap', JSON.stringify(ap));
  $('playBtn').textContent = '連線中…'; $('playBtn').disabled = true;
  const p = await connect(ap);
  scene.remove(preview.root); preview = null;
  me.x = p.x; me.z = p.z; me.y = heightAt(p.x, p.z); me.ry = p.ry || 0;
  me.rec = spawnPlayer({ ...p, id: st.id, name: ap.name, ap }, true);
  st.mode = 'play';
  $('creator').classList.add('hidden'); $('hud').classList.remove('hidden');
  $('myName').textContent = ap.name;
  setTool('till'); refreshInv(); refreshOnline();
  addLog(null, '歡迎來到田園小鎮！按 Enter 跟大家聊天 🌻');
}

// ---------- 主迴圈 ----------
const clock = new THREE.Clock();
let acc = 0, mmT = 0, smokeT = 0, dustT = 0;
const tmpV = new THREE.Vector3();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  let focus;
  if (st.mode === 'creator') {
    preview.root.rotation.y = Math.sin(t * 0.5) * 0.35 + creatorSpin;
    preview.update(dt, 0);
    if (Math.floor(t) % 7 === 3 && !preview.emote) preview.playEmote('wave');
    const p = PREVIEW_POS;
    camera.position.set(p.x - 1.7, 1.75, p.z + 5.2); camera.lookAt(p.x - 1.75, 1.05, p.z);
    focus = p;
  } else {
    updateMe(dt); updateOthers(dt);
    focus = me.rec.char.root.position;
    updateCamera(dt, focus); updateCursor();
    acc += dt; if (acc > 0.5) { acc = 0; for (const k of Object.keys(st.world.plots)) plotVisual(k); }
    mmT += dt; if (mmT > 0.15) { mmT = 0; drawMinimap(); }
    if (menuFor && !st.players.has(menuFor)) hideMenu();
  }
  // 作物隨風擺動
  for (const [k, v] of plotMeshes) { const c = v.mesh.userData.cropGroup; if (c) { const p = v.mesh.position; c.rotation.z = Math.sin(t * 1.6 + p.x * 0.4 + p.z * 0.2) * 0.04; c.rotation.x = Math.cos(t * 1.2 + p.x * 0.3) * 0.03; } }
  // 煙囪冒煙
  smokeT += dt;
  if (smokeT > 0.45) { smokeT = 0; for (const g of bMeshes.values()) { const c = g.getObjectByName('chimney'); if (c) particles.smoke(c.getWorldPosition(tmpV)); } }
  // 走路揚起塵土
  dustT += dt;
  if (dustT > 0.2 && st.mode === 'play') { dustT = 0; for (const r of st.players.values()) { const p = r.char.root.position; if (r.char.speed > 2 && p.y - heightAt(p.x, p.z) < 0.1) particles.dust(tmpV.set(p.x, p.y + 0.1, p.z)); } }
  particles.update(dt);
  world.update(t, focus, camera);
  post.render();
  labels.render(scene, camera);
  requestAnimationFrame(frame);
}

loadWorld(S.seedWorld(Date.now())); // 角色建立畫面的背景村莊
renderCreator();
$('creator').classList.remove('hidden');
requestAnimationFrame(() => { frame(); $('loading').style.opacity = 0; setTimeout(() => $('loading').remove(), 700); });

// 方便測試 / 截圖用
window.game = {
  st, me, cam, camera, scene, heightAt, setTool, send, toast, showMenu,
  screenOf(name) { const r = [...st.players.values()].find((p) => p.name === name); if (!r) return null; const v = r.char.root.position.clone(); v.y += 1.2; v.project(camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, id: r.id }; }, get ap() { return ap; }, set ap(v) { ap = v; renderCreator(); } };
