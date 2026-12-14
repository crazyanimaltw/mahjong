// 田園小鎮 多人連線伺服器：靜態檔案 + WebSocket 即時同步
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { applyAction, seedWorld, newInventory } from './public/js/shared.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const SAVE = path.join(DIR, 'world.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml' };

let world;
try { world = JSON.parse(fs.readFileSync(SAVE, 'utf8')); } catch { world = seedWorld(Date.now()); }
let dirty = true;
setInterval(() => { if (dirty) { fs.writeFile(SAVE, JSON.stringify(world), () => {}); dirty = false; } }, 10_000);

const server = http.createServer((req, res) => {
  let url = decodeURIComponent(req.url.split('?')[0]);
  let file;
  if (url.startsWith('/three/')) file = path.join(DIR, 'node_modules/three', url.slice(7));
  else file = path.join(DIR, 'public', url === '/' ? 'index.html' : url);
  const root = url.startsWith('/three/') ? path.join(DIR, 'node_modules/three') : path.join(DIR, 'public');
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (e, data) => {
    if (e) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server, path: '/ws' });
const players = new Map(); // id -> player
let nextPlayer = 1;

const pub = (p) => ({ id: p.id, name: p.name, ap: p.ap, x: p.x, y: p.y, z: p.z, ry: p.ry, anim: p.anim });
function broadcast(msg, except) {
  const s = JSON.stringify(msg);
  for (const p of players.values()) if (p !== except && p.ws.readyState === 1) p.ws.send(s);
}
const send = (p, msg) => p.ws.readyState === 1 && p.ws.send(JSON.stringify(msg));

wss.on('connection', (ws) => {
  let me = null;
  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!me) {
      if (m.t !== 'hello') return;
      const ap = m.ap || {};
      me = { id: 'p' + nextPlayer++, ws, ap, name: String(ap.name || '旅人').slice(0, 12), x: 5 + Math.random() * 2, y: 0, z: -1, ry: 0, anim: 'idle', inv: newInventory() };
      players.set(me.id, me);
      send(me, { t: 'welcome', id: me.id, now: Date.now(), world, players: [...players.values()].map(pub), inv: me.inv });
      broadcast({ t: 'join', p: pub(me) }, me);
      broadcast({ t: 'chat', sys: true, text: `${me.name} 來到了小鎮 🎉` });
      return;
    }
    switch (m.t) {
      case 'move':
        Object.assign(me, { x: +m.x || 0, y: +m.y || 0, z: +m.z || 0, ry: +m.ry || 0, anim: m.anim });
        broadcast({ t: 'move', id: me.id, x: me.x, y: me.y, z: me.z, ry: me.ry, anim: me.anim }, me);
        break;
      case 'chat': {
        const text = String(m.text || '').slice(0, 120).trim();
        if (text) broadcast({ t: 'chat', id: me.id, name: me.name, text });
        break;
      }
      case 'emote': broadcast({ t: 'emote', id: me.id, e: String(m.e).slice(0, 12) }); break;
      case 'gift': {
        const to = players.get(m.to);
        const item = m.item;
        if (!to || !(me.inv.items[item] > 0)) return send(me, { t: 'toast', text: '沒有東西可以送', bad: true });
        me.inv.items[item]--; to.inv.items[item]++;
        send(me, { t: 'inv', inv: me.inv }); send(to, { t: 'inv', inv: to.inv });
        broadcast({ t: 'gift', from: me.id, to: to.id, item });
        break;
      }
      default: {
        const r = applyAction(world, me, m, Date.now());
        r.pub.forEach((e) => broadcast(e));
        r.priv.forEach((e) => send(me, e));
        if (r.pub.length) dirty = true;
      }
    }
  });
  ws.on('close', () => {
    if (!me) return;
    players.delete(me.id);
    broadcast({ t: 'leave', id: me.id });
    broadcast({ t: 'chat', sys: true, text: `${me.name} 離開了小鎮` });
  });
});

server.listen(PORT, () => console.log(`田園小鎮伺服器已啟動： http://localhost:${PORT}`));
