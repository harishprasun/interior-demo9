// usage: node shot.js url outprefix width[,width...] [full]
const puppeteer = require('puppeteer-core');
(async () => {
  const [url, out, widths, full] = process.argv.slice(2);
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  for (const w of widths.split(',').map(Number)) {
    const p = await b.newPage();
    const errs = [];
    p.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text()); });
    p.on('pageerror', e => errs.push('pageerror: ' + e.message));
    p.on('requestfailed', r => errs.push('failed: ' + r.url().slice(0, 120) + ' ' + (r.failure() || {}).errorText));
    await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value: process.env.RM ? 'reduce':'no-preference'}]);
    await p.setViewport({ width: w, height: w < 600 ? 844 : (w <= 1024 ? 1180 : 900), deviceScaleFactor: 1, isMobile: w < 1025, hasTouch: w < 1025 });
    await p.goto(url, { waitUntil: 'networkidle0', timeout: 60000 });
    await new Promise(r => setTimeout(r, 1500));
    if (full) { await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); } window.scrollTo(0, 0); }); await new Promise(r => setTimeout(r, 800)); }
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await p.screenshot({ path: `${out}-${w}.png`, fullPage: !!full });
    console.log(w, 'overflow', ov, errs.length ? '\n  ' + errs.slice(0, 8).join('\n  ') : '');
    await p.close();
  }
  await b.close();
})();
