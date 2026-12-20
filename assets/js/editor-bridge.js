/*! editor-bridge: runs inside the admin preview (same origin only).
 * Makes every [data-k] text editable in place, every [data-m] image selectable,
 * and adds a small toolbar on each section (show/hide, undo, redo).
 */
(function () {
  'use strict';
  if (window.parent === window) return;
  var parentOrigin = location.origin;
  try { if (window.parent.location.origin !== location.origin) return; } catch (e) { return; }
  var d = document, P = window.parent;
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }
  function send(msg) { P.postMessage(msg, parentOrigin); }

  var css = d.createElement('link'); css.rel = 'stylesheet'; css.href = (window.NV ? window.NV.root : '') + 'assets/css/editor.css'; d.head.appendChild(css);

  function sectionOf(el) { var s = el.closest('[data-section]'); return s ? s.getAttribute('data-section') : 'global'; }
  function describe() {
    var secs = $$('[data-section]').map(function (s) {
      return {
        id: s.getAttribute('data-section'), label: s.getAttribute('data-label') || s.getAttribute('data-section'), hidden: !!s.hidden,
        text: $$('[data-k]', s).map(function (e) { return e.getAttribute('data-k'); }),
        media: $$('[data-m],[data-v]', s).map(function (e) { return e.getAttribute('data-m') || e.getAttribute('data-v'); }),
        links: $$('[data-kl],[data-video-key]', s).map(function (e) { return e.getAttribute('data-kl') || e.getAttribute('data-video-key'); })
      };
    });
    return { type: 'ready', page: window.NV && window.NV.page, title: d.title, sections: secs };
  }

  /* section toolbars */
  function toolbars() {
    $$('[data-section]').forEach(function (s) {
      if (s.querySelector(':scope > .ed-bar')) return;
      var bar = d.createElement('div'); bar.className = 'ed-bar'; bar.setAttribute('contenteditable', 'false');
      var name = d.createElement('span'); name.textContent = s.getAttribute('data-label') || 'Section';
      bar.appendChild(name);
      [['hide', s.hidden ? 'Show' : 'Hide'], ['undo', '↶ Undo'], ['redo', '↷ Redo']].forEach(function (b) {
        var btn = d.createElement('button'); btn.type = 'button'; btn.textContent = b[1]; btn.setAttribute('data-ed', b[0]);
        bar.appendChild(btn);
      });
      s.insertBefore(bar, s.firstChild);
    });
  }

  /* editing text */
  var active = null;
  function finish() {
    if (!active) return;
    var el = active; active = null;
    el.removeAttribute('contenteditable'); el.classList.remove('ed-on');
    send({ type: 'text', key: el.getAttribute('data-k'), section: sectionOf(el), html: el.innerHTML });
  }
  d.addEventListener('click', function (e) {
    var bar = e.target.closest('.ed-bar button');
    if (bar) {
      e.preventDefault(); e.stopPropagation();
      send({ type: 'section', action: bar.getAttribute('data-ed'), section: sectionOf(bar) }); return;
    }
    var a = e.target.closest('a'); if (a) e.preventDefault();
    if (e.target.closest('.reel-play,.chip,.gal-b,.tc-play,button.nav-t,.dr-t,summary')) { if (!e.target.closest('[data-k]')) e.preventDefault(); }
    var vbtn = e.target.closest('[data-video-key]');
    if (vbtn) { send({ type: 'select', kind: 'videolink', key: vbtn.getAttribute('data-video-key'), section: sectionOf(vbtn) }); return; }
    var k = e.target.closest('[data-k]');
    if (k) {
      if (active === k) return;
      finish();
      active = k; k.setAttribute('contenteditable', 'true'); k.classList.add('ed-on'); k.focus();
      var link = k.closest('[data-kl]');
      send({ type: 'select', kind: 'text', key: k.getAttribute('data-k'), section: sectionOf(k), text: k.textContent, link: link ? link.getAttribute('data-kl') : null, href: link ? link.getAttribute('href') : null });
      return;
    }
    finish();
    var m = e.target.closest('[data-m],[data-v],.reel-frame,.hero-media');
    if (m) {
      if (m.classList.contains('reel-frame')) { send({ type: 'select', kind: 'showreel', section: sectionOf(m) }); return; }
      if (m.classList.contains('hero-media')) m = m.querySelector('[data-v]');
      var isV = m.hasAttribute('data-v');
      send({ type: 'select', kind: isV ? 'video' : 'media', key: m.getAttribute(isV ? 'data-v' : 'data-m'), slot: isV ? 'video' : m.getAttribute('data-slot'), img: m.getAttribute('data-img'), alt: m.__alt || m.getAttribute('data-alt'), section: sectionOf(m) });
    }
  }, true);
  d.addEventListener('keydown', function (e) {
    if (!active) return;
    if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey && /^H\d|SPAN|B|A|SUMMARY|LI$/.test(active.tagName))) { e.preventDefault(); active.blur(); }
  });
  d.addEventListener('focusout', function (e) { if (active && e.target === active) finish(); });
  d.addEventListener('paste', function (e) {
    if (!active) return; e.preventDefault();
    var t = (e.clipboardData || window.clipboardData).getData('text/plain');
    d.execCommand('insertText', false, t);
  });
  d.addEventListener('submit', function (e) { e.preventDefault(); }, true);

  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || e.source !== P) return;
    var m = e.data || {};
    if (m.type === 'state' && window.NV) {
      if (active && !m.force) return; // don't overwrite while typing
      var st = window.NV.build(m.tenant);
      window.NV.apply(st);
      $$('.mega').forEach(function (p) { window.NV.renderMedia(p, st, true); });
      $$('.ed-bar').forEach(function (b) { b.remove(); }); toolbars();
      if (m.first) send(describe());
    } else if (m.type === 'scrollTo') {
      var s = d.querySelector('[data-section="' + String(m.section).replace(/"/g, '') + '"]'); if (s) s.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  send({ type: 'hello' });
})();
