const puppeteer = require('puppeteer-core');
const fs = require('fs');
const pages = JSON.parse(fs.readFileSync('/tmp/w/site/data/pages.json'));
const widths = [320,360,375,390,393,414,430,768,820,1024,1280,1366,1440,1920];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const issues = []; const titles = {}, descs = {};
  const run = async (w, list) => {
    const p = await b.newPage(); let errs = [];
    p.on('console', m => { if (m.type() === 'error' && !/maps|google/i.test(m.text())) errs.push(m.text()); });
    p.on('pageerror', e => errs.push('pageerror ' + e.message));
    p.on('response', r => { if (r.status() >= 400 && !/google/.test(r.url())) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
    await p.setRequestInterception(true);
    p.on('request', r => { if (/google\.com|gstatic|googleapis/.test(r.url())) r.abort(); else r.continue(); });
    await p.setViewport({ width: w, height: w < 600 ? 800 : 1000, isMobile: w < 1025, hasTouch: w < 1025 });
    for (const pg of list) {
      if (pg.id === '404') continue;
      errs = [];
      try { await p.goto('http://localhost:8080/' + pg.path, { waitUntil: 'load', timeout: 30000 }); } catch (e) { issues.push([w, pg.id, 'timeout']); continue; }
      await sleep(250);
      const r = await p.evaluate(() => {
        const out = { ov: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, title: document.title, desc: (document.querySelector('meta[name=description]')||{}).content };
        // elements overflowing viewport horizontally (visible ones)
        out.wide = [...document.querySelectorAll('main *, header *, footer *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('.trust,.chips,.gal-insta,.tcs,.mega,.drop,.drawer,[hidden],.sprite'); }).slice(0,3).map(e => e.tagName + '.' + e.className);
        // heading order
        const hs = [...document.querySelectorAll('main h1, main h2, main h3')].map(h => +h.tagName[1]); out.skip = hs.some((h,i) => i && h - hs[i-1] > 1);
        out.fixedHeaderCover = (() => { const m = document.querySelector('main'); return m ? getComputedStyle(m).paddingTop : ''; })();
        out.tiny = [...document.querySelectorAll('a,button')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.height && b.height < 24 && !e.closest('.crumbs,.ft-base,[hidden],.mega,.drop,.drawer,.sprite,.prose,.note,.form-note,.cookie') && getComputedStyle(e).visibility !== 'hidden'; }).slice(0,3).map(e => e.tagName + ':' + e.textContent.trim().slice(0,20));
        return out;
      });
      if (r.ov > 0) issues.push([w, pg.id, 'overflow ' + r.ov]);
      if (r.wide.length) issues.push([w, pg.id, 'wide ' + r.wide.join(',')]);
      if (r.h1 !== 1) issues.push([w, pg.id, 'h1 count ' + r.h1]);
      if (r.skip) issues.push([w, pg.id, 'heading level skip']);
      if (r.tiny.length && w === 390) issues.push([w, pg.id, 'small targets ' + r.tiny.join('|')]);
      if (errs.length) issues.push([w, pg.id, errs.slice(0,3).join(' || ')]);
      if (w === 1440) { (titles[r.title] = titles[r.title] || []).push(pg.id); (descs[r.desc] = descs[r.desc] || []).push(pg.id); }
    }
    await p.close();
  };
  for (const w of widths) { await run(w, pages); process.stdout.write(w + ' '); }
  console.log('\nISSUES', issues.length);
  const agg = {}; issues.forEach(([w, id, m]) => { const k = id + ' :: ' + m.replace(/\d+$/, 'N'); (agg[k] = agg[k] || []).push(w); });
  Object.entries(agg).slice(0, 80).forEach(([k, ws]) => console.log(k, '@', ws.join(',')));
  console.log('dup titles', Object.entries(titles).filter(([t, l]) => l.length > 1));
  console.log('dup descs', Object.entries(descs).filter(([t, l]) => l.length > 1).map(([t,l])=>l));
})();
