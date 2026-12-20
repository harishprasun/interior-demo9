/*! vault: password-based protection for the publishing key (Web Crypto, no libraries).
 * PBKDF2-SHA256 (310,000 rounds) turns a password into 512 bits:
 *   bits 0-255   -> SHA-256 -> "verifier" (proves the password without storing it)
 *   bits 256-511 -> AES-256-GCM key that encrypts the GitHub publishing token.
 * Only the salt, verifier and ciphertext are stored in the public JSON files.
 */
(function () {
  'use strict';
  var enc = new TextEncoder(), dec = new TextDecoder();
  function b64(buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function unb64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function rand(n) { return crypto.getRandomValues(new Uint8Array(n)); }
  async function derive(password, salt, iter) {
    var base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    var bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: iter }, base, 512));
    var verifier = b64(await crypto.subtle.digest('SHA-256', bits.slice(0, 32)));
    var key = await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);
    return { verifier: verifier, key: key };
  }
  function same(a, b) { if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
  async function make(password, secret) {
    var salt = rand(16), iter = 310000, dk = await derive(password, salt, iter), out = { v: 1, salt: b64(salt), iter: iter, verifier: dk.verifier };
    if (secret) { var iv = rand(12); out.iv = b64(iv); out.ct = b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, dk.key, enc.encode(secret))); }
    return out;
  }
  async function unlock(auth, password) {
    if (!auth || !auth.salt || !auth.verifier) return { ok: false };
    var iter = Math.min(Math.max(parseInt(auth.iter, 10) || 310000, 100000), 2000000);
    var dk = await derive(password, unb64(auth.salt), iter);
    if (!same(dk.verifier, auth.verifier)) return { ok: false };
    var secret = '';
    if (auth.iv && auth.ct) {
      try { secret = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(auth.iv) }, dk.key, unb64(auth.ct))); } catch (e) { return { ok: false }; }
    }
    return { ok: true, secret: secret };
  }
  /* slow down repeated wrong passwords on this device */
  function throttle(id) {
    var k = 'nv.fail.' + id, s = {};
    try { s = JSON.parse(localStorage.getItem(k) || '{}'); } catch (e) {}
    var wait = s.until && s.until > Date.now() ? Math.ceil((s.until - Date.now()) / 1000) : 0;
    return {
      wait: wait,
      fail: function () { var n = (s.n || 0) + 1; s = { n: n, until: n >= 3 ? Date.now() + Math.min(900, Math.pow(2, n - 2) * 15) * 1000 : 0 }; localStorage.setItem(k, JSON.stringify(s)); },
      reset: function () { localStorage.removeItem(k); }
    };
  }
  function strong(pw) { return typeof pw === 'string' && pw.length >= 10 && /[a-z]/i.test(pw) && /\d/.test(pw); }
  function genPassword() {
    var abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789', r = rand(14), s = '';
    for (var i = 0; i < r.length; i++) s += abc[r[i] % abc.length];
    return s.slice(0, 4) + '-' + s.slice(4, 9) + '-' + s.slice(9) + '7';
  }
  window.Vault = { make: make, unlock: unlock, throttle: throttle, strong: strong, genPassword: genPassword, b64: b64 };
})();
