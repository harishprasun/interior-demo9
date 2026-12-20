/*! core: multi-tenant runtime.
 * 1. Finds the customer from the URL (?c=customer-key) and remembers it for the visit.
 * 2. Loads data/tenants/<key>.json and merges: site-config  <  Excel profile  <  published edits.
 * 3. Applies business details, theme, fonts, section visibility, menu visibility,
 *    text/link/media overrides, map, schema markup and responsive media.
 * Every value from a customer file is treated as untrusted: text is sanitised,
 * URLs are checked against an allow-list and keys are validated.
 */
(function () {
  'use strict';
  var C = window.SITE_CONFIG, d = document, html = d.documentElement, body = d.body;
  var ROOT = body.getAttribute('data-root') || '';
  var PAGE = body.getAttribute('data-page');
  var DEFAULT_NAME = C.business.name;
  var KEY_RE = /^[a-z0-9][a-z0-9-]{2,47}$/;
  var EDIT = /[?&]edit=1/.test(location.search) && window.parent !== window;
  var MM = { m: {}, a: {} };
  try { MM = JSON.parse(atob(String(window.__MM || '').split('').reverse().join(''))); } catch (e) {}

  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  function bp() { var w = window.innerWidth; return w < 600 ? 'm' : (w <= 1024 ? 't' : 'd'); }
  function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }
  function merge(a, b) {
    var out = Array.isArray(a) ? a.slice() : Object.assign({}, a);
    if (!isObj(b)) return out;
    Object.keys(b).forEach(function (k) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
      var v = b[k];
      if (v === null || v === undefined || v === '') return;
      out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : v;
    });
    return out;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ---------------- sanitising ---------------- */
  var ALLOWED = { B: 1, STRONG: 1, I: 1, EM: 1, U: 1, BR: 1, SPAN: 1, A: 1, SMALL: 1, SUP: 1 };
  var BIND_FIELDS = /^(name|tagline|principal|phone|email|address|addressFull|city|state|hours)$/;
  function safeUrl(u, allowMedia) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^(https:\/\/|mailto:|tel:|#)/i.test(u)) return u;
    if (allowMedia && /^blob:/i.test(u)) return u;
    if (/^(?!\/\/)(?![a-z][a-z0-9+.-]*:)[\w\-./?=&#%]+$/i.test(u) && u.indexOf('..') === -1) return u; // same-site relative
    return '';
  }
  function sanitize(input) {
    var doc = new DOMParser().parseFromString('<div>' + String(input == null ? '' : input) + '</div>', 'text/html');
    var src = doc.body.firstChild, out = d.createDocumentFragment();
    (function walk(from, to) {
      Array.prototype.forEach.call(from.childNodes, function (n) {
        if (n.nodeType === 3) { to.appendChild(d.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1) return;
        if (/^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|EMBED|NOSCRIPT|SVG|MATH)$/.test(n.tagName.toUpperCase())) return;
        if (!ALLOWED[n.tagName]) { walk(n, to); return; }
        var el = d.createElement(n.tagName);
        if (n.tagName === 'A') {
          var hrefv = safeUrl(n.getAttribute('href'));
          if (hrefv) el.setAttribute('href', hrefv);
          if (/^https:/i.test(hrefv)) { el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener nofollow'); }
        }
        if (n.tagName === 'SPAN' && BIND_FIELDS.test(n.getAttribute('data-b') || '')) el.setAttribute('data-b', n.getAttribute('data-b'));
        to.appendChild(el); walk(n, el);
      });
    })(src, out);
    return out;
  }
  function setRich(el, value) { el.textContent = ''; el.appendChild(sanitize(value)); }

  /* ---------------- tenant key ---------------- */
  function tenantKey() {
    var q = new URLSearchParams(location.search).get('c');
    try {
      if (q !== null) {
        q = q.toLowerCase().trim();
        if (q === '' || q === 'demo') { sessionStorage.removeItem('nv.t'); return null; }
        if (KEY_RE.test(q)) { sessionStorage.setItem('nv.t', q); return q; }
        return null;
      }
      var s = sessionStorage.getItem('nv.t');
      return s && KEY_RE.test(s) ? s : null;
    } catch (e) { return q && KEY_RE.test(q) ? q : null; }
  }
  var KEY = EDIT ? null : tenantKey();

  /* ---------------- state ---------------- */
  function baseState() {
    return {
      business: clone(C.business), social: clone(C.social), theme: clone(C.theme), form: clone(C.form),
      showreel: clone(C.showreel), security: clone(C.security),
      sections: {}, pages: null, text: {}, media: {}, links: {}, owner: {}, status: 'active', expires: ''
    };
  }
  function build(tenant) {
    var st = baseState();
    if (!tenant) return st;
    var p = tenant.profile || {}, c = tenant.content || {}, o = tenant.owner || {};
    ['business', 'social', 'theme', 'form', 'showreel'].forEach(function (k) { st[k] = merge(merge(st[k], p[k]), c[k]); });
    st.sections = isObj(c.sections) ? c.sections : {};
    st.text = isObj(c.text) ? c.text : {};
    st.media = isObj(c.media) ? c.media : {};
    st.links = isObj(c.links) ? c.links : {};
    st.pages = Array.isArray(o.visiblePages) && o.visiblePages.length ? o.visiblePages : null;
    st.owner = o; st.status = tenant.status || 'active'; st.expires = tenant.expires || '';
    st.key = tenant.key;
    return st;
  }

  /* ---------------- theme ---------------- */
  function lum(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return 0;
    var n = parseInt(m[1], 16), rgb = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    return .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2];
  }
  var HEX = /^#[0-9a-f]{6}$/i, FONT = /^[A-Za-z0-9 ]{2,40}$/;
  function applyTheme(t) {
    var cs = t.colors || {};
    ['bg', 'surface', 'ink', 'muted', 'brand', 'accent', 'line'].forEach(function (k) { if (HEX.test(cs[k] || '')) html.style.setProperty('--' + k, cs[k]); });
    if (HEX.test(cs.brand || '')) html.style.setProperty('--on-brand', lum(cs.brand) > .45 ? '#111111' : '#ffffff');
    var r = parseInt(t.radius, 10); if (r >= 0 && r <= 40) html.style.setProperty('--radius', r + 'px');
    var f = t.fonts || {}, need = [];
    if (FONT.test(f.display || '')) { html.style.setProperty('--f-display', '"' + f.display + '",Georgia,serif'); if (f.display !== 'Fraunces') need.push(f.display); }
    if (FONT.test(f.body || '')) { html.style.setProperty('--f-body', '"' + f.body + '",system-ui,sans-serif'); if (f.body !== 'Outfit') need.push(f.body); }
    var old = d.getElementById('nv-fonts');
    if (need.length) {
      var href = 'https://fonts.googleapis.com/css2?' + need.filter(function (v, i, a) { return a.indexOf(v) === i; })
        .map(function (n) { return 'family=' + encodeURIComponent(n).replace(/%20/g, '+') + ':wght@300;400;500;600'; }).join('&') + '&display=swap';
      if (!old) { old = d.createElement('link'); old.id = 'nv-fonts'; old.rel = 'stylesheet'; d.head.appendChild(old); }
      if (old.href !== href) old.href = href;
    } else if (old) old.remove();
    var meta = d.querySelector('meta[name="theme-color"]'); if (meta && HEX.test(cs.brand || '')) meta.content = cs.brand;
  }

  /* ---------------- business bindings ---------------- */
  function digits(s) { return String(s || '').replace(/[^0-9+]/g, ''); }
  function addressFull(b) { return [b.address, b.city, (b.state || '') + (b.pincode ? ' ' + b.pincode : '')].filter(Boolean).join(', '); }
  function waLink(st, msg) {
    var n = digits(st.business.whatsapp).replace(/^\+/, '');
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent(msg || ('Hi ' + st.business.name + ', I would like to discuss an interior project.'));
  }
  function applyBusiness(st) {
    var b = st.business; b.addressFull = addressFull(b);
    $$('[data-b]').forEach(function (el) { var v = b[el.getAttribute('data-b')]; if (v != null && v !== '') el.textContent = v; });
    $$('[data-b-href]').forEach(function (el) {
      var k = el.getAttribute('data-b-href');
      if (k === 'tel') el.href = 'tel:' + digits(b.phone);
      else if (k === 'mailto') el.href = 'mailto:' + String(b.email || '').replace(/[^\w.@+-]/g, '');
      else if (k === 'maps') { var u = safeUrl(b.mapsUrl); el.href = u || ('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(b.addressFull)); }
    });
    $$('[data-wa]').forEach(function (el) { el.href = waLink(st, el.getAttribute('data-wa')); });
    $$('[data-s]').forEach(function (el) {
      var u = safeUrl(st.social[el.getAttribute('data-s')]);
      if (/^https:/.test(u)) { el.href = u; el.hidden = false; } else { el.hidden = true; }
    });
    $$('[data-b-list="areas"]').forEach(function (ul) {
      ul.textContent = '';
      (Array.isArray(b.areas) ? b.areas : String(b.areas || '').split(',')).forEach(function (a) {
        a = String(a).trim(); if (!a) return; var li = d.createElement('li'); li.textContent = a; ul.appendChild(li);
      });
    });
    $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
    // titles and share tags
    var swap = function (s) { return String(s || '').split(DEFAULT_NAME).join(b.name); };
    if (b.name && b.name !== DEFAULT_NAME) {
      d.title = swap(d.title);
      $$('meta[property^="og:"],meta[name^="twitter:"],meta[name="description"]').forEach(function (m) { m.content = swap(m.content); });
    }
  }

  /* ---------------- canonical + schema ---------------- */
  function siteBase() { return new URL(ROOT || './', location.href).href; }
  function applySeo(st) {
    if (location.protocol === 'file:') return;
    var base = siteBase();
    var canon = d.querySelector('link[rel="canonical"]');
    if (canon) { var u = base + (canon.getAttribute('data-canon') || ''); canon.href = u; var og = d.querySelector('meta[property="og:url"]'); if (og) og.content = u; }
    $$('meta[property="og:image"],meta[name="twitter:image"]').forEach(function (m) { m.content = base + 'assets/social-share.jpg'; });
    var b = st.business, sameAs = Object.keys(st.social).map(function (k) { return safeUrl(st.social[k]); }).filter(function (u) { return /^https:\/\/(?!www\.(facebook|instagram|youtube|pinterest)\.com\/?$)/.test(u); });
    var ld = {
      '@context': 'https://schema.org', '@type': ['LocalBusiness', 'ProfessionalService', 'HomeAndConstructionBusiness'],
      '@id': base + '#business', name: b.name, slogan: b.tagline, url: base, telephone: b.phone, email: b.email,
      image: base + 'assets/social-share.jpg', priceRange: b.priceRange || '₹₹',
      address: { '@type': 'PostalAddress', streetAddress: b.address, addressLocality: b.city, addressRegion: b.state, postalCode: b.pincode, addressCountry: b.country || 'IN' },
      areaServed: (Array.isArray(b.areas) ? b.areas : []).map(function (a) { return { '@type': 'Place', name: a + ', ' + b.city }; }),
      openingHours: b.hoursSchema || 'Mo-Sa 10:00-19:00'
    };
    if (b.geo && b.geo.lat) ld.geo = { '@type': 'GeoCoordinates', latitude: b.geo.lat, longitude: b.geo.lng };
    if (sameAs.length) ld.sameAs = sameAs;
    var crumbs = $$('.crumbs li'), list = [];
    crumbs.forEach(function (li, i) {
      var a = li.querySelector('a');
      list.push({ '@type': 'ListItem', position: i + 1, name: li.textContent.trim(), item: a ? new URL(a.getAttribute('href').split('?')[0], location.href).href : location.href.split('?')[0] });
    });
    var graph = [ld]; if (list.length) graph.push({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: list });
    var s = d.getElementById('nv-ld'); if (!s) { s = d.createElement('script'); s.type = 'application/ld+json'; s.id = 'nv-ld'; d.head.appendChild(s); }
    s.textContent = JSON.stringify(graph);
  }

  /* ---------------- menu / page visibility ---------------- */
  function applyPages(st) {
    var vis = st.pages; if (!vis) return;
    var set = {}; vis.forEach(function (p) { set[p] = 1; });
    ['home', 'office', 'commercial'].forEach(function (c) {
      var anyChild = vis.some(function (p) { return p.indexOf(c + '-') === 0; });
      if (anyChild) set['hub-' + c] = 1;
    });
    ['home', 'contact', 'sitemap', 'privacy-policy', 'terms-and-conditions', 'cookie-policy', 'disclaimer', 'refund-and-return-policy'].forEach(function (p) { set[p] = 1; });
    $$('[data-pid]').forEach(function (el) { if (!set[el.getAttribute('data-pid')]) el.remove(); });
    // hide service/project cards that link to hidden pages
    $$('a[href]').forEach(function (a) {
      var h = a.getAttribute('href'); if (!h || /^(https?:|mailto:|tel:|#)/.test(h)) return;
      var card = a.closest('.sc,.pj,.pil');
      if (!card) return;
      var target = pathToId(new URL(h, location.href).pathname);
      if (target && !set[target]) card.remove();
    });
    if (!EDIT && PAGE && !set[PAGE] && PAGE !== '404') location.replace(ROOT + 'index.html' + (KEY ? '?c=' + KEY : ''));
  }
  var PATHS = null;
  function pathToId(p) {
    if (!PATHS) { PATHS = {}; $$('[data-pid] > a[href]').forEach(function (a) { PATHS[new URL(a.getAttribute('href'), location.href).pathname] = a.parentNode.getAttribute('data-pid'); }); }
    return PATHS[p] || PATHS[p.replace(/index\.html$/, '')] || null;
  }

  /* ---------------- sections ---------------- */
  var DEFAULT_HIDDEN = { 'home.stats': 1 };
  function applySections(st) {
    $$('[data-section]').forEach(function (s) {
      var id = s.getAttribute('data-section'), v = st.sections[id];
      var hide = v === false || (DEFAULT_HIDDEN[id] && v !== true);
      s.hidden = !!hide;
    });
  }

  /* ---------------- text + links ---------------- */
  function applyText(st) {
    $$('[data-k]').forEach(function (el) {
      if (el.__orig === undefined) el.__orig = el.innerHTML;
      var v = st.text[el.getAttribute('data-k')];
      if (typeof v === 'string') { setRich(el, v); el.__ov = 1; }
      else if (el.__ov) { el.innerHTML = el.__orig; el.__ov = 0; }
    });
    $$('[data-kl]').forEach(function (el) {
      if (el.__href === undefined) el.__href = el.getAttribute('href');
      var v = st.links[el.getAttribute('data-kl')], u = typeof v === 'string' ? safeUrl(v) : '';
      el.setAttribute('href', u || el.__href);
    });
  }

  /* ---------------- media ---------------- */
  var VIDEO_FILES = { hero: { d: 'hero@1280x720', t: 'hero@768x1024', m: 'hero@720x1280' }, showreel: { d: 'showreel@1280x720', t: 'showreel@1280x720', m: 'showreel@1280x720' } };
  function sizeKey(slot, which) { var s = C.slots[slot] || C.slots.card; return s[which][0] + 'x' + s[which][1]; }
  function libPath(name, size) { var p = MM.m[name + '@' + size]; return p ? ROOT + p : ''; }
  function mediaUrl(u) {
    u = String(u || '');
    if (/^blob:/.test(u)) return u;
    if (/^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/[\w.-]+\/media\/[a-z0-9-]+\/[\w.-]+$/i.test(u)) return u;
    if (/^media\/[a-z0-9-]+\/[\w.-]+$/i.test(u)) return ROOT + u;
    if (/^lib:[a-z0-9-]+$/.test(u)) return u; // library reference, resolved below
    return '';
  }
  function resolve(el, st) {
    var key = el.getAttribute('data-m'), slot = el.getAttribute('data-slot') || 'card', ov = st.media[key];
    var name = el.getAttribute('data-img'), out = { alt: el.getAttribute('data-alt') || MM.a[name] || '' };
    if (isObj(ov) && ov.lib && /^[a-z0-9-]+$/.test(ov.lib)) name = ov.lib;
    ['d', 't', 'm'].forEach(function (w) { out[w] = libPath(name, sizeKey(slot, w)); });
    out.f = libPath(name, 'full') || out.d;
    if (isObj(ov)) {
      ['d', 't', 'm', 'f'].forEach(function (w) { var u = mediaUrl(ov[w]); if (u && u.indexOf('lib:') !== 0) out[w] = u; });
      if (!mediaUrl(ov.t) && out.d && ov.d) out.t = out.t || out.d;
      if (typeof ov.alt === 'string' && ov.alt) out.alt = ov.alt.slice(0, 200);
    }
    return out;
  }
  function renderMedia(scope, st, force) {
    st = st || STATE;
    if (!window.__G || window.__G !== window.__guard.sig(location.hostname || 'file')) { html.classList.add('lk'); return; }
    $$('[data-m]', scope).forEach(function (el) {
      if (el.hasAttribute('data-defer') && !force) return;
      var r = resolve(el, st), slot = el.getAttribute('data-slot') || 'card';
      var stamp = [r.d, r.t, r.m, r.alt].join('|');
      if (el.__stamp === stamp) return; el.__stamp = stamp;
      var pic = d.createElement('picture');
      [['m', '(max-width: 599px)'], ['t', '(max-width: 1024px)']].forEach(function (x) {
        if (!r[x[0]]) return; var so = d.createElement('source'); so.media = x[1]; so.srcset = r[x[0]]; pic.appendChild(so);
      });
      var img = d.createElement('img'), sz = C.slots[slot] || C.slots.card;
      img.alt = r.alt; img.width = sz.d[0]; img.height = sz.d[1]; img.loading = 'eager'; img.decoding = 'async'; img.draggable = false;
      if (el.closest('.hero')) img.setAttribute('fetchpriority', 'high');
      img.addEventListener('load', function () { img.classList.add('ok'); });
      img.addEventListener('error', function () { el.classList.add('m-err'); });
      img.src = r.d || r.t || r.m;
      pic.appendChild(img);
      el.textContent = ''; el.appendChild(pic);
      el.removeAttribute('role'); el.removeAttribute('aria-label');
      el.__full = r.f; el.__alt = r.alt;
      if (img.complete && img.naturalWidth) img.classList.add('ok');
    });
  }
  function videoSrc(el, st) {
    var key = el.getAttribute('data-v'), vid = el.getAttribute('data-vid'), ov = st.media[key], w = bp();
    if (isObj(ov)) { var u = mediaUrl(ov[w] || ov.d); if (u) return u; }
    var f = VIDEO_FILES[vid]; return f ? (MM.m[f[w]] ? ROOT + MM.m[f[w]] : '') : '';
  }
  function makeVideo(src, opts) {
    var v = d.createElement('video');
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.setAttribute('controlsList', 'nodownload noremoteplayback'); v.disablePictureInPicture = true; v.preload = opts.preload || 'auto';
    if (opts.loop) v.loop = true; if (opts.controls) v.controls = true; if (opts.autoplay) v.autoplay = true;
    v.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    v.src = src; return v;
  }
  function renderHeroVideo(st) {
    var el = d.querySelector('.hero-v'); if (!el || !window.__G) return;
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, save = navigator.connection && navigator.connection.saveData;
    if (reduce || save) return;
    var src = videoSrc(el, st); if (!src) return;
    if (el.__src === src) return; el.__src = src; el.textContent = '';
    var v = makeVideo(src, { loop: true, autoplay: true, preload: 'auto' });
    v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1;
    v.addEventListener('playing', function () { v.classList.add('ok'); });
    el.appendChild(v);
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  function ytId(u) { var m = /(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/.exec(String(u || '')); return m ? m[1] : (/^[\w-]{11}$/.test(u || '') ? u : ''); }
  function vimeoId(u) { var m = /vimeo\.com\/(?:video\/)?(\d{6,12})/.exec(String(u || '')); return m ? m[1] : (/^\d{6,12}$/.test(u || '') ? u : ''); }
  function embedFrame(yt, vm) {
    var f = d.createElement('iframe');
    f.src = yt ? 'https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1&rel=0&modestbranding=1' : 'https://player.vimeo.com/video/' + vm + '?autoplay=1&dnt=1';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.title = 'Video'; f.referrerPolicy = 'strict-origin-when-cross-origin';
    return f;
  }
  function playShowreel(frame, st) {
    st = st || STATE;
    var el = frame.querySelector('.reel-v'); if (!el || !window.__G) return;
    var yt = ytId(st.showreel.youtubeId), vm = vimeoId(st.showreel.vimeoId);
    el.textContent = '';
    if (yt || vm) el.appendChild(embedFrame(yt, vm));
    else { var v = makeVideo(videoSrc(el, st), { controls: true, autoplay: true }); el.appendChild(v); var p = v.play(); if (p && p.catch) p.catch(function () {}); }
    frame.classList.add('playing');
  }
  function applyVideoButtons(st) {
    $$('[data-video-key]').forEach(function (b) {
      var u = st.links[b.getAttribute('data-video-key')];
      b.hidden = !(ytId(u) || vimeoId(u));
      b.__yt = ytId(u); b.__vm = vimeoId(u);
    });
  }

  /* ---------------- map ---------------- */
  function applyMap(st) {
    var b = st.business, q = b.mapQuery || addressFull(b);
    $$('[data-map] iframe').forEach(function (f) {
      var src = 'https://www.google.com/maps?q=' + encodeURIComponent(q) + '&output=embed';
      if (f.getAttribute('src') !== src) f.setAttribute('src', src);
    });
  }

  /* ---------------- links keep the customer key ---------------- */
  function keepKey() {
    if (!KEY) return;
    $$('a[href]').forEach(function (a) {
      var h = a.getAttribute('href');
      if (!h || /^(https?:|mailto:|tel:|#|javascript:)/i.test(h) || /[?&]c=/.test(h)) return;
      var parts = h.split('#');
      a.setAttribute('href', parts[0] + (parts[0].indexOf('?') > -1 ? '&' : '?') + 'c=' + KEY + (parts[1] ? '#' + parts[1] : ''));
    });
  }

  /* ---------------- status ---------------- */
  function applyStatus(st) {
    var old = d.querySelector('.expired'); if (old) old.remove();
    var exp = st.expires && /^\d{4}-\d{2}-\d{2}$/.test(st.expires) && new Date(st.expires + 'T23:59:59') < new Date();
    if (!EDIT && (st.status === 'suspended' || exp)) {
      var box = d.createElement('div'); box.className = 'expired';
      var inner = d.createElement('div'), h = d.createElement('h1'), p = d.createElement('p');
      h.textContent = 'This demo has ended'; p.textContent = 'Please contact the website provider to continue.';
      inner.appendChild(h); inner.appendChild(p); box.appendChild(inner); body.appendChild(box);
    }
  }

  /* ---------------- apply all ---------------- */
  var STATE = baseState();
  function apply(st) {
    STATE = st;
    if (!window.__guard.check(st.owner && st.owner.allowedHosts)) {
      if (!d.querySelector('.lk-note')) { var n = d.createElement('div'); n.className = 'lk-note'; n.textContent = (C.security && C.security.licenseText) || 'This design is licensed.'; body.appendChild(n); }
    }
    applyTheme(st.theme);
    applySections(st);
    applyText(st);
    applyBusiness(st);
    applyPages(st);
    applyVideoButtons(st);
    renderMedia(d, st);
    renderHeroVideo(st);
    applyMap(st);
    applySeo(st);
    applyStatus(st);
    html.classList.remove('t-wait');
    d.dispatchEvent(new CustomEvent('nv:ready', { detail: { edit: EDIT } }));
  }

  window.NV = {
    apply: apply, renderMedia: renderMedia, playShowreel: playShowreel, embedFrame: embedFrame, sanitize: sanitize, safeUrl: safeUrl,
    state: function () { return STATE; }, waLink: function (m) { return waLink(STATE, m); }, bp: bp, key: function () { return KEY; },
    build: build, baseState: baseState, mm: MM, root: ROOT, page: PAGE, edit: EDIT, libPath: libPath, keepKey: keepKey
  };

  // breakpoint changes swap the media crop
  var lastBp = bp();
  addEventListener('resize', function () { var b = bp(); if (b !== lastBp) { lastBp = b; var hv = d.querySelector('.hero-v'); if (hv) hv.__src = ''; renderHeroVideo(STATE); } });

  if (EDIT) {
    html.classList.add('is-edit');
    var s = d.createElement('script'); s.src = ROOT + 'assets/js/editor-bridge.js'; s.defer = true; d.body.appendChild(s);
    apply(baseState());
    return;
  }
  if (!KEY) { apply(baseState()); return; }
  fetch(ROOT + 'data/tenants/' + KEY + '.json', { cache: 'no-cache', credentials: 'same-origin' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (t) { if (!t || t.key !== KEY) throw new Error('key'); apply(build(t)); keepKey(); })
    .catch(function () { apply(baseState()); });
})();
