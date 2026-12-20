/*! gallery: category filters and an accessible lightbox (no third-party libraries). */
(function () {
  'use strict';
  var d = document;
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }

  /* filters: a .chips group filters the next list with data-cat items in the same section */
  $$('.chips').forEach(function (group) {
    var scope = group.closest('section') || d;
    group.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      $$('.chip', group).forEach(function (c) { c.setAttribute('aria-pressed', String(c === b)); });
      var f = b.getAttribute('data-filter');
      $$('[data-cat]', scope).forEach(function (it) { it.hidden = !(f === 'all' || it.getAttribute('data-cat') === f); });
    });
  });

  /* lightbox */
  var lb = d.getElementById('lb'); if (!lb) return;
  var box = lb.querySelector('.lb-img'), cap = lb.querySelector('.lb-c'), list = [], idx = 0, opener = null, sy = 0;
  function show(i) {
    idx = (i + list.length) % list.length;
    var btn = list[idx], m = btn.querySelector('.m');
    var src = (m && m.__full) || '', alt = (m && m.__alt) || '';
    box.textContent = '';
    if (!src || !window.__G) return;
    var img = d.createElement('img'); img.src = src; img.alt = alt; img.draggable = false; img.decoding = 'async';
    box.appendChild(img); cap.textContent = alt + '  ·  ' + (idx + 1) + ' / ' + list.length;
  }
  function open(btn) {
    var gal = btn.closest('[data-gallery]');
    list = $$('.gal-b', gal).filter(function (b) { return !b.closest('[hidden]'); });
    opener = btn; lb.hidden = false; sy = window.scrollY;
    d.documentElement.classList.add('no-scroll');
    show(list.indexOf(btn)); lb.querySelector('.lb-x').focus();
  }
  function close() {
    lb.hidden = true; box.textContent = ''; d.documentElement.classList.remove('no-scroll');
    if (opener) opener.focus();
  }
  d.addEventListener('click', function (e) {
    var b = e.target.closest('.gal-b'); if (b && !d.documentElement.classList.contains('is-edit')) { e.preventDefault(); open(b); }
  });
  lb.querySelector('.lb-x').addEventListener('click', close);
  lb.querySelector('.lb-p').addEventListener('click', function () { show(idx - 1); });
  lb.querySelector('.lb-n').addEventListener('click', function () { show(idx + 1); });
  lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
  lb.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') show(idx - 1);
    else if (e.key === 'ArrowRight') show(idx + 1);
    else if (e.key === 'Tab') {
      var f = Array.prototype.slice.call(lb.querySelectorAll('button')), i = f.indexOf(d.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  var x0 = null;
  lb.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', function (e) {
    if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
  });
})();
