// 用法: node tools/shot.cjs <輸出資料夾> [scale]
const { chromium } = require('playwright');
const out = process.argv[2] || '.'; const scale = +(process.argv[3] || 1);
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: scale });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.type(), m.text()); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto('http://localhost:3000/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.game, null, { timeout: 120000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => { window.game.ap = { name: '小農夫阿明', skin: '#f8cfa8', hair: 'short', hairColor: '#5b3a24', hat: 'straw', outfit: 'overall', top: '#f7f3ea', bottom: '#5ec2e8' }; document.getElementById('nameIn').value = '小農夫阿明'; });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: out + '/01-角色建立.png' });
  console.log('creator done');
  await page.click('#playBtn');
  await page.waitForFunction(() => window.game.st.mode === 'play', null, { timeout: 60000 });
  const steps = JSON.parse(process.env.STEPS || '[]');
  for (const s of steps) {
    if (s.mouse) await page.mouse.move(s.mouse[0], s.mouse[1]);
    await page.evaluate(s.js);
    await page.waitForTimeout(s.wait || 3000);
    if (s.shot) { await page.screenshot({ path: out + '/' + s.shot + '.png' }); console.log('shot', s.shot); }
  }
  await browser.close();
})();
