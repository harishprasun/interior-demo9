/*! guard: licence and copy-protection layer.
 * - Domain lock: the design renders only on approved hosts (site-config security.allowedHosts
 *   plus each customer's own hosts). A mirrored / "Save as" copy loses its photos and blurs.
 * - Blocks right-click, drag, long-press save, text selection outside forms, print and the
 *   common save / view-source / developer-tool shortcuts.
 * These are deterrents. No website can stop a determined person from copying what a browser shows.
 */
(function () {
  'use strict';
  var C = window.SITE_CONFIG || {}, S = C.security || {}, d = document, h = d.documentElement;
  var edit = /[?&]edit=1/.test(location.search);

  function match(host, list) {
    return (list || []).some(function (a) {
      a = String(a || '').toLowerCase().trim();
      if (!a) return false;
      if (a.indexOf('*.') === 0) return host === a.slice(2) || host.slice(-(a.length - 1)) === a.slice(1);
      return host === a;
    });
  }
  function ok(extra) {
    if (!S.domainLock) return true;
    if (location.protocol === 'file:') return !!S.allowFile;
    var host = location.hostname.toLowerCase();
    return match(host, S.allowedHosts) || match(host, extra);
  }
  function sig(host) { var x = 7; for (var i = 0; i < host.length; i++) x = (x * 31 + host.charCodeAt(i)) >>> 0; return x.toString(36); }

  // framing: only our own admin may frame the site
  var framed = false;
  try { framed = window.top !== window.self && window.top.location.origin !== location.origin; } catch (e) { framed = true; }

  window.__guard = {
    check: function (extraHosts) {
      var pass = ok(extraHosts) && !framed;
      if (pass) window.__G = sig(location.hostname || 'file');
      else { delete window.__G; h.classList.add('lk'); }
      return pass;
    },
    sig: sig
  };
  window.__guard.check();

  if (edit) return; // the editor needs right-click, selection and shortcuts

  function isField(t) { return t && t.closest && t.closest('input,textarea,select,[contenteditable="true"]'); }
  if (S.blockContextMenu !== false) {
    d.addEventListener('contextmenu', function (e) { if (!isField(e.target)) e.preventDefault(); });
  }
  d.addEventListener('dragstart', function (e) { if (e.target && (e.target.tagName === 'IMG' || e.target.tagName === 'VIDEO' || (e.target.closest && e.target.closest('.m')))) e.preventDefault(); });
  d.addEventListener('selectstart', function (e) { if (!isField(e.target)) e.preventDefault(); });
  d.addEventListener('copy', function (e) { if (!isField(e.target)) { e.preventDefault(); } });
  if (S.blockShortcuts !== false) {
    d.addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (k === 'f12' || (mod && (k === 's' || k === 'u' || k === 'p')) || (mod && e.shiftKey && (k === 'i' || k === 'j' || k === 'c')) || (e.metaKey && e.altKey && (k === 'i' || k === 'j' || k === 'u'))) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
  }
  // blur media while desktop developer tools are docked open (heuristic)
  if (matchMedia('(pointer:fine)').matches) {
    var check = function () {
      var open = (window.outerWidth - window.innerWidth > 220) || (window.outerHeight - window.innerHeight > 260);
      h.classList.toggle('dt', open);
    };
    addEventListener('resize', check); setTimeout(check, 800);
  }
  try { console.log('%c' + (S.licenseText || 'This design is licensed.'), 'font:600 14px sans-serif;color:#b88a3e'); } catch (e) {}
})();
