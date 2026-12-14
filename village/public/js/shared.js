// 伺服器與瀏覽器共用的遊戲規則與資料
export const TILE = 1.5;            // 一格田地 / 建築格的大小（公尺）
export const BUILD_RADIUS = 33;     // 平地村莊範圍（可蓋房、種田）
export const WATER_MS = 90_000;     // 澆水後保持濕潤的時間
export const ACTION_RANGE = 7;      // 種田動作距離
export const BUILD_RANGE = 16;      // 建造動作距離

export const CROPS = {
  carrot:    { name: '紅蘿蔔', icon: '🥕', grow: 60,  seed: 2, price: 6 },
  tomato:    { name: '番茄',   icon: '🍅', grow: 90,  seed: 3, price: 9 },
  wheat:     { name: '小麥',   icon: '🌾', grow: 45,  seed: 1, price: 4 },
  pumpkin:   { name: '南瓜',   icon: '🎃', grow: 150, seed: 6, price: 22 },
  sunflower: { name: '向日葵', icon: '🌻', grow: 80,  seed: 3, price: 10 },
};

export const BUILDINGS = {
  cottage:   { name: '小木屋', icon: '🏠', w: 4, d: 4, cost: 60 },
  barn:      { name: '紅穀倉', icon: '🏚️', w: 5, d: 4, cost: 90 },
  well:      { name: '水井',   icon: '⛲', w: 2, d: 2, cost: 25 },
  fence:     { name: '柵欄',   icon: '🪵', w: 1, d: 1, cost: 2 },
  lamp:      { name: '路燈',   icon: '🏮', w: 1, d: 1, cost: 6 },
  fruittree: { name: '蘋果樹', icon: '🍎', w: 1, d: 1, cost: 12 },
  flowerbed: { name: '花圃',   icon: '🌷', w: 2, d: 1, cost: 8 },
  bench:     { name: '長椅',   icon: '🪑', w: 2, d: 1, cost: 10 },
};

export const tileKey = (tx, tz) => tx + ',' + tz;
export const tileCenter = (tx, tz) => [(tx + 0.5) * TILE, (tz + 0.5) * TILE];
export const worldToTile = (x, z) => [Math.floor(x / TILE), Math.floor(z / TILE)];

export function footprint(type, rot) {
  const b = BUILDINGS[type];
  return rot % 2 ? { w: b.d, d: b.w } : { w: b.w, d: b.d };
}

export function buildingCenter(b) {
  const f = footprint(b.type, b.rot);
  return [(b.tx + f.w / 2) * TILE, (b.tz + f.d / 2) * TILE];
}

export function isBuildableTile(tx, tz) {
  const [x, z] = tileCenter(tx, tz);
  return Math.hypot(x, z) < BUILD_RADIUS;
}

// 生長進度：澆水期間 2 倍速
export function cropProgress(plot, now) {
  if (!plot || !plot.crop) return 0;
  const g = CROPS[plot.crop].grow * 1000;
  const t0 = plot.t0;
  const wetEnd = Math.max(t0, Math.min(now, plot.dryAt || 0));
  const fast = wetEnd - t0;
  const slow = Math.max(0, now - Math.max(t0, plot.dryAt || 0));
  return Math.min(1, plot.p0 + (fast * 2 + slow) / g);
}
export const stageOf = (p) => (p >= 1 ? 3 : p >= 0.5 ? 2 : p >= 0.12 ? 1 : 0);

export function newInventory() {
  const items = {};
  for (const k in CROPS) items[k] = 0;
  return { coins: 150, items };
}

export function createWorldState() {
  return { plots: {}, buildings: {}, nextId: 1 };
}

function occupiedByBuilding(world, tx, tz) {
  for (const id in world.buildings) {
    const b = world.buildings[id];
    const f = footprint(b.type, b.rot);
    if (tx >= b.tx && tx < b.tx + f.w && tz >= b.tz && tz < b.tz + f.d) return b;
  }
  return null;
}

// 套用玩家動作。回傳 { pub: [要廣播的事件], priv: [只給該玩家的事件] }
export function applyAction(world, player, m, now) {
  const pub = [], priv = [];
  const err = (text) => { priv.push({ t: 'toast', text, bad: true }); return { pub, priv }; };
  const inv = player.inv;
  const near = (x, z, r) => player.x === undefined || Math.hypot(player.x - x, player.z - z) <= r;

  if (['till', 'plant', 'water', 'harvest'].includes(m.t)) {
    const tx = m.tx | 0, tz = m.tz | 0, key = tileKey(tx, tz);
    const [cx, cz] = tileCenter(tx, tz);
    if (!near(cx, cz, ACTION_RANGE)) return err('太遠了，走近一點吧！');
    const plot = world.plots[key];

    if (m.t === 'till') {
      if (plot) return err('這裡已經翻過土了');
      if (!isBuildableTile(tx, tz)) return err('只能在村莊平地上耕作');
      if (occupiedByBuilding(world, tx, tz)) return err('這裡有建築物');
      world.plots[key] = { crop: null, p0: 0, t0: now, dryAt: 0, owner: player.name };
      pub.push({ t: 'plot', key, plot: world.plots[key] });
    } else if (m.t === 'plant') {
      const c = CROPS[m.crop];
      if (!c) return err('未知的種子');
      if (!plot) return err('先用鋤頭翻土');
      if (plot.crop) return err('已經種了東西');
      if (inv.coins < c.seed) return err('金幣不夠買種子');
      inv.coins -= c.seed;
      Object.assign(plot, { crop: m.crop, p0: 0, t0: now });
      pub.push({ t: 'plot', key, plot });
      priv.push({ t: 'inv', inv });
    } else if (m.t === 'water') {
      if (!plot) return err('這裡沒有田');
      if (plot.crop) { plot.p0 = cropProgress(plot, now); plot.t0 = now; }
      plot.dryAt = now + WATER_MS;
      pub.push({ t: 'plot', key, plot });
    } else if (m.t === 'harvest') {
      if (!plot || !plot.crop) return err('沒有可以收成的作物');
      if (cropProgress(plot, now) < 1) return err(CROPS[plot.crop].name + ' 還沒成熟');
      const c = CROPS[plot.crop];
      const n = plot.crop === 'pumpkin' ? 1 : 2 + (Math.random() < 0.4 ? 1 : 0);
      inv.items[plot.crop] += n;
      inv.coins += c.price;
      priv.push({ t: 'toast', text: `收成 ${c.icon} ${c.name} ×${n}，+${c.price} 金幣` });
      pub.push({ t: 'fx', kind: 'harvest', x: cx, z: cz, icon: c.icon });
      Object.assign(plot, { crop: null, p0: 0, t0: now });
      pub.push({ t: 'plot', key, plot });
      priv.push({ t: 'inv', inv });
    }
    return { pub, priv };
  }

  if (m.t === 'build') {
    const def = BUILDINGS[m.type];
    if (!def) return err('未知的建築');
    const rot = ((m.rot | 0) % 4 + 4) % 4, tx = m.tx | 0, tz = m.tz | 0;
    const f = footprint(m.type, rot);
    const [bx, bz] = buildingCenter({ type: m.type, rot, tx, tz });
    if (!near(bx, bz, BUILD_RANGE)) return err('太遠了，走近一點再蓋');
    if (inv.coins < def.cost) return err(`需要 ${def.cost} 金幣`);
    for (let x = tx; x < tx + f.w; x++) for (let z = tz; z < tz + f.d; z++) {
      if (!isBuildableTile(x, z)) return err('只能蓋在村莊平地上');
      if (world.plots[tileKey(x, z)]) return err('這裡有田地');
      if (occupiedByBuilding(world, x, z)) return err('這裡已經有建築');
    }
    inv.coins -= def.cost;
    const b = { id: 'b' + world.nextId++, type: m.type, tx, tz, rot, owner: player.name, seed: Math.floor(Math.random() * 1e6) };
    world.buildings[b.id] = b;
    pub.push({ t: 'building', b });
    priv.push({ t: 'inv', inv });
    return { pub, priv };
  }

  if (m.t === 'demolish') {
    const b = world.buildings[m.id];
    if (!b) return err('找不到建築');
    if (b.owner !== player.name) return err('只能拆自己的建築');
    delete world.buildings[m.id];
    inv.coins += Math.floor(BUILDINGS[b.type].cost / 2);
    pub.push({ t: 'unbuild', id: m.id });
    priv.push({ t: 'inv', inv });
    return { pub, priv };
  }

  return { pub, priv };
}

// 初始村莊（第一次開伺服器時的範例場景）
export function seedWorld(now) {
  const w = createWorldState();
  const add = (type, tx, tz, rot = 0) => {
    const id = 'b' + w.nextId++;
    w.buildings[id] = { id, type, tx, tz, rot, owner: '村長', seed: w.nextId * 7919 };
  };
  add('cottage', -9, -10, 0);
  add('cottage', 4, -11, 0);
  add('barn', -16, 1, 1);
  add('well', -2, -3);
  add('flowerbed', -8, -5); add('flowerbed', -5, -5);
  add('flowerbed', 5, -6);  add('flowerbed', 8, -6);
  add('bench', 1, -5);
  add('fruittree', -12, -6); add('fruittree', 12, -9); add('fruittree', -11, 9); add('fruittree', 13, 4);
  for (const [tx, tz] of [[-5, -1], [5, -1], [-6, 7], [11, 7], [1, 1]]) add('lamp', tx, tz);
  // 田地四周的柵欄
  for (let x = -3; x <= 9; x++) { if (x !== 3) add('fence', x, 2, 0); add('fence', x, 13, 0); }
  for (let z = 3; z <= 12; z++) { add('fence', -4, z, 1); add('fence', 10, z, 1); }
  const crops = ['carrot', 'tomato', 'wheat', 'pumpkin', 'sunflower'];
  let i = 0;
  for (let tz = 4; tz <= 11; tz++) for (let tx = -2; tx <= 8; tx++) {
    if (tx === 3) continue; // 中間步道
    const crop = crops[Math.floor((tz - 4) / 2 + (tx > 3 ? 2 : 0)) % crops.length];
    const p0 = [1, 1, 0.7, 0.35, 1, 0.05, 1, 0.8][(i++ * 7) % 8];
    w.plots[tileKey(tx, tz)] = { crop, p0, t0: now, dryAt: (i % 3 === 0) ? now + WATER_MS : 0, owner: '村長' };
  }
  return w;
}
