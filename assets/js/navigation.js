/*! navigation: sticky header, desktop mega menus, mobile drawer. */
(function () {
  'use strict';
  var d = document, html = d.documentElement;
  var hd = d.querySelector('.hd'), fab = d.querySelector('.fab');
  function $$(s, c) { return Array.prototype.slice.call((c || d).querySelectorAll(s)); }

  /* sticky header state */
  var ticking = false;
  function onScroll() {
    var y = window.scrollY || 0;
    if (hd) hd.classList.toggle('hd-solid', y > 40);
    if (fab) fab.classList.toggle('on', y > 420);
    ticking = false;
  }
  addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* desktop menus */
  var toggles = $$('.nav-t');
  function panelOf(btn) { return d.getElementById(btn.getAttribute('aria-controls')); }
  function closeAll(except) {
    toggles.forEach(function (b) { if (b !== except) { b.setAttribute('aria-expanded', 'false'); var p = panelOf(b); if (p) p.hidden = true; } });
  }
  function open(btn, focusFirst) {
    closeAll(btn);
    var p = panelOf(btn); if (!p) return;
    btn.setAttribute('aria-expanded', 'true'); p.hidden = false;
    if (!p.__media && window.NV) { p.__media = 1; window.NV.renderMedia(p, null, true); }
    if (focusFirst) { var a = p.querySelector('a'); if (a) a.focus(); }
  }
  toggles.forEach(function (btn) {
    var li = btn.parentNode, timer;
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (btn.getAttribute('aria-expanded') === 'true') closeAll(); else open(btn);
    });
    btn.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); open(btn, true); }
    });
    if (matchMedia('(hover:hover) and (pointer:fine)').matches) {
      li.addEventListener('mouseenter', function () { clearTimeout(timer); timer = setTimeout(function () { open(btn); }, 90); });
      li.addEventListener('mouseleave', function () { clearTimeout(timer); timer = setTimeout(function () { if (btn.getAttribute('aria-expanded') === 'true') { btn.setAttribute('aria-expanded', 'false'); var p = panelOf(btn); if (p) p.hidden = true; } }, 220); });
    }
    var panel = panelOf(btn);
    if (panel) {
      panel.addEventListener('keydown', function (e) {
        var links = $$('a', panel), i = links.indexOf(d.activeElement);
        if (e.key === 'Escape') { closeAll(); btn.focus(); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); (links[i + 1] || links[0]).focus(); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); (links[i - 1] || links[links.length - 1]).focus(); }
        else if (e.key === 'Home') { e.preventDefault(); links[0].focus(); }
        else if (e.key === 'End') { e.preventDefault(); links[links.length - 1].focus(); }
      });
      panel.addEventListener('focusout', function (e) { if (!li.contains(e.relatedTarget)) { btn.setAttribute('aria-expanded', 'false'); panel.hidden = true; } });
    }
  });
  d.addEventListener('click', function (e) { if (!e.target.closest('.nav')) closeAll(); });
  d.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeAll(); });

  /* mobile drawer */
  var drawer = d.getElementById('drawer'), burger = d.querySelector('.burger'), lastFocus = null, scrollY = 0;
  function focusables() { return $$('a[href],button:not([disabled])', drawer).filter(function (el) { return el.offsetParent !== null; }); }
  function openDrawer() {
    lastFocus = d.activeElement; scrollY = window.scrollY;
    drawer.hidden = false; burger.setAttribute('aria-expanded', 'true');
    html.classList.add('no-scroll');
    d.body.style.position = 'fixed'; d.body.style.top = -scrollY + 'px'; d.body.style.width = '100%';
    var f = drawer.querySelector('[data-close]:not(.dr-scrim)'); if (f) f.focus();
  }
  function closeDrawer(skipRestore) {
    if (drawer.hidden) return;
    drawer.hidden = true; burger.setAttribute('aria-expanded', 'false');
    html.classList.remove('no-scroll');
    d.body.style.position = ''; d.body.style.top = ''; d.body.style.width = '';
    window.scrollTo(0, scrollY);
    if (!skipRestore && lastFocus) lastFocus.focus();
  }
  if (drawer && burger) {
    burger.addEventListener('click', openDrawer);
    $$('[data-close]', drawer).forEach(function (b) { b.addEventListener('click', function () { closeDrawer(); }); });
    drawer.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeDrawer(); return; }
      if (e.key !== 'Tab') return;
      var f = focusables(); if (!f.length) return;
      if (e.shiftKey && d.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && d.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    $$('.dr-t', drawer).forEach(function (t) {
      t.addEventListener('click', function () {
        var sub = d.getElementById(t.getAttribute('aria-controls')), openNow = t.getAttribute('aria-expanded') !== 'true';
        $$('.dr-t', drawer).forEach(function (o) { if (o !== t) { o.setAttribute('aria-expanded', 'false'); var s = d.getElementById(o.getAttribute('aria-controls')); if (s) s.hidden = true; } });
        t.setAttribute('aria-expanded', String(openNow)); if (sub) sub.hidden = !openNow;
      });
    });
    drawer.addEventListener('click', function (e) {
      var a = e.target.closest('a[href]');
      if (a) closeDrawer(true);
    });
    addEventListener('resize', function () { if (window.innerWidth >= 1180) closeDrawer(true); });
  }
})();
