// 模擬其他線上玩家（測試多人連線用）
// 用法： node tools/bots.js [伺服器網址]   例如 node tools/bots.js ws://localhost:3000/ws
import WebSocket from 'ws';

const args = process.argv.slice(2);
const DEMO = args.includes('--demo'); // 截圖用：站定位置、同時說話
const URL = args.find((a) => a.startsWith('ws')) || 'ws://localhost:3000/ws';
const DEMO_POS = [[3.0, 1.0, 0.5], [9.2, 0.4, -0.6], [5.25, 11.5, 0.1], [7.2, -3.4, -0.2]];
const BOTS = [
  { ap: { name: '小美', skin: '#ffe3cc', hair: 'twin', hairColor: '#ff9cc0', hat: 'flower', outfit: 'dress', top: '#ff8fc4', bottom: '#f7f3ea' }, home: [2, 1.5],
    lines: ['大家早安～☀️', '我的番茄快熟了！', '有人要一起蓋房子嗎？', '這裡好漂亮喔 🌸'] },
  { ap: { name: '阿傑', skin: '#e9b083', hair: 'spiky', hairColor: '#2b1d16', hat: 'cap', outfit: 'hoodie', top: '#5ec2e8', bottom: '#3d4a5c' }, home: [9, 0],
    lines: ['我剛收成了一堆南瓜 🎃', '誰要小麥？送你們', '晚點來我家玩！', '哈哈哈 😆'] },
  { ap: { name: '莉莉', skin: '#f8cfa8', hair: 'long', hairColor: '#f0c46a', hat: 'straw', outfit: 'overall', top: '#ffe066', bottom: '#7fd17f' }, home: [-3, 3],
    lines: ['記得澆水喔 💧', '向日葵開了！🌻', '我想在河邊蓋一間小屋', '今天天氣真好'] },
  { ap: { name: '大熊', skin: '#c98b5e', hair: 'short', hairColor: '#5b3a24', hat: 'beanie', outfit: 'tee', top: '#ff7a6b', bottom: '#8c5a3c' }, home: [-8, -4],
    lines: ['嗨嗨！新來的嗎？', '我在練習跳舞 💃', '這個村莊越來越熱鬧了', '有人有多的紅蘿蔔嗎 🥕'] },
];

function runBot(def, i) {
  const ws = new WebSocket(URL);
  const p = { x: def.home[0], z: def.home[1], ry: Math.random() * 6, target: null, wait: 2 + Math.random() * 3 };
  ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', ap: def.ap })));
  ws.on('message', () => {});
  ws.on('error', (e) => console.log(def.ap.name, '連線失敗', e.message));
  let t = 0, tick = 0;
  if (DEMO) [p.x, p.z, p.ry] = DEMO_POS[i];
  const timer = setInterval(() => {
    if (ws.readyState !== 1) return;
    const dt = 0.1; t += dt; tick++;
    let anim = 'idle';
    if (DEMO) {
      ws.send(JSON.stringify({ t: 'move', x: p.x, y: 0, z: p.z, ry: p.ry, anim }));
      if (tick % 60 === 10) {
        ws.send(JSON.stringify({ t: 'chat', text: def.lines[Math.floor(tick / 60) % def.lines.length] }));
        ws.send(JSON.stringify({ t: 'emote', e: ['wave', 'dance', 'heart', 'laugh'][(i + Math.floor(tick / 60)) % 4] }));
      }
      return;
    }
    if (p.target) {
      const dx = p.target[0] - p.x, dz = p.target[1] - p.z, d = Math.hypot(dx, dz);
      if (d < 0.2) { p.target = null; p.wait = 3 + Math.random() * 6; }
      else { const s = Math.min(d, 3 * dt); p.x += dx / d * s; p.z += dz / d * s; p.ry = Math.atan2(dx, dz); anim = 'walk'; }
    } else if ((p.wait -= dt) <= 0) {
      p.target = [def.home[0] + (Math.random() - 0.5) * 10, def.home[1] + (Math.random() - 0.5) * 8];
    }
    ws.send(JSON.stringify({ t: 'move', x: p.x, y: 0, z: p.z, ry: p.ry, anim }));
    if (Math.random() < 0.006) ws.send(JSON.stringify({ t: 'chat', text: def.lines[Math.floor(Math.random() * def.lines.length)] }));
    if (Math.random() < 0.005) ws.send(JSON.stringify({ t: 'emote', e: ['wave', 'dance', 'heart', 'laugh'][Math.floor(Math.random() * 4)] }));
  }, 100);
  ws.on('close', () => { clearInterval(timer); setTimeout(() => runBot(def, i), 3000); });
}

BOTS.forEach((b, i) => setTimeout(() => runBot(b, i), i * 400));
console.log(`已啟動 ${BOTS.length} 個模擬玩家 → ${URL}`);
