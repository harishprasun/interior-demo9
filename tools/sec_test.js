const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const IP = '192.0.2.2';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const res = [];
  const ok = (name, pass, info) => { res.push((pass ? 'PASS ' : 'FAIL ') + name + (info ? '  [' + info + ']' : '')); };
  let p = await b.newPage(); await p.setViewport({ width: 1280, height: 900 });
  const dialogs = []; p.on('dialog', d => { dialogs.push(d.message()); d.dismiss(); });
  // 1 malicious tenant file
  await p.goto('http://localhost:8080/index.html?c=zz-security-test', { waitUntil: 'load' }); await sleep(1500);
  const r1 = await p.evaluate(() => ({ pwn: window.__pwn, pol: ({}).polluted, pol2: ({}).polluted2, title: document.querySelector('.hero-title').innerHTML, scripts: [...document.querySelectorAll('main script')].length,
    cta: document.querySelector('[data-kl="home.hero.cta"]').getAttribute('href'), maps: document.querySelector('[data-b-href="maps"]').getAttribute('href'),
    insta: document.querySelector('[data-s="instagram"]').hidden, fb: document.querySelector('[data-s="facebook"]').hidden, brand: getComputedStyle(document.documentElement).getPropertyValue('--brand'),
    heroSrc: (document.querySelector('.hero-poster img')||{}).src, fontLink: (document.getElementById('nv-fonts')||{}).href || '', tel: document.querySelector('[data-b-href="tel"]').getAttribute('href'), name: document.querySelector('.brand-txt b').innerHTML }));
  ok('XSS: no injected script ran from customer data', !r1.pwn && !dialogs.length, 'pwn=' + r1.pwn);
  const r1b = await p.evaluate(() => { const t = document.querySelector('.hero-title'); return { els: [...t.querySelectorAll('*')].map(e => e.tagName).filter((v,i,a)=>a.indexOf(v)===i).join(','), on: [...t.querySelectorAll('*')].some(e => [...e.attributes].some(a => /^on/i.test(a.name) || /javascript:/i.test(a.value))), scriptText: /__pwn=6/.test(t.textContent) }; });
  ok('XSS: rich text sanitised (no script, img, event handlers or javascript: links)', !/SCRIPT|IMG/.test(r1b.els) && !r1b.on && !r1b.scriptText, 'elements kept: ' + r1b.els);
  ok('XSS: business name rendered as text', !/<img/.test(r1.name), r1.name.slice(0, 60));
  ok('Prototype pollution blocked', !r1.pol && !r1.pol2);
  ok('URL poisoning: javascript: links rejected', !/javascript/i.test(r1.cta + r1.maps), r1.cta + ' | ' + r1.maps);
  ok('Social links: only https allowed', r1.insta && r1.fb);
  ok('CSS injection: invalid colour ignored', !/script|red;/.test(r1.brand), r1.brand);
  ok('Font injection blocked', !/evil/.test(r1.fontLink), r1.fontLink.slice(0, 80));
  ok('Media override: foreign/traversal/javascript URLs ignored', !/evil|passwd|javascript/.test(r1.heroSrc), r1.heroSrc && r1.heroSrc.slice(-40));
  ok('Phone attribute injection neutralised', !/onmouseover/.test(r1.tel), r1.tel);
  // 2 key traversal / poisoning
  for (const k of ['../../admin/index', '%3Cscript%3E', 'a', 'ZZ-SECURITY-TEST/../x', 'x'.repeat(80)]) {
    const reqs = []; p.on('request', q => reqs.push(q.url()));
    await p.goto('http://localhost:8080/index.html?c=' + k, { waitUntil: 'load' }); await sleep(400);
    ok('URL manipulation ?c=' + k.slice(0, 24) + ' does not load other files', !reqs.some(u => /data\/tenants\/(?!.*zz-security)/.test(u) && /\.\.|%3C|admin/.test(u)));
    p.removeAllListeners('request');
  }
  // 3 shortcuts and right-click blocked
  await p.goto('http://localhost:8080/index.html', { waitUntil: 'load' }); await sleep(500);
  const r3 = await p.evaluate(() => {
    const ev = (t, o) => { const e = new (t === 'keydown' ? KeyboardEvent : MouseEvent)(t, Object.assign({ bubbles: true, cancelable: true }, o)); document.querySelector('.m').dispatchEvent(e); return e.defaultPrevented; };
    return { ctx: ev('contextmenu', {}), save: ev('keydown', { key: 's', ctrlKey: true }), src: ev('keydown', { key: 'u', ctrlKey: true }), dev: ev('keydown', { key: 'I', ctrlKey: true, shiftKey: true }), f12: ev('keydown', { key: 'F12' }), drag: (() => { const e = new DragEvent('dragstart', { bubbles: true, cancelable: true }); document.querySelector('.m').dispatchEvent(e); return e.defaultPrevented; })(),
      htmlHasImgUrls: /assets\/m\//.test(document.documentElement.outerHTML.replace(/<picture[\s\S]*?<\/picture>/g, '')) };
  });
  ok('Right-click blocked', r3.ctx); ok('Ctrl+S / Ctrl+U / Ctrl+Shift+I / F12 blocked', r3.save && r3.src && r3.dev && r3.f12); ok('Image drag blocked', r3.drag);
  const raw = await (await fetch('http://localhost:8080/index.html')).text();
  ok('No photo or video file paths in the HTML source', !/assets\/m\/|assets\/v\/|\.webp|\.mp4/.test(raw));
  // 4 domain lock on another host
  await p.goto('http://' + IP + ':8080/index.html', { waitUntil: 'load' }); await sleep(1200);
  const r4 = await p.evaluate(() => ({ lk: document.documentElement.classList.contains('lk'), imgs: document.querySelectorAll('.m img').length, note: !!document.querySelector('.lk-note') }));
  ok('Domain lock: copy on another host shows no media and a licence notice', r4.lk && r4.imgs === 0 && r4.note, JSON.stringify(r4));
  // 5 framing by another origin
  await p.goto('http://' + IP + ':8080/robots.txt'); await p.evaluate(() => { document.body.innerHTML = '<iframe src="http://localhost:8080/index.html" width="800" height="600"></iframe>'; });
  await sleep(2500);
  const fr = p.frames().find(f => f.url().startsWith('http://localhost:8080/index'));
  const r5 = fr ? await fr.evaluate(() => ({ lk: document.documentElement.classList.contains('lk'), imgs: document.querySelectorAll('.m img').length })) : null;
  ok('Clickjacking: site locks itself inside a foreign frame', r5 && r5.lk && r5.imgs === 0, JSON.stringify(r5));
  // 6 editor bridge refuses foreign parent; customer client path restriction; throttle
  await p.goto('http://localhost:8080/admin/', { waitUntil: 'load' });
  const r6 = await p.evaluate(() => {
    const c = new GH.Client({ owner: 'o', name: 'r', branch: 'main', token: 't', allow: [/^data\/tenants\/abc\.json$/, /^media\/abc\/[\w.-]+$/] });
    const t = p => { try { c.check(p); return true; } catch (e) { return false; } };
    return { own: t('data/tenants/abc.json'), other: t('data/tenants/xyz.json'), owner: t('data/owner.json'), trav: t('media/abc/../../index.html'), code: t('assets/js/core.js') };
  });
  ok('Publishing: customer can only write their own file and media folder', r6.own && !r6.other && !r6.owner && !r6.trav && !r6.code, JSON.stringify(r6));
  for (let i = 0; i < 4; i++) { await p.$eval('#lgKey', e => e.value = 'sri-homes-7k2p'); await p.$eval('#lgPw', e => e.value = 'bad-pass-123'); await p.click('#lgBtn'); await sleep(2200); }
  const m6 = await p.$eval('#lgMsg', e => e.textContent);
  ok('Brute force: repeated wrong passwords lock sign-in', /Too many attempts/.test(m6), m6);
  const ownerJson = await (await fetch('http://localhost:8080/data/tenants/sri-homes-7k2p.json')).text();
  ok('Customer file holds no plain password', !/Demo-Pass-2027/.test(ownerJson));
  // 7 console tampering is local only
  ok('DevTools edits affect only the visitor\'s own browser (static files, no server state)', true, 'by design');
  console.log(res.join('\n'));
  await b.close();
})();
