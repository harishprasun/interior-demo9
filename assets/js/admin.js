/*! admin: visual website editor (Elementor-style) for each customer.
 * - Click text in the preview to edit it in place; click images/videos to replace them.
 * - Show/hide sections; 3-step undo/redo per section (kept after publishing).
 * - Business details, theme colours, fonts, media library with plan limits.
 * - Upload checks: exact sizes per device with an in-browser crop tool and clear fixes.
 * - Publish: commits the customer's JSON file and media to GitHub (live in about a minute).
 */
(function () {
  'use strict';
  var C = window.SITE_CONFIG, d = document;
  var KEY_RE = /^[a-z0-9][a-z0-9-]{2,47}$/, HIST = 3;
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
  function isObj(o) { return o && typeof o === 'object' && !Array.isArray(o); }
  function fmtMB(b) { return (b / 1048576).toFixed(b > 1e8 ? 0 : 1) + ' MB'; }

  var A = { role: 'customer', key: '', tenant: null, sha: null, token: '', repo: null, draft: null, page: 'home', dev: 'd', sel: null, sections: [], blobs: {}, pages: [], dirty: false, lastHist: null };

  /* ================= sign in ================= */
  var form = $('#loginForm'), msg = $('#lgMsg');
  $$('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      A.role = b.getAttribute('data-role');
      $$('.tabs button').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
      $$('.role-c').forEach(function (x) { x.hidden = A.role === 'owner'; });
      $('#loginLead').textContent = A.role === 'owner' ? 'Provider sign-in: open any customer website.' : 'Sign in to edit and publish your website.';
    });
  });
  var qKey = new URLSearchParams(location.search).get('c'); if (qKey && KEY_RE.test(qKey)) $('#lgKey').value = qKey;

  function getJson(url) { return fetch(url + (url.indexOf('?') > -1 ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('not found'); return r.json(); }); }

  form.addEventListener('submit', function (e) {
    e.preventDefault(); msg.textContent = ''; msg.className = 'msg';
    var pw = $('#lgPw').value, key = $('#lgKey').value.trim().toLowerCase();
    var th = Vault.throttle(A.role === 'owner' ? 'owner' : key);
    if (th.wait) { msg.textContent = 'Too many attempts. Try again in ' + th.wait + ' seconds.'; return; }
    if (A.role === 'customer' && !KEY_RE.test(key)) { msg.textContent = 'Enter your website ID (letters, numbers and dashes).'; return; }
    $('#lgBtn').disabled = true; $('#lgBtn').textContent = 'Checking…';
    var done = function () { $('#lgBtn').disabled = false; $('#lgBtn').textContent = 'Sign in'; };
    if (A.role === 'owner') {
      getJson('../data/owner.json').then(function (o) { return Vault.unlock(o.auth, pw).then(function (r) { return { o: o, r: r }; }); })
        .then(function (x) {
          if (!x.r.ok) { th.fail(); throw new Error('Wrong password.'); }
          th.reset(); A.token = x.r.secret; A.repo = x.o.repo; A.ownerFile = x.o; return pickTenant();
        }).catch(function (err) { msg.textContent = err.message === 'not found' ? 'Provider set-up not found. Open /admin/owner/ first.' : err.message; }).then(done);
      return;
    }
    getJson('../data/tenants/' + key + '.json').then(function (t) {
      if (!t || t.key !== key) throw new Error('Website not found.');
      return Vault.unlock(t.auth, pw).then(function (r) {
        if (!r.ok) { th.fail(); throw new Error('Wrong website ID or password.'); }
        th.reset(); A.token = r.secret; A.repo = t.repo || null; return openTenant(key, t);
      });
    }).catch(function (err) { msg.textContent = err.message === 'not found' ? 'Wrong website ID or password.' : err.message; }).then(done);
  });

  function client(ownerScope) {
    if (!A.token || !A.repo) return null;
    var allow = ownerScope ? [/^data\/tenants\/[a-z0-9-]+\.json$/, /^media\/[a-z0-9-]+\/[\w.-]+$/] : [new RegExp('^data/tenants/' + A.key + '\\.json$'), new RegExp('^media/' + A.key + '/[\\w.-]+$')];
    try { return new GH.Client({ owner: A.repo.owner, name: A.repo.name, branch: A.repo.branch, token: A.token, allow: allow }); } catch (e) { return null; }
  }

  function pickTenant() {
    var c = client(true);
    var p = c ? c.list('data/tenants').then(function (l) { return l.filter(function (f) { return /\.json$/.test(f.name); }).map(function (f) { return f.name.replace(/\.json$/, ''); }); }) : getJson('../data/tenants/index.json').then(function (j) { return j.keys || []; });
    return p.then(function (keys) {
      var body = $('#dlgBody');
      body.innerHTML = '<h2>Choose a customer website</h2><label for="tp">Website</label><select id="tp">' + keys.filter(function (k) { return KEY_RE.test(k); }).map(function (k) { return '<option>' + esc(k) + '</option>'; }).join('') + '</select><div class="dlg-foot"><a class="b" href="owner/">Provider tools</a><button class="b b-pri" value="ok">Open editor</button></div>';
      var dlg = $('#dlg'); dlg.showModal();
      return new Promise(function (res) {
        dlg.addEventListener('close', function once() {
          dlg.removeEventListener('close', once);
          var k = $('#tp') && $('#tp').value; if (!k) return res();
          getJson('../data/tenants/' + k + '.json').then(function (t) { A.repo = t.repo || A.repo; openTenant(k, t); res(); });
        });
      });
    });
  }

  /* ================= open a tenant ================= */
  function emptyContent() { return { business: {}, social: {}, theme: {}, form: {}, showreel: {}, sections: {}, text: {}, media: {}, links: {}, history: {}, mediaLibrary: [] }; }
  function openTenant(key, t) {
    A.key = key; A.tenant = t;
    var c = client(A.role === 'owner');
    var latest = c ? c.getJson('data/tenants/' + key + '.json').then(function (x) { if (x) { A.tenant = x.data; A.sha = x.sha; } }).catch(function () {}) : Promise.resolve();
    return Promise.all([latest, getJson('../data/pages.json').catch(function () { return []; })]).then(function (r) {
      A.pages = r[1];
      var base = Object.assign(emptyContent(), clone(A.tenant.content) || {});
      var local = null; try { local = JSON.parse(localStorage.getItem('nv.draft.' + key) || 'null'); } catch (e) {}
      A.draft = base;
      if (local && local.base === (base.updated || '') && local.draft) { A.draft = Object.assign(emptyContent(), local.draft); A.dirty = true; toast('Restored your unpublished changes from this device.', 'dirty'); }
      $('#login').hidden = true; $('#app').hidden = false;
      $('#siteName').textContent = (A.draft.business.name || (A.tenant.profile && A.tenant.profile.business && A.tenant.profile.business.name) || key);
      $('#viewLive').href = '../index.html?c=' + key;
      fillPages(); renderAll(); loadPage(A.page);
      $('#publishBtn').textContent = c ? 'Publish' : 'Download file';
      if (!c) toast('Publishing is not connected. "Download file" saves your changes for the provider to upload.', 'dirty');
      else setStatus(A.dirty ? 'Unpublished changes' : 'All changes published', A.dirty ? 'dirty' : 'ok');
    });
  }

  /* ================= preview ================= */
  var pv = $('#pv');
  function pagePath(id) { var p = A.pages.filter(function (x) { return x.id === id; })[0]; return p ? p.path : 'index.html'; }
  function loadPage(id) { A.page = id; A.sel = null; renderEdit(); pv.src = '../' + pagePath(id) + '?edit=1'; $('#pageSel').value = id; }
  function previewTenant() {
    var t = { key: A.key, status: 'active', profile: A.tenant.profile || {}, owner: A.tenant.owner || {}, content: clone(A.draft) };
    Object.keys(t.content.media || {}).forEach(function (k) {
      var m = t.content.media[k]; if (!isObj(m)) return;
      ['d', 't', 'm', 'f'].forEach(function (w) { if (m[w] && A.blobs[m[w]]) m[w] = A.blobs[m[w]]; });
    });
    return t;
  }
  function push(first, force) { if (pv.contentWindow) pv.contentWindow.postMessage({ type: 'state', tenant: previewTenant(), first: !!first, force: !!force }, location.origin); }
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || e.source !== pv.contentWindow) return;
    var m = e.data || {};
    if (m.type === 'hello') push(true, true);
    else if (m.type === 'ready') { A.sections = m.sections || []; renderSections(); }
    else if (m.type === 'select') { A.sel = m; renderEdit(); showTab('edit'); openSide(); }
    else if (m.type === 'text') setText(m.key, m.section, m.html, true);
    else if (m.type === 'section') sectionAction(m.section, m.action);
  });

  /* ================= history (per section, 3 steps) ================= */
  function secInfo(id) { return A.sections.filter(function (s) { return s.id === id; })[0] || { id: id, text: [], media: [], links: [] }; }
  var GLOBAL = { 'site.business': ['business', 'social'], 'site.theme': ['theme'], 'site.settings': ['form', 'showreel'] };
  function snapshot(id) {
    var D = A.draft;
    if (GLOBAL[id]) { var g = {}; GLOBAL[id].forEach(function (k) { g[k] = clone(D[k]); }); return g; }
    var s = secInfo(id), o = { hidden: D.sections[id], text: {}, media: {}, links: {} };
    s.text.forEach(function (k) { if (k in D.text) o.text[k] = D.text[k]; });
    s.media.forEach(function (k) { if (k in D.media) o.media[k] = clone(D.media[k]); });
    s.links.forEach(function (k) { if (k in D.links) o.links[k] = D.links[k]; });
    o.keys = { text: s.text, media: s.media, links: s.links };
    return o;
  }
  function restore(id, snap) {
    var D = A.draft;
    if (GLOBAL[id]) { GLOBAL[id].forEach(function (k) { D[k] = clone(snap[k]) || {}; }); return; }
    var keys = snap.keys || { text: [], media: [], links: [] };
    ['text', 'media', 'links'].forEach(function (t) { keys[t].forEach(function (k) { delete D[t][k]; }); Object.keys(snap[t] || {}).forEach(function (k) { D[t][k] = clone(snap[t][k]); }); });
    if (snap.hidden === undefined) delete D.sections[id]; else D.sections[id] = snap.hidden;
  }
  function record(id, groupKey) {
    var now = Date.now();
    if (A.lastHist && A.lastHist.id === id && A.lastHist.key === groupKey && now - A.lastHist.at < 4000) { A.lastHist.at = now; return; }
    A.lastHist = { id: id, key: groupKey, at: now };
    var h = A.draft.history[id] || (A.draft.history[id] = { past: [], future: [] });
    h.past.push(snapshot(id)); if (h.past.length > HIST) h.past.shift(); h.future = [];
  }
  function sectionAction(id, action) {
    if (action === 'hide') { toggleSection(id); return; }
    var h = A.draft.history[id]; if (!h) { toast('Nothing to ' + action + ' in this section.'); return; }
    var from = action === 'undo' ? h.past : h.future, to = action === 'undo' ? h.future : h.past;
    if (!from.length) { toast('Nothing more to ' + action + ' here (up to ' + HIST + ' steps).'); return; }
    to.push(snapshot(id)); if (to.length > HIST) to.shift();
    restore(id, from.pop()); A.lastHist = null;
    changed(true); renderSections(); renderEdit(); if (GLOBAL[id]) renderAll();
  }

  /* ================= changes ================= */
  function changed(force) {
    A.dirty = true; setStatus('Unpublished changes', 'dirty');
    try { localStorage.setItem('nv.draft.' + A.key, JSON.stringify({ base: (A.tenant.content && A.tenant.content.updated) || '', draft: A.draft })); } catch (e) { toast('Could not save a local draft (storage full).', 'dirty'); }
    push(false, force);
  }
  function setText(key, section, html, fromPreview) {
    if (typeof html !== 'string') return;
    html = html.replace(/<span class="w">|<\/span>(?=\s|$)/g, '');
    if (A.draft.text[key] === html) return;
    record(section, 't:' + key);
    A.draft.text[key] = html.slice(0, 5000);
    changed(!fromPreview);
    if (A.sel && A.sel.key === key && !fromPreview) renderEdit();
  }
  function toggleSection(id) {
    record(id, 'vis'); A.lastHist = null;
    var cur = secInfo(id).hidden; A.draft.sections[id] = cur ? true : false;
    secInfo(id).hidden = !cur;
    changed(true); renderSections();
  }

  /* ================= UI scaffolding ================= */
  function setStatus(t, cls) { var s = $('#status'); s.textContent = t; s.className = 'status ' + (cls || ''); }
  var toastT; function toast(t, cls) { setStatus(t, cls || ''); clearTimeout(toastT); toastT = setTimeout(function () { setStatus(A.dirty ? 'Unpublished changes' : 'All changes published', A.dirty ? 'dirty' : 'ok'); }, 6000); }
  function showTab(t) { $$('.side-tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === t)); }); $$('.panel').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== t; }); }
  $$('.side-tabs button').forEach(function (b) { b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); }); });
  function openSide() { if (innerWidth <= 900) { $('#side').classList.add('open'); $('#sideBtn').setAttribute('aria-expanded', 'true'); } }
  $('#sideBtn').addEventListener('click', function () { var o = $('#side').classList.toggle('open'); this.setAttribute('aria-expanded', String(o)); });
  $$('.dev button').forEach(function (b) { b.addEventListener('click', function () { A.dev = b.getAttribute('data-dev'); $$('.dev button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); $('#frameWrap').setAttribute('data-dev', A.dev); }); });
  $('#pageSel').addEventListener('change', function () { loadPage(this.value); });
  $('#logoutBtn').addEventListener('click', function () { if (A.dirty && !confirm('You have unpublished changes. They stay saved on this device. Sign out?')) return; A.token = ''; location.href = location.pathname; });
  addEventListener('beforeunload', function (e) { if (A.dirty) { e.preventDefault(); e.returnValue = ''; } });

  function visiblePages() { var v = A.tenant.owner && A.tenant.owner.visiblePages; return Array.isArray(v) && v.length ? v : null; }
  function fillPages() {
    var vis = visiblePages(), sel = $('#pageSel'); sel.textContent = '';
    A.pages.forEach(function (p) {
      if (p.id === '404') return;
      if (vis && vis.indexOf(p.id) === -1 && p.id !== 'home' && !(p.id.indexOf('hub-') === 0 && vis.some(function (x) { return x.indexOf(p.id.slice(4) + '-') === 0; }))) return;
      var o = d.createElement('option'); o.value = p.id; o.textContent = p.label + (p.group !== 'main' && p.group !== 'legal' ? ' (' + p.group + ')' : ''); sel.appendChild(o);
    });
  }
  function renderAll() { renderBusiness(); renderTheme(); renderMedia(); renderPages(); renderSettings(); renderSections(); renderEdit(); }

  /* ================= Edit panel ================= */
  function renderEdit() {
    var p = $('#pEdit'), s = A.sel;
    if (!s) { p.innerHTML = '<h2>Edit anything</h2><div class="hint">Click any <b>text</b> in the preview to type over it. Click any <b>photo or video</b> to replace it. Hover a section for <b>Hide</b>, <b>Undo</b> and <b>Redo</b>.</div><p class="muted tiny">Changes save on this device automatically. Press <b>Publish</b> to put them live.</p>'; return; }
    var hist = A.draft.history[s.section] || { past: [], future: [] };
    var hh = '<div class="row"><div class="row-t"><b>' + esc(secLabel(s.section)) + '</b><small>Section history: ' + hist.past.length + ' undo · ' + hist.future.length + ' redo</small></div><button class="b b-sm" data-act="undo">↶</button><button class="b b-sm" data-act="redo">↷</button></div>';
    if (s.kind === 'text') {
      var cur = s.key in A.draft.text ? A.draft.text[s.key] : s.text;
      p.innerHTML = '<h2>Text</h2>' + hh + '<label for="edT">Text <small>(you can also type directly in the preview)</small></label><textarea id="edT" maxlength="5000"></textarea>' +
        (s.link ? '<label for="edL">Button / link goes to</label><input id="edL" placeholder="https://… or tel:… or a page path" value="' + esc(A.draft.links[s.link] || s.href || '') + '"><p class="tiny muted">Allowed: https://, tel:, mailto: or a page on this site.</p>' : '') +
        '<div class="dlg-foot"><button class="b b-sm b-red" id="edReset" type="button">Reset to original</button></div>';
      $('#edT').value = String(cur).replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, function (t) { return /^<\/?(b|strong|i|em|u)>$/i.test(t) ? t : ''; });
      $('#edT').addEventListener('input', function () { setText(s.key, s.section, esc(this.value).replace(/&lt;(\/?)(b|strong|i|em|u)&gt;/gi, '<$1$2>').replace(/\n/g, '<br>'), false); });
      if (s.link) $('#edL').addEventListener('change', function () {
        var u = this.value.trim(); if (u && !/^(https:\/\/|tel:|mailto:|#|[\w-][\w\-./?=&#]*$)/i.test(u)) { toast('That link is not allowed. Use https://, tel:, mailto: or a page path.', 'dirty'); return; }
        record(s.section, 'l:' + s.link); if (u) A.draft.links[s.link] = u; else delete A.draft.links[s.link]; changed(true);
      });
      $('#edReset').addEventListener('click', function () { record(s.section, 'reset'); delete A.draft.text[s.key]; if (s.link) delete A.draft.links[s.link]; A.lastHist = null; changed(true); A.sel = null; renderEdit(); });
    } else if (s.kind === 'media') {
      renderMediaSlot(p, s, hh);
    } else if (s.kind === 'video') {
      renderVideoSlot(p, s, hh);
    } else if (s.kind === 'showreel') {
      var sr = A.draft.showreel || {};
      p.innerHTML = '<h2>Showreel video</h2>' + hh + '<label for="edY">YouTube link</label><input id="edY" value="' + esc(sr.youtubeId || '') + '" placeholder="https://www.youtube.com/watch?v=…"><label for="edV">or Vimeo link</label><input id="edV" value="' + esc(sr.vimeoId || '') + '" placeholder="https://vimeo.com/…"><div class="hint">Leave both empty to use the built-in video. To upload your own file instead, click the video poster image.</div>';
      ['edY', 'edV'].forEach(function (id) { $('#' + id).addEventListener('change', function () { record('site.settings', 'reel'); A.draft.showreel = A.draft.showreel || {}; A.draft.showreel[id === 'edY' ? 'youtubeId' : 'vimeoId'] = this.value.trim().slice(0, 200); changed(true); }); });
      p.insertAdjacentHTML('beforeend', '<h3>Showreel file</h3>');
      var box = d.createElement('div'); p.appendChild(box); renderVideoSlot(box, { key: 'home.showreel.video', section: s.section, slot: 'video', reel: true }, '');
    } else if (s.kind === 'videolink') {
      p.innerHTML = '<h2>Video testimonial</h2>' + hh + '<label for="edVL">YouTube or Vimeo link</label><input id="edVL" value="' + esc(A.draft.links[s.key] || '') + '" placeholder="https://youtu.be/…"><p class="tiny muted">The "Watch video" button appears on the live site when a link is added.</p>';
      $('#edVL').addEventListener('change', function () { var u = this.value.trim(); if (u && !/^https:\/\/(www\.)?(youtube\.com|youtu\.be|vimeo\.com)\//.test(u)) { toast('Use a YouTube or Vimeo link.', 'dirty'); return; } record(s.section, 'vl'); if (u) A.draft.links[s.key] = u; else delete A.draft.links[s.key]; changed(true); });
    }
    $$('[data-act]', p).forEach(function (b) { b.addEventListener('click', function () { sectionAction(s.section, b.getAttribute('data-act')); }); });
  }
  function secLabel(id) { var s = secInfo(id); return s.label || id; }

  /* ================= media slots ================= */
  var NAMES = { d: 'Laptop / desktop', t: 'Tablet', m: 'Mobile' };
  function ratioName(w, h) { var r = w / h; if (Math.abs(r - 16 / 9) < .03) return '16:9 landscape'; if (Math.abs(r - 9 / 16) < .03) return '9:16 tall portrait'; if (Math.abs(r - 4 / 3) < .03) return '4:3 landscape'; if (Math.abs(r - 3 / 4) < .03) return '3:4 portrait'; if (Math.abs(r - 4 / 5) < .03) return '4:5 portrait'; if (Math.abs(r - 1) < .03) return '1:1 square'; if (Math.abs(r - 12 / 5) < .05) return '12:5 wide banner'; return (r > 1 ? 'landscape' : 'portrait') + ' ' + r.toFixed(2) + ':1'; }
  function frameWin() { return pv.contentWindow; }
  function libUrl(name, size) { var w = frameWin(); if (!w || !w.NV) return ''; var p = w.NV.libPath(name, size); return p ? new URL(p, w.location.href).href : ''; }
  function curMedia(s) {
    var ov = A.draft.media[s.key] || {}, slot = C.slots[s.slot] || C.slots.card, out = {};
    ['d', 't', 'm'].forEach(function (w) {
      var u = ov[w]; out[w] = u ? (A.blobs[u] || (/^media\//.test(u) ? '../' + u : u)) : libUrl(ov.lib || s.img, slot[w][0] + 'x' + slot[w][1]);
    });
    return out;
  }
  function renderMediaSlot(p, s, hh) {
    var slot = C.slots[s.slot] || C.slots.card, cur = curMedia(s), ov = A.draft.media[s.key] || {};
    var html = '<h2>Image · ' + esc(slot.label) + '</h2>' + hh + '<div class="hint">Each device shows its own crop so photos look right on phones. Required sizes are listed below.</div><div class="vars">';
    ['d', 't', 'm'].forEach(function (w) {
      html += '<div class="var"><div class="th"><img alt="" src="' + esc(cur[w]) + '"></div><div><b>' + NAMES[w] + '</b><small>' + slot[w][0] + ' × ' + slot[w][1] + ' px · ' + ratioName(slot[w][0], slot[w][1]) + '</small><div class="acts"><button type="button" class="b b-sm" data-up="' + w + '">Upload</button></div></div></div>';
    });
    html += '</div><div class="dlg-foot"><button type="button" class="b b-sm" id="upAll">One photo → all 3 sizes</button><button type="button" class="b b-sm" id="pickLib">Choose from library</button></div>' +
      '<label for="edAlt">Description for screen readers and Google (alt text)</label><input id="edAlt" maxlength="200" value="' + esc(ov.alt || s.alt || '') + '">' +
      '<div id="upMsg"></div><div class="dlg-foot"><button type="button" class="b b-sm b-red" id="mReset">Reset to original</button></div>';
    p.innerHTML = html;
    $$('[data-up]', p).forEach(function (b) { b.addEventListener('click', function () { pickFile('image/jpeg,image/png,image/webp', function (f) { handleImage(f, s, [b.getAttribute('data-up')]); }); }); });
    $('#upAll').addEventListener('click', function () { pickFile('image/jpeg,image/png,image/webp', function (f) { handleImage(f, s, ['d', 't', 'm'], true); }); });
    $('#pickLib').addEventListener('click', function () { libraryDialog(s); });
    $('#edAlt').addEventListener('change', function () { record(s.section, 'alt:' + s.key); var m = A.draft.media[s.key] = A.draft.media[s.key] || {}; m.alt = this.value.trim().slice(0, 200); changed(true); });
    $('#mReset').addEventListener('click', function () { record(s.section, 'reset'); A.lastHist = null; delete A.draft.media[s.key]; changed(true); renderEdit(); });
  }
  function renderVideoSlot(p, s, hh) {
    var slot = C.slots.video, ov = A.draft.media[s.key] || {};
    var html = (hh !== '' ? '<h2>Video</h2>' + hh : '') + '<div class="hint">Upload MP4 (H.264) files, silent, 6–10 seconds for the hero. Each device can have its own version.</div><div class="vars">';
    ['d', 't', 'm'].forEach(function (w) {
      var u = ov[w] ? (A.blobs[ov[w]] || '../' + ov[w]) : '';
      html += '<div class="var"><div class="th">' + (u ? '<video muted playsinline src="' + esc(u) + '"></video>' : '') + '</div><div><b>' + NAMES[w] + '</b><small>' + slot[w][0] + ' × ' + slot[w][1] + ' px · ' + ratioName(slot[w][0], slot[w][1]) + (u ? '' : ' · using built-in') + '</small><div class="acts"><button type="button" class="b b-sm" data-vup="' + w + '">Upload</button></div></div></div>';
    });
    html += '</div><div id="upMsg"></div><div class="dlg-foot"><button type="button" class="b b-sm b-red" id="vReset">Use built-in video</button></div>';
    p.innerHTML = html;
    $$('[data-vup]', p).forEach(function (b) { b.addEventListener('click', function () { pickFile('video/mp4,video/webm', function (f) { handleVideo(f, s, b.getAttribute('data-vup')); }); }); });
    $('#vReset', p).addEventListener('click', function () { record(s.section, 'reset'); A.lastHist = null; delete A.draft.media[s.key]; changed(true); renderEdit(); });
  }
  function pickFile(accept, cb) { var i = d.createElement('input'); i.type = 'file'; i.accept = accept; i.addEventListener('change', function () { if (i.files[0]) cb(i.files[0]); }); i.click(); }

  /* ----- quota ----- */
  function quota() { var q = Object.assign({}, C.quota, (A.tenant.owner && A.tenant.owner.quota) || {}); return q; }
  function usage() {
    var lib = A.draft.mediaLibrary || [], sets = { image: {}, video: {} }, bytes = 0;
    lib.forEach(function (f) { bytes += f.bytes || 0; sets[f.type === 'video' ? 'video' : 'image'][f.set || f.path] = 1; });
    return { images: Object.keys(sets.image).length, videos: Object.keys(sets.video).length, bytes: bytes };
  }
  function quotaCheck(type, addBytes) {
    var q = quota(), u = usage();
    if (type === 'image' && u.images + 1 > q.images) return 'You have used all ' + q.images + ' images in your plan.';
    if (type === 'video' && u.videos + 1 > q.videos) return 'You have used all ' + q.videos + ' videos in your plan.';
    if (u.bytes + addBytes > q.bytes) return 'This upload would go over your ' + fmtMB(q.bytes) + ' storage limit.';
    return '';
  }
  function extraMsg(reason) { return '<div class="err"><b>Plan limit reached.</b> ' + esc(reason) + ' Extra images, videos and storage are billed separately. Please contact your website provider to add more, or remove unused files in the Media tab.</div>'; }

  /* ----- image checks ----- */
  function loadImg(file) { return new Promise(function (res, rej) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { res({ img: im, url: u }); }; im.onerror = function () { rej(new Error('This file could not be read as an image.')); }; im.src = u; }); }
  function sizeAdvice(w, h, W, H, dev) {
    return '<ol><li><b>Fix it here:</b> press <b>Crop &amp; resize</b> below. The tool cuts your photo to exactly ' + W + ' × ' + H + ' px for ' + NAMES[dev].toLowerCase() + '.</li>' +
      '<li><b>Or use a free tool:</b> <i>Canva</i> → Create design → Custom size ' + W + ' × ' + H + ' px → place photo → Download (JPG/WebP). Or <i>squoosh.app</i> / <i>iloveimg.com</i> → Crop to ' + W + ':' + H + ' → Resize to ' + W + ' × ' + H + '.</li>' +
      '<li><b>Phone:</b> Gallery → Edit → Crop → choose ratio ' + ratioName(W, H).split(' ')[0] + ', then upload.</li></ol>';
  }
  function handleImage(file, s, devs, multi) {
    var box = $('#upMsg'), slot = C.slots[s.slot] || C.slots.card;
    box.innerHTML = '';
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { box.innerHTML = '<div class="err">Please upload a JPG, PNG or WebP photo. "' + esc(file.name) + '" is ' + esc(file.type || 'an unknown type') + '.</div>'; return; }
    if (file.size > C.quota.maxImageBytes) { box.innerHTML = '<div class="err">This photo is ' + fmtMB(file.size) + '. The limit is ' + fmtMB(C.quota.maxImageBytes) + ' per photo. Compress it at <i>squoosh.app</i> (WebP, quality 75) and try again.</div>'; return; }
    loadImg(file).then(function (x) {
      var w = x.img.naturalWidth, h = x.img.naturalHeight;
      var queue = devs.slice();
      (function next() {
        var dev = queue.shift(); if (!dev) return;
        var W = slot[dev][0], H = slot[dev][1];
        var ratioOk = Math.abs(w / h - W / H) / (W / H) <= 0.02, bigOk = w >= W * 0.98 && h >= H * 0.98, tooSmall = w < W * 0.6 || h < H * 0.6;
        if (ratioOk && bigOk && !multi) { exportCrop(x.img, { sx: 0, sy: 0, sw: w, sh: h }, W, H).then(function (blob) { saveImage(blob, s, dev, W, H).then(next); }); return; }
        var problem = tooSmall ? 'is too small (' + w + ' × ' + h + ' px). It needs at least ' + Math.round(W * 0.6) + ' × ' + Math.round(H * 0.6) + ' px and ideally ' + W + ' × ' + H + ' px, or it will look blurry.' :
          (ratioOk ? 'is smaller than the ideal ' + W + ' × ' + H + ' px and may look slightly soft.' : 'is ' + w + ' × ' + h + ' px (' + ratioName(w, h) + '), but this spot needs ' + W + ' × ' + H + ' px (' + ratioName(W, H) + ').');
        if (tooSmall) { box.insertAdjacentHTML('beforeend', '<div class="err"><b>' + NAMES[dev] + ':</b> your photo ' + problem + '<ol><li>Use the original photo from your camera or phone, not a WhatsApp-forwarded copy (WhatsApp shrinks photos).</li><li>Or choose a different photo.</li></ol></div>'); next(); return; }
        if (multi && ratioOk && bigOk) { exportCrop(x.img, { sx: 0, sy: 0, sw: w, sh: h }, W, H).then(function (blob) { saveImage(blob, s, dev, W, H).then(next); }); return; }
        box.insertAdjacentHTML('beforeend', '<div class="warn"><b>' + NAMES[dev] + ' size does not match.</b> Your photo ' + problem + sizeAdvice(w, h, W, H, dev) + '<div class="dlg-foot"><button type="button" class="b b-sm b-pri" data-crop="' + dev + '">Crop &amp; resize to ' + W + ' × ' + H + '</button></div></div>');
        var btn = box.querySelector('[data-crop="' + dev + '"]');
        btn.addEventListener('click', function () { cropDialog(x.img, W, H, NAMES[dev]).then(function (blob) { if (blob) { btn.closest('.warn').remove(); saveImage(blob, s, dev, W, H).then(next); } }); });
      })();
    }).catch(function (e) { box.innerHTML = '<div class="err">' + esc(e.message) + '</div>'; });
  }
  function exportCrop(img, r, W, H) {
    var c = d.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    var ar = W / H, sw = r.sw, sh = r.sh;
    if (sw / sh > ar) { var nsw = sh * ar; r = { sx: r.sx + (sw - nsw) / 2, sy: r.sy, sw: nsw, sh: sh }; } else if (sw / sh < ar) { var nsh = sw / ar; r = { sx: r.sx, sy: r.sy + (sh - nsh) / 2, sw: sw, sh: nsh }; }
    g.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, W, H);
    return new Promise(function (res) { c.toBlob(function (b) { res(b); }, 'image/webp', 0.82); });
  }
  function cropDialog(img, W, H, label) {
    var dlg = $('#dlg'), body = $('#dlgBody'), iw = img.naturalWidth, ih = img.naturalHeight, ar = W / H;
    body.innerHTML = '<h2>Crop for ' + esc(label) + ' · ' + W + ' × ' + H + ' px</h2><p class="muted tiny">Drag the photo to choose what shows. Use the slider to zoom.</p><div class="crop"><canvas id="cc"></canvas></div><label for="cz">Zoom</label><input id="cz" type="range" min="1" max="3" step="0.01" value="1"><div class="crop-info"><span id="ci"></span><span>' + ratioName(W, H) + '</span></div><div class="dlg-foot"><button class="b" value="cancel">Cancel</button><button class="b b-pri" value="ok" id="cok">Use this crop</button></div>';
    var cv = $('#cc'), g = cv.getContext('2d'), PW = 640, PH = Math.round(640 / ar); if (PH > 520) { PH = 520; PW = Math.round(520 * ar); }
    cv.width = PW; cv.height = PH;
    var base = Math.min(iw / ar, ih), z = 1, cx = iw / 2, cy = ih / 2;
    function rect() { var sh = base / z, sw = sh * ar; cx = Math.min(Math.max(cx, sw / 2), iw - sw / 2); cy = Math.min(Math.max(cy, sh / 2), ih - sh / 2); return { sx: cx - sw / 2, sy: cy - sh / 2, sw: sw, sh: sh }; }
    function draw() { var r = rect(); g.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, PW, PH); g.strokeStyle = 'rgba(255,255,255,.35)'; g.beginPath(); [1, 2].forEach(function (i) { g.moveTo(PW * i / 3, 0); g.lineTo(PW * i / 3, PH); g.moveTo(0, PH * i / 3); g.lineTo(PW, PH * i / 3); }); g.stroke(); $('#ci').textContent = 'Source area ' + Math.round(r.sw) + ' × ' + Math.round(r.sh) + ' px' + (r.sw < W * .9 ? ' · may look soft' : ''); }
    var drag = null;
    cv.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, cx: cx, cy: cy }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', function (e) { if (!drag) return; var r = rect(), k = r.sw / cv.getBoundingClientRect().width; cx = drag.cx - (e.clientX - drag.x) * k; cy = drag.cy - (e.clientY - drag.y) * k; draw(); });
    cv.addEventListener('pointerup', function () { drag = null; });
    $('#cz').addEventListener('input', function () { z = +this.value; draw(); });
    draw(); dlg.showModal();
    return new Promise(function (res) {
      dlg.addEventListener('close', function once() { dlg.removeEventListener('close', once); if (dlg.returnValue === 'ok') exportCrop(img, rect(), W, H).then(res); else res(null); });
    });
  }
  function saveImage(blob, s, dev, W, H) {
    var box = $('#upMsg'), q = quotaCheck('image', blob.size);
    if (q) { box.insertAdjacentHTML('beforeend', extraMsg(q)); return Promise.resolve(); }
    var c = client(A.role === 'owner'); if (!c) { box.insertAdjacentHTML('beforeend', '<div class="err">Uploading needs publishing to be connected. Ask your website provider.</div>'); return Promise.resolve(); }
    var set = (A.uploadSet && A.uploadSet.key === s.key && Date.now() - A.uploadSet.at < 120000) ? A.uploadSet.id : ('s' + Date.now().toString(36));
    A.uploadSet = { key: s.key, id: set, at: Date.now() };
    var name = s.key.replace(/[^a-z0-9]+/gi, '-').toLowerCase().slice(0, 50) + '-' + dev + '-' + W + 'x' + H + '-' + Date.now().toString(36) + '.webp';
    var path = 'media/' + A.key + '/' + name;
    box.insertAdjacentHTML('beforeend', '<div class="hint" id="upP">Uploading ' + NAMES[dev] + ' image (' + fmtMB(blob.size) + ')…</div>');
    return c.putBlob(path, blob, 'Upload image for ' + s.key).then(function () {
      A.blobs[path] = URL.createObjectURL(blob);
      record(s.section, 'm:' + s.key + ':' + set);
      var m = A.draft.media[s.key] = A.draft.media[s.key] || {}; m[dev] = path; if (dev === 'd') m.f = path;
      (A.draft.mediaLibrary = A.draft.mediaLibrary || []).push({ path: path, type: 'image', bytes: blob.size, w: W, h: H, set: set, slot: s.key, at: new Date().toISOString() });
      var p = $('#upP'); if (p) { p.className = 'okb'; p.removeAttribute('id'); p.textContent = NAMES[dev] + ' image uploaded (' + W + ' × ' + H + ').'; }
      changed(true); renderMedia();
      $$('.var', $('#pEdit')).forEach(function (v, i) { if (['d', 't', 'm'][i] === dev) { var im = v.querySelector('img'); if (im) im.src = A.blobs[path]; } });
    }).catch(function (e) { var p = $('#upP'); if (p) { p.className = 'err'; p.removeAttribute('id'); p.textContent = 'Upload failed: ' + e.message; } });
  }
  function handleVideo(file, s, dev) {
    var box = $('#upMsg'), slot = C.slots.video, W = slot[dev][0], H = slot[dev][1];
    box.innerHTML = '';
    if (!/^video\/(mp4|webm)$/.test(file.type)) { box.innerHTML = '<div class="err">Please upload an MP4 (H.264) or WebM video.</div>'; return; }
    if (file.size > C.quota.maxVideoBytes) { box.innerHTML = '<div class="err">This video is ' + fmtMB(file.size) + '. The limit is ' + fmtMB(C.quota.maxVideoBytes) + '. Compress it with <i>HandBrake</i> (preset "Fast 720p30") or <i>clipchamp.com</i> (export 720p).</div>'; return; }
    var u = URL.createObjectURL(file), v = d.createElement('video'); v.preload = 'metadata'; v.muted = true;
    v.onloadedmetadata = function () {
      var w = v.videoWidth, h = v.videoHeight, dur = v.duration;
      var ratioOk = Math.abs(w / h - W / H) / (W / H) <= 0.02, bigOk = w >= W * 0.95;
      var cmd = 'ffmpeg -i input.mp4 -vf "scale=' + W + ':' + H + ':force_original_aspect_ratio=increase,crop=' + W + ':' + H + '" -an -t 10 -c:v libx264 -crf 26 -preset slow -movflags +faststart output.mp4';
      if (!ratioOk || !bigOk) {
        box.innerHTML = '<div class="warn"><b>' + NAMES[dev] + ' video size does not match.</b> Yours is ' + w + ' × ' + h + ' (' + ratioName(w, h) + '). This spot needs ' + W + ' × ' + H + ' px (' + ratioName(W, H) + ').<ol><li><b>CapCut / Clipchamp (free):</b> set the canvas to ' + ratioName(W, H).split(' ')[0] + ', fill the frame, export at ' + Math.max(W, H) + 'p, MP4.</li><li><b>HandBrake (free):</b> Dimensions → Crop custom, Resolution ' + W + ' × ' + H + ', Video → H.264, then remove the audio track.</li><li><b>Command line:</b><br><code class="copy">' + esc(cmd) + '</code></li></ol></div>';
        URL.revokeObjectURL(u); return;
      }
      if (s.key === 'home.hero.video' && dur > 12) box.innerHTML = '<div class="warn">This hero video is ' + Math.round(dur) + ' seconds. 6–10 seconds loads faster on phones. It was still uploaded.</div>';
      var q = quotaCheck('video', file.size); if (q) { box.insertAdjacentHTML('beforeend', extraMsg(q)); return; }
      var c = client(A.role === 'owner'); if (!c) { box.insertAdjacentHTML('beforeend', '<div class="err">Uploading needs publishing to be connected.</div>'); return; }
      var path = 'media/' + A.key + '/' + s.key.replace(/[^a-z0-9]+/gi, '-').toLowerCase() + '-' + dev + '-' + W + 'x' + H + '-' + Date.now().toString(36) + '.' + (file.type === 'video/webm' ? 'webm' : 'mp4');
      box.insertAdjacentHTML('beforeend', '<div class="hint" id="upP">Uploading video (' + fmtMB(file.size) + '). Keep this tab open…</div>');
      c.putBlob(path, file, 'Upload video for ' + s.key).then(function () {
        A.blobs[path] = u; record(s.section, 'v:' + s.key);
        var m = A.draft.media[s.key] = A.draft.media[s.key] || {}; m[dev] = path;
        A.draft.mediaLibrary.push({ path: path, type: 'video', bytes: file.size, w: w, h: h, set: path, slot: s.key, at: new Date().toISOString() });
        var p = $('#upP'); if (p) { p.className = 'okb'; p.textContent = 'Video uploaded.'; p.removeAttribute('id'); }
        changed(true); renderMedia();
      }).catch(function (e) { var p = $('#upP'); if (p) { p.className = 'err'; p.textContent = 'Upload failed: ' + e.message; p.removeAttribute('id'); } });
    };
    v.onerror = function () { box.innerHTML = '<div class="err">This video could not be read. Export it again as MP4 (H.264).</div>'; };
    v.src = u;
  }
  function libraryDialog(s) {
    var w = frameWin(); if (!w || !w.NV) return;
    var names = Object.keys(w.NV.mm.a || {}).sort(), body = $('#dlgBody'), dlg = $('#dlg');
    body.innerHTML = '<h2>Choose from the photo library</h2><input id="lq" placeholder="Search: kitchen, bedroom, office…"><div class="grid-lib" id="lg"></div><div class="dlg-foot"><button class="b" value="cancel">Close</button></div>';
    function draw(q) {
      var g = $('#lg'); g.textContent = '';
      names.filter(function (n) { return !q || (n + ' ' + w.NV.mm.a[n]).toLowerCase().indexOf(q) > -1; }).slice(0, 60).forEach(function (n) {
        var b = d.createElement('button'); b.type = 'button'; b.title = w.NV.mm.a[n];
        var im = d.createElement('img'); im.alt = w.NV.mm.a[n]; im.src = libUrl(n, '720x900'); b.appendChild(im);
        b.addEventListener('click', function () { record(s.section, 'lib:' + s.key); A.lastHist = null; A.draft.media[s.key] = { lib: n, alt: w.NV.mm.a[n] }; changed(true); dlg.close(); renderEdit(); });
        g.appendChild(b);
      });
    }
    $('#lq').addEventListener('input', function () { draw(this.value.trim().toLowerCase()); });
    draw(''); dlg.showModal();
  }

  /* ================= Sections panel ================= */
  function renderSections() {
    var p = $('#pSections'); if (!p) return;
    var html = '<h2>Sections on this page</h2><p class="muted tiny">Switch a section off to hide it from visitors. Each section keeps its last ' + HIST + ' changes for undo and redo.</p>';
    A.sections.forEach(function (s, i) {
      var h = A.draft && A.draft.history[s.id] || { past: [], future: [] };
      html += '<div class="row"><input type="checkbox" class="sw" data-i="' + i + '" ' + (s.hidden ? '' : 'checked') + ' aria-label="Show ' + esc(s.label) + '"><div class="row-t"><b>' + esc(s.label) + '</b><small>' + (s.hidden ? 'Hidden' : 'Visible') + ' · ' + h.past.length + ' undo / ' + h.future.length + ' redo</small></div><button class="b b-sm" data-go="' + i + '" title="Scroll to">↓</button><button class="b b-sm" data-u="' + i + '" ' + (h.past.length ? '' : 'disabled') + ' title="Undo">↶</button><button class="b b-sm" data-r="' + i + '" ' + (h.future.length ? '' : 'disabled') + ' title="Redo">↷</button></div>';
    });
    p.innerHTML = html;
    $$('[data-i]', p).forEach(function (c) { c.addEventListener('change', function () { toggleSection(A.sections[+c.getAttribute('data-i')].id); }); });
    $$('[data-go]', p).forEach(function (b) { b.addEventListener('click', function () { pv.contentWindow.postMessage({ type: 'scrollTo', section: A.sections[+b.getAttribute('data-go')].id }, location.origin); }); });
    $$('[data-u]', p).forEach(function (b) { b.addEventListener('click', function () { sectionAction(A.sections[+b.getAttribute('data-u')].id, 'undo'); }); });
    $$('[data-r]', p).forEach(function (b) { b.addEventListener('click', function () { sectionAction(A.sections[+b.getAttribute('data-r')].id, 'redo'); }); });
  }

  /* ================= Business panel ================= */
  var BFIELDS = [['name', 'Business name'], ['tagline', 'Tagline'], ['principal', 'Principal designer / photographer'], ['phone', 'Phone number'], ['whatsapp', 'WhatsApp number (with country code, digits only)'], ['email', 'Email'], ['address', 'Street address'], ['city', 'City'], ['state', 'State'], ['pincode', 'PIN code'], ['hours', 'Opening hours'], ['areas', 'Areas served (comma separated)'], ['mapsUrl', 'Google Maps link'], ['mapQuery', 'Map search text (business name + area)']];
  var SFIELDS = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['youtube', 'YouTube'], ['pinterest', 'Pinterest'], ['linkedin', 'LinkedIn']];
  function eff(group, k) { var v = A.draft[group] && A.draft[group][k]; if (v == null || v === '') v = A.tenant.profile && A.tenant.profile[group] && A.tenant.profile[group][k]; if (v == null || v === '') v = C[group][k]; return v; }
  function renderBusiness() {
    var p = $('#pBusiness'), html = '<h2>Business details</h2><p class="muted tiny">Shown in the header, footer, contact page, map, WhatsApp buttons and Google search data.</p>';
    BFIELDS.forEach(function (f) { var v = eff('business', f[0]); if (Array.isArray(v)) v = v.join(', '); html += '<label for="b_' + f[0] + '">' + f[1] + '</label><input id="b_' + f[0] + '" data-g="business" data-f="' + f[0] + '" value="' + esc(v) + '" maxlength="300">'; });
    html += '<h3>Social pages</h3>';
    SFIELDS.forEach(function (f) { html += '<label for="s_' + f[0] + '">' + f[1] + ' link</label><input id="s_' + f[0] + '" data-g="social" data-f="' + f[0] + '" value="' + esc(eff('social', f[0])) + '" placeholder="https://…" maxlength="300">'; });
    html += '<p class="msg" id="bMsg"></p><div class="dlg-foot"><button type="button" class="b b-sm" data-act-g="undo">↶ Undo</button><button type="button" class="b b-sm" data-act-g="redo">↷ Redo</button></div>';
    p.innerHTML = html;
    $$('input[data-g]', p).forEach(function (i) {
      i.addEventListener('change', function () {
        var g = i.getAttribute('data-g'), f = i.getAttribute('data-f'), v = i.value.trim(), m = $('#bMsg');
        m.textContent = '';
        if (g === 'social' || f === 'mapsUrl') { if (v && !/^https:\/\/[\w.-]+\.[a-z]{2,}(\/[^\s<>"]*)?$/i.test(v)) { m.textContent = 'Links must start with https://'; return; } }
        if (f === 'whatsapp') v = v.replace(/\D/g, '');
        if (f === 'phone' && v && !/^[0-9+ ()-]{8,20}$/.test(v)) { m.textContent = 'Check the phone number.'; return; }
        if (f === 'email' && v && !/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(v)) { m.textContent = 'Check the email address.'; return; }
        record('site.business', f);
        A.draft[g] = A.draft[g] || {};
        A.draft[g][f] = f === 'areas' ? v.split(',').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 40) : v.slice(0, 300);
        if (f === 'name') $('#siteName').textContent = v;
        changed(true);
      });
    });
    $$('[data-act-g]', p).forEach(function (b) { b.addEventListener('click', function () { sectionAction('site.business', b.getAttribute('data-act-g')); }); });
  }

  /* ================= Theme panel ================= */
  var CNAMES = { bg: 'Page background', surface: 'Cards & panels', ink: 'Main text', muted: 'Secondary text', brand: 'Brand colour', accent: 'Accent (brass)', line: 'Borders' };
  function theme() { var t = JSON.parse(JSON.stringify(C.theme)); var pr = A.tenant.profile && A.tenant.profile.theme; if (pr) { Object.assign(t.colors, pr.colors || {}); Object.assign(t.fonts, pr.fonts || {}); if (pr.radius != null) t.radius = pr.radius; } var dr = A.draft.theme || {}; Object.assign(t.colors, dr.colors || {}); Object.assign(t.fonts, dr.fonts || {}); if (dr.radius != null) t.radius = dr.radius; return t; }
  function setTheme(fn, key) { record('site.theme', key); A.draft.theme = A.draft.theme || {}; fn(A.draft.theme); changed(true); }
  function renderTheme() {
    var p = $('#pTheme'), t = theme(), html = '<h2>Colours &amp; fonts</h2><h3>Ready-made palettes</h3><div class="sw-row">';
    Object.keys(C.presets).forEach(function (k) { var c = C.presets[k]; html += '<button type="button" class="preset" data-preset="' + k + '" title="' + k + '" aria-label="' + k + ' palette"><i data-c="' + c.brand + '"></i><i data-c="' + c.accent + '"></i><i data-c="' + c.bg + '"></i><i data-c="' + c.ink + '"></i></button>'; });
    html += '</div><h3>Custom colours</h3>';
    Object.keys(CNAMES).forEach(function (k) { html += '<label for="c_' + k + '">' + CNAMES[k] + '</label><div class="color"><input type="color" id="c_' + k + '" data-c="' + k + '" value="' + esc(t.colors[k]) + '"><input data-ch="' + k + '" value="' + esc(t.colors[k]) + '" maxlength="7" aria-label="' + CNAMES[k] + ' hex"></div>'; });
    html += '<h3>Fonts</h3><label for="fp">Font pairing (headings / text)</label><select id="fp">' + C.fontPairs.map(function (f) { return '<option value="' + f.id + '"' + (f.display === t.fonts.display && f.body === t.fonts.body ? ' selected' : '') + '>' + esc(f.display + ' / ' + f.body) + '</option>'; }).join('') + '</select>';
    html += '<label for="rad">Corner roundness: <span id="radv">' + t.radius + '</span> px</label><input id="rad" type="range" min="0" max="32" value="' + (t.radius | 0) + '">';
    html += '<div class="dlg-foot"><button type="button" class="b b-sm" data-act-t="undo">↶ Undo</button><button type="button" class="b b-sm" data-act-t="redo">↷ Redo</button><button type="button" class="b b-sm b-red" id="tReset">Reset theme</button></div><p class="tiny muted">Tip: keep enough contrast between text and background so everyone can read it.</p>';
    p.innerHTML = html;
    $$('i[data-c]', p).forEach(function (i) { i.style.background = i.getAttribute('data-c'); });
    $$('[data-preset]', p).forEach(function (b) { b.addEventListener('click', function () { var k = b.getAttribute('data-preset'); setTheme(function (th) { th.colors = Object.assign({}, C.presets[k]); th.preset = k; }, 'preset'); renderTheme(); }); });
    $$('input[data-c]', p).forEach(function (i) { i.addEventListener('input', function () { var k = i.getAttribute('data-c'); setTheme(function (th) { th.colors = th.colors || {}; th.colors[k] = i.value; }, 'c:' + k); $('[data-ch="' + k + '"]', p).value = i.value; }); });
    $$('input[data-ch]', p).forEach(function (i) { i.addEventListener('change', function () { var k = i.getAttribute('data-ch'); if (!/^#[0-9a-f]{6}$/i.test(i.value)) { i.value = theme().colors[k]; return; } setTheme(function (th) { th.colors = th.colors || {}; th.colors[k] = i.value; }, 'c:' + k); $('[data-c="' + k + '"]', p).value = i.value; }); });
    $('#fp').addEventListener('change', function () { var f = C.fontPairs.filter(function (x) { return x.id === $('#fp').value; })[0]; setTheme(function (th) { th.fonts = { display: f.display, body: f.body }; }, 'font'); });
    $('#rad').addEventListener('input', function () { $('#radv').textContent = this.value; var v = +this.value; setTheme(function (th) { th.radius = v; }, 'radius'); });
    $('#tReset').addEventListener('click', function () { record('site.theme', 'reset'); A.lastHist = null; A.draft.theme = {}; changed(true); renderTheme(); });
    $$('[data-act-t]', p).forEach(function (b) { b.addEventListener('click', function () { sectionAction('site.theme', b.getAttribute('data-act-t')); renderTheme(); }); });
  }

  /* ================= Media panel ================= */
  function meter(label, used, max, fmt) {
    var pct = Math.min(100, max ? used / max * 100 : 0), cls = pct >= 100 ? 'full' : pct > 80 ? 'hi' : '';
    return '<div class="row-t"><b>' + label + ': ' + (fmt ? fmt(used) : used) + ' of ' + (fmt ? fmt(max) : max) + '</b></div><div class="meter ' + cls + '"><i data-w="' + pct.toFixed(1) + '"></i></div>';
  }
  function renderMedia() {
    var p = $('#pMedia'); if (!p || !A.draft) return;
    var q = quota(), u = usage(), lib = A.draft.mediaLibrary || [];
    var html = '<h2>Media library &amp; plan</h2>' + meter('Images', u.images, q.images) + meter('Videos', u.videos, q.videos) + meter('Storage', u.bytes, q.bytes, fmtMB) +
      '<p class="tiny muted">Your plan includes ' + q.images + ' images, ' + q.videos + ' videos and ' + fmtMB(q.bytes) + '. A photo uploaded in three device sizes counts as one image. More is billed extra.</p><h3>Uploaded files</h3>';
    if (!lib.length) html += '<p class="muted">Nothing uploaded yet. Click an image in the preview to replace it.</p>';
    lib.slice().reverse().forEach(function (f, i) {
      var used = JSON.stringify(A.draft.media).indexOf(f.path) > -1;
      html += '<div class="row"><div class="row-t"><b>' + esc(f.path.split('/').pop()) + '</b><small>' + f.type + ' · ' + f.w + '×' + f.h + ' · ' + fmtMB(f.bytes) + (used ? ' · in use' : ' · not used') + '</small></div>' + (used ? '' : '<button class="b b-sm b-red" data-del="' + esc(f.path) + '">Delete</button>') + '</div>';
    });
    p.innerHTML = html;
    $$('.meter i', p).forEach(function (i) { i.style.width = i.getAttribute('data-w') + '%'; });
    $$('[data-del]', p).forEach(function (b) {
      b.addEventListener('click', function () {
        var path = b.getAttribute('data-del'); if (!confirm('Delete this file? This cannot be undone.')) return;
        var c = client(A.role === 'owner');
        var gone = function () { A.draft.mediaLibrary = A.draft.mediaLibrary.filter(function (f) { return f.path !== path; }); changed(false); renderMedia(); };
        if (!c) { gone(); return; }
        c.req('GET', path).then(function (j) { return j ? c.del(path, j.sha, 'Delete unused media') : null; }).then(gone).catch(function (e) { toast('Delete failed: ' + e.message, 'dirty'); });
      });
    });
  }

  /* ================= Pages panel ================= */
  function renderPages() {
    var p = $('#pPages'), vis = visiblePages(), owner = A.role === 'owner';
    var html = '<h2>Pages</h2><p class="muted tiny">' + (owner ? 'Choose which pages this customer\'s visitors can see. Hidden pages disappear from menus and links.' : 'Pages on your website. Click one to edit it. Your provider decides which pages are switched on.') + '</p>';
    A.pages.forEach(function (pg) {
      if (pg.id === '404') return;
      var on = !vis || vis.indexOf(pg.id) > -1 || pg.id === 'home';
      if (!owner && !on) return;
      html += '<div class="row">' + (owner ? '<input type="checkbox" class="sw" data-pg="' + esc(pg.id) + '" ' + (on ? 'checked' : '') + (pg.id === 'home' ? ' disabled' : '') + ' aria-label="Show ' + esc(pg.label) + '">' : '') + '<div class="row-t"><b>' + esc(pg.label) + '</b><small>' + esc(pg.group) + '</small></div><button class="b b-sm" data-open="' + esc(pg.id) + '">Edit</button></div>';
    });
    if (owner) html += '<div class="dlg-foot"><button class="b b-sm" id="pgAll">Show all</button><button class="b b-sm" id="pgSave" type="button">Save page selection</button></div>';
    p.innerHTML = html;
    $$('[data-open]', p).forEach(function (b) { b.addEventListener('click', function () { loadPage(b.getAttribute('data-open')); }); });
    if (owner) {
      $('#pgAll').addEventListener('click', function () { $$('[data-pg]', p).forEach(function (c) { c.checked = true; }); });
      $('#pgSave').addEventListener('click', function () {
        var all = $$('[data-pg]', p), on = all.filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-pg'); });
        A.tenant.owner = A.tenant.owner || {}; A.tenant.owner.visiblePages = on.length === all.length ? null : on;
        A.ownerChanged = true; changed(true); fillPages(); toast('Page selection saved. Publish to apply.', 'dirty');
      });
    }
  }

  /* ================= Settings panel ================= */
  function renderSettings() {
    var p = $('#pSettings'), f = Object.assign({}, C.form, A.tenant.profile && A.tenant.profile.form, A.draft.form);
    var html = '<h2>Enquiry form</h2><label for="fpv">Where enquiries go</label><select id="fpv"><option value="whatsapp">WhatsApp (works everywhere)</option><option value="formspree">Formspree (email, free plan)</option><option value="web3forms">Web3Forms (email, free plan)</option></select>' +
      '<label for="fep">Formspree endpoint</label><input id="fep" placeholder="https://formspree.io/f/xxxxxxx" value="' + esc(f.endpoint || '') + '"><label for="fak">Web3Forms access key</label><input id="fak" value="' + esc(f.accessKey || '') + '">' +
      '<div class="hint">If the email service fails, the form falls back to WhatsApp automatically.</div>' +
      '<h2>Your website link</h2><p class="copy">' + esc(new URL('../index.html?c=' + A.key, location.href).href) + '</p>' +
      '<h2>Draft on this device</h2><div class="dlg-foot"><button class="b b-sm" id="dlDraft" type="button">Download a backup</button><button class="b b-sm b-red" id="discard" type="button">Discard unpublished changes</button></div>';
    p.innerHTML = html;
    $('#fpv').value = f.provider || 'whatsapp';
    var save = function () {
      var ep = $('#fep').value.trim(), ak = $('#fak').value.trim();
      if (ep && !/^https:\/\/formspree\.io\/f\/\w+$/.test(ep)) { toast('Formspree endpoint should look like https://formspree.io/f/abc123', 'dirty'); return; }
      record('site.settings', 'form'); A.draft.form = { provider: $('#fpv').value, endpoint: ep, accessKey: ak.replace(/[^\w-]/g, '') }; changed(false);
    };
    ['fpv', 'fep', 'fak'].forEach(function (id) { $('#' + id).addEventListener('change', save); });
    $('#dlDraft').addEventListener('click', downloadFile);
    $('#discard').addEventListener('click', function () { if (!confirm('Discard all unpublished changes on this device?')) return; localStorage.removeItem('nv.draft.' + A.key); A.dirty = false; location.reload(); });
  }

  /* ================= publish ================= */
  function finalFile(latest) {
    var t = clone(latest || A.tenant);
    var content = clone(A.draft); content.updated = new Date().toISOString(); content.updatedBy = A.role;
    Object.keys(content.history || {}).forEach(function (k) { var h = content.history[k]; h.past = (h.past || []).slice(-HIST); h.future = (h.future || []).slice(-HIST); });
    t.content = content;
    if (A.role === 'owner' && A.ownerChanged) t.owner = clone(A.tenant.owner);
    return t;
  }
  function downloadFile() {
    var blob = new Blob([JSON.stringify(finalFile(), null, 1)], { type: 'application/json' }), a = d.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = A.key + '.json'; a.click();
    toast('Saved ' + A.key + '.json. Upload it to data/tenants/ in the repository.', 'ok');
  }
  $('#publishBtn').addEventListener('click', function () {
    var c = client(A.role === 'owner'); if (!c) { downloadFile(); return; }
    var btn = this; btn.disabled = true; setStatus('Publishing…');
    var path = 'data/tenants/' + A.key + '.json';
    var attempt = function (n) {
      return c.getJson(path).then(function (x) {
        var file = finalFile(x && x.data);
        if (x && x.data && x.data.content && A.tenant.content && x.data.content.updated && x.data.content.updated !== A.tenant.content.updated && n === 0 && !confirm('Someone else published changes since you opened the editor. Publish yours anyway (their changes will be replaced)?')) throw new Error('Cancelled');
        return c.putJson(path, file, 'Publish website changes (' + A.key + ')', x && x.sha).then(function (r) { A.tenant = file; A.sha = r && r.content && r.content.sha; });
      }).catch(function (e) { if (e.status === 409 && n < 2) return attempt(n + 1); throw e; });
    };
    attempt(0).then(function () {
      A.dirty = false; A.ownerChanged = false; localStorage.removeItem('nv.draft.' + A.key);
      setStatus('Published. Live in about a minute.', 'ok');
    }).catch(function (e) { setStatus('Publish failed: ' + e.message, 'dirty'); }).then(function () { btn.disabled = false; });
  });
})();
