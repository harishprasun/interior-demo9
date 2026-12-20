/*! main: text animations, reveal on scroll, showreel, enquiry form, cookie notice. */
(function () {
  'use strict';
  var d = document, html = d.documentElement;
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function splitWords(el) {
    if (el.__split) return; el.__split = 1;
    var i = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = d.createDocumentFragment();
          n.nodeValue.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(d.createTextNode(part)); return; }
            var w = d.createElement('span'), inner = d.createElement('span');
            w.className = 'w'; inner.textContent = part; inner.style.setProperty('--i', i++);
            w.appendChild(inner); frag.appendChild(w);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && !n.classList.contains('w')) walk(n);
      });
    })(el);
  }

  var pending = [];
  function check() {
    var vh = window.innerHeight;
    pending = pending.filter(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < vh * 0.9 && r.bottom > 0) { el.classList.add('in'); if (el.hasAttribute('data-count')) count(el); return false; }
      return true;
    });
  }
  var t = false;
  addEventListener('scroll', function () { if (!t) { t = true; requestAnimationFrame(function () { check(); t = false; }); } }, { passive: true });
  addEventListener('resize', check);

  function count(el) {
    var m = /^(\D*)(\d+)(.*)$/.exec(el.textContent.trim()); if (!m || reduce) return;
    var end = +m[2], start = performance.now(), dur = 1400;
    (function step(now) {
      var p = Math.min(1, (now - start) / dur), v = Math.round(end * (1 - Math.pow(1 - p, 3)));
      el.textContent = m[1] + v + m[3]; if (p < 1) requestAnimationFrame(step);
    })(start);
  }

  function init(edit) {
    if (!edit && !reduce) {
      $$('.split').forEach(function (el) { splitWords(el); pending.push(el); });
      $$('.sec .sh-lead, .pil, .tc, .pc, .step, .why-l li, .sc, .pj, .fq, .tl-i, .stat').forEach(function (el) { el.classList.add('rv'); pending.push(el); });
      $$('[data-count]').forEach(function (el) { pending.push(el); });
      requestAnimationFrame(check);
    }
    // marquee: duplicate the list once so it loops seamlessly
    $$('.trust-track').forEach(function (tr) {
      var ul = tr.querySelector('.trust-l'); if (!ul || tr.children.length > 1) return;
      var c = ul.cloneNode(true); c.setAttribute('aria-hidden', 'true');
      $$('[data-k]', c).forEach(function (n) { n.removeAttribute('data-k'); });
      tr.appendChild(c);
    });
  }

  /* showreel + video testimonials */
  d.addEventListener('click', function (e) {
    var p = e.target.closest('.reel-play');
    if (p && window.NV) { window.NV.playShowreel(p.closest('.reel-frame')); return; }
    var v = e.target.closest('.tc-play');
    if (v && window.NV && (v.__yt || v.__vm)) {
      var lb = d.getElementById('lb'), box = lb.querySelector('.lb-img');
      lb.hidden = false; box.textContent = ''; var f = window.NV.embedFrame(v.__yt, v.__vm); f.className = 'lb-frame'; box.appendChild(f);
      lb.querySelector('.lb-c').textContent = ''; lb.querySelector('.lb-x').focus();
    }
  });

  /* enquiry form -> WhatsApp (or a form service if configured) */
  $$('form[data-enquiry]').forEach(function (form) {
    var msg = form.querySelector('.form-msg');
    var dateEl = form.querySelector('input[type="date"]');
    if (dateEl) dateEl.min = new Date().toISOString().slice(0, 10);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      msg.classList.remove('err'); msg.textContent = '';
      if (form.website && form.website.value) return; // spam trap
      var bad = null;
      $$('input,select,textarea', form).forEach(function (f) {
        if (f.name === 'website') return;
        var invalid = !f.checkValidity(); f.setAttribute('aria-invalid', String(invalid)); if (invalid && !bad) bad = f;
      });
      if (bad) { msg.classList.add('err'); msg.textContent = 'Please check: ' + (bad.labels && bad.labels[0] ? bad.labels[0].textContent : bad.name) + '.'; bad.focus(); return; }
      var v = function (n) { return String((form[n] && form[n].value) || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 600); };
      var text = 'New enquiry\nName: ' + v('name') + '\nPhone: ' + v('phone') + '\nService: ' + v('service') +
        (v('date') ? '\nPreferred visit: ' + v('date') : '') + (v('location') ? '\nLocation: ' + v('location') : '') + (v('message') ? '\nMessage: ' + v('message') : '');
      var cfg = (window.SITE_CONFIG && window.SITE_CONFIG.form) || {};
      var st = window.NV ? window.NV.state() : null; if (st && st.form) cfg = st.form;
      var openWa = function () { var w = window.open(window.NV.waLink(text), '_blank', 'noopener'); if (!w) location.href = window.NV.waLink(text); };
      if (cfg.provider === 'formspree' && /^https:\/\/formspree\.io\/f\/\w+$/.test(cfg.endpoint || '')) {
        fetch(cfg.endpoint, { method: 'POST', headers: { Accept: 'application/json' }, body: new FormData(form) })
          .then(function (r) { if (!r.ok) throw 0; msg.textContent = 'Thank you. We have your enquiry and will call you soon.'; form.reset(); })
          .catch(function () { msg.textContent = 'Could not send the form. Opening WhatsApp instead…'; openWa(); });
      } else if (cfg.provider === 'web3forms' && /^[\w-]{20,60}$/.test(cfg.accessKey || '')) {
        var fd = new FormData(form); fd.append('access_key', cfg.accessKey); fd.append('subject', 'Website enquiry');
        fetch('https://api.web3forms.com/submit', { method: 'POST', body: fd })
          .then(function (r) { if (!r.ok) throw 0; msg.textContent = 'Thank you. We have your enquiry and will call you soon.'; form.reset(); })
          .catch(function () { msg.textContent = 'Could not send the form. Opening WhatsApp instead…'; openWa(); });
      } else {
        msg.textContent = 'Opening WhatsApp with your message…'; openWa();
      }
    });
  });

  /* cookie notice */
  var ck = d.getElementById('cookie');
  try { if (ck && !localStorage.getItem('nv.ck') && !/[?&]edit=1/.test(location.search)) ck.hidden = false; } catch (e) {}
  if (ck) ck.querySelector('[data-cookie-ok]').addEventListener('click', function () { ck.hidden = true; try { localStorage.setItem('nv.ck', '1'); } catch (e) {} });

  /* 404 root links */
  $$('[data-root-link]').forEach(function (a) { var r = d.body.getAttribute('data-root') || ''; a.setAttribute('href', r + a.getAttribute('href').replace(/^\.\//, '')); });

  var started = false;
  d.addEventListener('nv:ready', function (e) { if (started) return; started = true; init(e.detail && e.detail.edit); });
  if (window.NV && !html.classList.contains('t-wait')) { started = true; init(window.NV.edit); }
})();
