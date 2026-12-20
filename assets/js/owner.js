/*! owner: provider tools. Excel -> customer JSON files, GitHub set-up, customer list. */
(function () {
  'use strict';
  var C = window.SITE_CONFIG, d = document, KEY_RE = /^[a-z0-9][a-z0-9-]{2,47}$/;
  function $(s, c) { return (c || d).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var O = { token: '', repo: null, pages: [], rows: [] };
  var ALWAYS = ['home', 'contact', 'sitemap', 'privacy-policy', 'terms-and-conditions', 'cookie-policy', 'disclaimer', 'refund-and-return-policy'];
  var PRESETS = {
    starter: ['about', 'projects', 'gallery', 'hub-home', 'home-modular-kitchen-design', 'home-wardrobes-and-loft', 'home-pooja-unit', 'home-living-room-interior', 'home-bed-room-interior'],
    home: ['about', 'projects', 'gallery', 'process', 'pricing', 'faq', 'testimonials', 'services', 'hub-home'],
    office: ['about', 'projects', 'gallery', 'process', 'faq', 'services', 'hub-office'],
    commercial: ['about', 'projects', 'gallery', 'process', 'faq', 'services', 'hub-commercial']
  };
  function getJson(u) { return fetch(u + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function client() { return O.token && O.repo ? new GH.Client({ owner: O.repo.owner, name: O.repo.name, branch: O.repo.branch, token: O.token, allow: [/^data\/owner\.json$/, /^data\/tenants\/[a-z0-9-]+\.json$/, /^data\/tenants\/index\.json$/] }) : null; }

  getJson('../../data/pages.json').then(function (p) { O.pages = p; }).catch(function () {});

  /* ---------- sign in / set-up ---------- */
  getJson('../../data/owner.json').then(function (o) {
    O.file = o; $('#signLead').textContent = 'Connected to ' + o.repo.owner + '/' + o.repo.name + ' (' + o.repo.branch + ').'; $('#fSign').hidden = false;
  }).catch(function () {
    $('#signLead').textContent = 'Not set up yet.'; $('#fSetup').hidden = false;
    var h = location.hostname, seg = location.pathname.split('/')[1] || '';
    if (/^[a-z0-9-]+\.github\.io$/i.test(h) && !$('#ro').value) $('#ro').value = h.split('.')[0];
    if (!$('#rn').value) $('#rn').value = (/\.github\.io$/i.test(h) && /^[\w.-]+$/.test(seg) && seg !== 'admin') ? seg : ((C.repo && C.repo.name) || '');
  });

  $('#fSign').addEventListener('submit', function (e) {
    e.preventDefault(); var th = Vault.throttle('owner'), m = $('#mSign');
    if (th.wait) { m.textContent = 'Too many attempts. Wait ' + th.wait + ' s.'; return; }
    m.className = 'msg'; m.textContent = 'Checking…';
    Vault.unlock(O.file.auth, $('#opw').value).then(function (r) {
      if (!r.ok) { th.fail(); m.textContent = 'Wrong password.'; return; }
      th.reset(); O.token = r.secret; O.repo = O.file.repo; m.className = 'msg ok'; m.textContent = 'Signed in.'; $('#fSign').hidden = true; $('#signLead').textContent += ' Signed in.'; loadList();
    });
  });
  $('#fSetup').addEventListener('submit', function (e) {
    e.preventDefault(); var m = $('#mSetup'); m.className = 'msg';
    var p1 = $('#p1').value; if (p1 !== $('#p2').value) { m.textContent = 'Passwords do not match.'; return; }
    if (!Vault.strong(p1)) { m.textContent = 'Use at least 10 characters with letters and numbers.'; return; }
    var repo = { owner: $('#ro').value.trim(), name: $('#rn').value.trim(), branch: $('#rb').value.trim() || 'main' }, tok = $('#rt').value.trim();
    m.textContent = 'Checking the token…';
    fetch('https://api.github.com/repos/' + repo.owner + '/' + repo.name, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' } })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.message || 'GitHub said no'); if (!j.permissions || !j.permissions.push) throw new Error('This token cannot write to the repository. Give it Contents: Read and write.'); }); })
      .then(function () { return Vault.make(p1, tok); })
      .then(function (auth) { O.token = tok; O.repo = repo; var c = client(); return c.getJson('data/owner.json').then(function (x) { return c.putJson('data/owner.json', { v: 1, repo: repo, auth: auth, created: new Date().toISOString() }, 'Provider set-up', x && x.sha); }); })
      .then(function () { m.className = 'msg ok'; m.textContent = 'Connected. GitHub Pages updates in about a minute.'; $('#fSetup').hidden = true; loadList(); })
      .catch(function (err) { m.textContent = err.message; });
  });

  /* ---------- Excel import ---------- */
  function excelDate(v) { if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10); if (/^\d{5}(\.\d+)?$/.test(v)) { var dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 864e5); return dt.toISOString().slice(0, 10); } var m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(v); if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); return ''; }
  function https(v) { return !v || /^https:\/\/[\w.-]+\.[a-z]{2,}(\/[^\s<>"]*)?$/i.test(v); }
  function pagesFor(v) {
    v = String(v || '').trim().toLowerCase(); if (!v || v === 'all') return null;
    var ids = O.pages.map(function (p) { return p.id; }), out = ALWAYS.slice();
    v.split(/[,\s]+/).forEach(function (x) {
      if (!x) return;
      if (PRESETS[x]) out = out.concat(PRESETS[x]);
      else if (/^hub-(home|office|commercial)\+$/.test(x)) { var c = x.slice(4, -1); out.push('hub-' + c); ids.forEach(function (i) { if (i.indexOf(c + '-') === 0) out.push(i); }); }
      else out.push(x);
    });
    return out.filter(function (x, i, a) { return a.indexOf(x) === i; });
  }
  function toTenant(r) {
    var errs = [], key = (r.key || r.website_id || '').toLowerCase();
    if (!KEY_RE.test(key)) errs.push('key: use 3–48 lowercase letters, numbers, dashes');
    if (!r.business_name) errs.push('business_name is empty');
    var wa = String(r.whatsapp || '').replace(/\D/g, ''); if (wa && (wa.length < 10 || wa.length > 15)) errs.push('whatsapp: digits with country code, e.g. 919876543210');
    if (r.phone && !/^[0-9+ ()-]{8,20}$/.test(r.phone)) errs.push('phone looks wrong');
    if (r.email && !/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(r.email)) errs.push('email looks wrong');
    ['maps_url', 'facebook', 'instagram', 'youtube', 'pinterest', 'linkedin'].forEach(function (f) { if (!https(r[f])) errs.push(f + ' must start with https://'); });
    if (r.admin_password && !Vault.strong(r.admin_password)) errs.push('admin_password: 10+ characters with letters and numbers');
    var vp = pagesFor(r.visible_pages), ids = O.pages.map(function (p) { return p.id; });
    if (vp && ids.length) vp.forEach(function (p) { if (ids.indexOf(p) === -1) errs.push('unknown page id "' + p + '"'); });
    var theme = {};
    if (r.theme_preset) { if (C.presets[r.theme_preset]) theme.colors = Object.assign({}, C.presets[r.theme_preset]), theme.preset = r.theme_preset; else errs.push('theme_preset must be one of ' + Object.keys(C.presets).join(', ')); }
    ['brand_color', 'accent_color'].forEach(function (f) { if (r[f]) { if (!/^#[0-9a-f]{6}$/i.test(r[f])) errs.push(f + ' must look like #0e4b4a'); else { theme.colors = theme.colors || {}; theme.colors[f.split('_')[0]] = r[f]; } } });
    if (r.font_pair) { var fp = C.fontPairs.filter(function (f) { return f.id === r.font_pair; })[0]; if (fp) theme.fonts = { display: fp.display, body: fp.body }; else errs.push('font_pair must be one of ' + C.fontPairs.map(function (f) { return f.id; }).join(', ')); }
    var status = (r.status || 'active').toLowerCase(); if (['active', 'suspended'].indexOf(status) === -1) errs.push('status must be active or suspended');
    var quota = {};
    if (r.image_limit) quota.images = Math.max(1, parseInt(r.image_limit, 10) || C.quota.images);
    if (r.video_limit) quota.videos = Math.max(0, parseInt(r.video_limit, 10) || C.quota.videos);
    if (r.storage_gb) quota.bytes = Math.round((parseFloat(r.storage_gb) || 1) * 1073741824);
    var t = {
      key: key, status: status, expires: excelDate(r.demo_expires || ''),
      profile: {
        business: { name: r.business_name, tagline: r.tagline, principal: r.principal_designer, phone: r.phone, whatsapp: wa, email: r.email, address: r.address, city: r.city, state: r.state, pincode: r.pincode, hours: r.hours,
          areas: String(r.areas || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean), mapsUrl: r.maps_url, mapQuery: r.map_query },
        social: { facebook: r.facebook, instagram: r.instagram, youtube: r.youtube, pinterest: r.pinterest, linkedin: r.linkedin },
        theme: theme
      },
      owner: { visiblePages: vp, allowedHosts: String(r.allowed_hosts || '').split(/[,\s]+/).filter(function (h) { return /^(\*\.)?[a-z0-9.-]+\.[a-z]{2,}$/i.test(h); }), quota: quota, notes: r.notes || '' }
    };
    Object.keys(t.profile.business).forEach(function (k) { if (t.profile.business[k] === '' || t.profile.business[k] == null) delete t.profile.business[k]; });
    if (!t.profile.business.areas.length) delete t.profile.business.areas;
    return { t: t, pw: r.admin_password || '', errs: errs };
  }
  $('#xf').addEventListener('change', function () {
    var f = this.files[0], box = $('#imp'); if (!f) return;
    box.innerHTML = '<p class="muted">Reading ' + esc(f.name) + '…</p>';
    XLSXLite.read(f).then(function (rows) {
      O.rows = rows.map(toTenant);
      var keys = {}; O.rows.forEach(function (x) { if (keys[x.t.key]) x.errs.push('duplicate key'); keys[x.t.key] = 1; });
      var bad = O.rows.filter(function (x) { return x.errs.length; }).length;
      var html = '<p>' + O.rows.length + ' customers found' + (bad ? ', <b class="b-red">' + bad + ' with problems</b> (fix them in Excel and import again)' : '') + '.</p><div class="tbl-w"><table><thead><tr><th>Key</th><th>Business</th><th>Phone</th><th>Pages</th><th>Status</th><th>Expires</th><th>Password</th><th>Checks</th></tr></thead><tbody>';
      O.rows.forEach(function (x) {
        var t = x.t;
        html += '<tr><td class="copy">' + esc(t.key) + '</td><td>' + esc(t.profile.business.name) + '</td><td>' + esc(t.profile.business.phone || '') + '</td><td>' + (t.owner.visiblePages ? t.owner.visiblePages.length + ' pages' : 'All') + '</td><td>' + esc(t.status) + '</td><td>' + esc(t.expires || '—') + '</td><td>' + (x.pw ? 'new' : 'keep') + '</td><td>' + (x.errs.length ? x.errs.map(function (e) { return '<span class="bad">' + esc(e) + '</span>'; }).join('') : '<span class="pill ok">OK</span>') + '</td></tr>';
      });
      html += '</tbody></table></div><div class="dlg-foot"><button class="b" type="button" id="dlAll">Download files (offline)</button><button class="b b-pri" type="button" id="pubAll"' + (bad ? ' disabled' : '') + '>Publish ' + O.rows.length + ' customers</button></div><div id="impLog"></div>';
      box.innerHTML = html;
      $('#pubAll').addEventListener('click', publishAll);
      $('#dlAll').addEventListener('click', downloadAll);
    }).catch(function (e) { box.innerHTML = '<div class="err">' + esc(e.message) + '</div>'; });
  });
  function mergeExisting(x, existing) {
    var t = JSON.parse(JSON.stringify(x.t));
    t.repo = O.repo || (existing && existing.repo) || null;
    t.content = (existing && existing.content) || {};
    return (x.pw ? Vault.make(x.pw, O.token || '') : Promise.resolve(existing && existing.auth)).then(function (auth) {
      if (!auth) throw new Error(t.key + ': new customer needs an admin_password');
      t.auth = auth; t.importedAt = new Date().toISOString(); return t;
    });
  }
  function log(html) { $('#impLog').insertAdjacentHTML('beforeend', html); }
  function publishAll() {
    var c = client(); if (!c) { alert('Sign in first, or use "Download files".'); return; }
    var btn = $('#pubAll'); btn.disabled = true; $('#impLog').innerHTML = '';
    var keys = [], base = new URL('../../index.html', location.href).href;
    O.rows.reduce(function (p, x) {
      return p.then(function () {
        var path = 'data/tenants/' + x.t.key + '.json';
        return c.getJson(path).then(function (ex) {
          return mergeExisting(x, ex && ex.data).then(function (t) { return c.putJson(path, t, 'Import customer ' + t.key, ex && ex.sha); });
        }).then(function () { keys.push(x.t.key); log('<div class="okb">' + esc(x.t.key) + ' published · <span class="copy">' + esc(base + '?c=' + x.t.key) + '</span></div>'); })
          .catch(function (e) { log('<div class="err">' + esc(x.t.key) + ': ' + esc(e.message) + '</div>'); });
      });
    }, Promise.resolve()).then(function () {
      return c.getJson('data/tenants/index.json').then(function (ex) {
        var all = ((ex && ex.data && ex.data.keys) || []).concat(keys).filter(function (k, i, a) { return KEY_RE.test(k) && a.indexOf(k) === i; }).sort();
        return c.putJson('data/tenants/index.json', { keys: all }, 'Update customer index', ex && ex.sha);
      });
    }).then(function () { log('<p class="muted">Done. Pages are live in about a minute. Send each customer their link and password.</p>'); btn.disabled = false; loadList(); });
  }
  function downloadAll() {
    O.rows.filter(function (x) { return !x.errs.length; }).reduce(function (p, x) {
      return p.then(function () { return getJson('../../data/tenants/' + x.t.key + '.json').catch(function () { return null; }); })
        .then(function (ex) { return mergeExisting(x, ex); })
        .then(function (t) { var a = d.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(t, null, 1)], { type: 'application/json' })); a.download = t.key + '.json'; a.click(); return new Promise(function (r) { setTimeout(r, 400); }); })
        .catch(function (e) { alert(e.message); });
    }, Promise.resolve());
  }

  /* ---------- customer list ---------- */
  function loadList() {
    var box = $('#list'), c = client(); if (!c) return;
    box.innerHTML = '<p class="muted">Loading…</p>';
    c.list('data/tenants').then(function (files) {
      var keys = files.map(function (f) { return f.name.replace(/\.json$/, ''); }).filter(function (k) { return KEY_RE.test(k) && k !== 'index'; });
      return Promise.all(keys.map(function (k) { return c.getJson('data/tenants/' + k + '.json').then(function (x) { return x && x.data; }).catch(function () { return null; }); }));
    }).then(function (ts) {
      var base = new URL('../../index.html', location.href).href;
      var html = '<div class="tbl-w"><table><thead><tr><th>Customer</th><th>Demo link</th><th>Status</th><th>Last published</th><th></th></tr></thead><tbody>';
      ts.filter(Boolean).forEach(function (t) {
        var exp = t.expires && new Date(t.expires + 'T23:59:59') < new Date();
        html += '<tr><td><b>' + esc(t.profile && t.profile.business && t.profile.business.name) + '</b><br><small class="copy">' + esc(t.key) + '</small></td><td class="copy">' + esc(base + '?c=' + t.key) + '</td><td><span class="pill ' + (t.status === 'active' && !exp ? 'ok' : 'no') + '">' + (exp ? 'expired' : esc(t.status)) + '</span></td><td>' + esc((t.content && t.content.updated || '').slice(0, 16).replace('T', ' ') || '—') + '</td><td><a class="b b-sm" target="_blank" rel="noopener" href="' + esc(base + '?c=' + t.key) + '">Open</a> <a class="b b-sm" href="../?c=' + esc(t.key) + '">Edit</a></td></tr>';
      });
      box.innerHTML = html + '</tbody></table></div>';
    }).catch(function (e) { box.innerHTML = '<div class="err">' + esc(e.message) + '</div>'; });
  }
  $('#refresh').addEventListener('click', loadList);
})();
