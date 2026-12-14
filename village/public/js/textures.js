// 程式繪製的貼圖（木板、屋瓦、石頭、田土），不需要外部圖檔
import * as THREE from 'three';

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const cache = {};
const once = (k, f) => cache[k] || (cache[k] = f());

// 木板（亮色，再由材質顏色染色）
export const planks = (vertical = false) => once('planks' + vertical, () => {
  const [c, g] = canvas(256, 256), r = rng(11);
  g.fillStyle = '#f2e6d6'; g.fillRect(0, 0, 256, 256);
  const n = 8, hgt = 256 / n;
  for (let i = 0; i < n; i++) {
    const shade = 225 + r() * 30;
    g.fillStyle = `rgb(${shade},${shade - 12},${shade - 28})`;
    g.fillRect(0, i * hgt + 1, 256, hgt - 2);
    for (let k = 0; k < 14; k++) { // 木紋
      g.strokeStyle = `rgba(120,80,40,${0.05 + r() * 0.08})`; g.lineWidth = 1;
      g.beginPath(); const y = i * hgt + 3 + r() * (hgt - 6); g.moveTo(0, y);
      for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + Math.sin(x * 0.05 + k) * 1.2);
      g.stroke();
    }
    g.fillStyle = 'rgba(70,40,20,0.55)'; g.fillRect(0, i * hgt, 256, 2);
    const seam = r() * 256; g.fillRect(seam, i * hgt, 2, hgt);
    g.fillStyle = 'rgba(60,35,15,0.5)';
    g.beginPath(); g.arc(seam - 6, i * hgt + hgt / 2, 1.6, 0, 7); g.arc(seam + 8, i * hgt + hgt / 2, 1.6, 0, 7); g.fill();
  }
  if (vertical) { const [c2, g2] = canvas(256, 256); g2.translate(256, 0); g2.rotate(Math.PI / 2); g2.drawImage(c, 0, 0); return tex(c2); }
  return tex(c);
});

// 魚鱗瓦片屋頂
export const shingles = () => once('shingles', () => {
  const [c, g] = canvas(256, 256), r = rng(5);
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, 256, 256);
  const rows = 8, h = 32, w = 32;
  for (let row = rows; row >= -1; row--) {
    const off = row % 2 ? w / 2 : 0;
    for (let x = -w; x < 256 + w; x += w) {
      const s = 205 + r() * 50;
      g.fillStyle = `rgb(${s},${s},${s})`;
      g.beginPath();
      g.moveTo(x + off, row * h);
      g.lineTo(x + off + w, row * h);
      g.lineTo(x + off + w, row * h + h * 0.6);
      g.quadraticCurveTo(x + off + w / 2, row * h + h * 1.25, x + off, row * h + h * 0.6);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.stroke();
    }
  }
  return tex(c);
});

// 石頭牆
export const stone = () => once('stone', () => {
  const [c, g] = canvas(256, 256), r = rng(9);
  g.fillStyle = '#6d6a66'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    let x = (y / 32) % 2 ? -20 : 0;
    while (x < 256) {
      const w = 34 + r() * 30, s = 150 + r() * 60;
      g.fillStyle = `rgb(${s},${s - 4},${s - 10})`;
      g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, 28, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 6, y + 5, w - 14, 4);
      x += w;
    }
  }
  return tex(c);
});

// 翻過的田土（有犁溝）
export const soil = () => once('soil', () => {
  const [c, g] = canvas(128, 128), r = rng(3);
  g.fillStyle = '#c9a27c'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 700; i++) {
    const s = 150 + r() * 80; g.fillStyle = `rgba(${s},${s * 0.75},${s * 0.55},0.5)`;
    g.fillRect(r() * 128, r() * 128, 2, 2);
  }
  for (let i = 0; i < 4; i++) {
    const y = 16 + i * 32;
    const grd = g.createLinearGradient(0, y - 10, 0, y + 10);
    grd.addColorStop(0, 'rgba(255,240,220,0.25)'); grd.addColorStop(0.5, 'rgba(60,35,20,0.55)'); grd.addColorStop(1, 'rgba(255,240,220,0.1)');
    g.fillStyle = grd; g.fillRect(0, y - 10, 128, 20);
  }
  return tex(c);
});

// 水面法線貼圖（細碎波紋）
export const waterNormal = () => once('waterN', () => {
  const N = 256, [c, g] = canvas(N, N), img = g.createImageData(N, N), r = rng(21);
  const waves = Array.from({ length: 14 }, () => [r() * 6.28, 1 + Math.floor(r() * 5), 1 + Math.floor(r() * 5), r() * 6.28]);
  const hgt = (x, y) => waves.reduce((s, [a, kx, ky, ph]) => s + Math.sin((x * kx * Math.cos(a) + y * ky * Math.sin(a)) * 6.283 / N + ph) / kx, 0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1);
    const nx = -dx * 2.2, ny = -dy * 2.2, l = Math.hypot(nx, ny, 1), i = (y * N + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(40, 40);
  return t;
});
