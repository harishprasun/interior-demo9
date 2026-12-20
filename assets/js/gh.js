/*! gh: minimal GitHub REST client used for publishing from the browser.
 * The client refuses to write outside the paths it is given (customer: their own JSON file and media folder).
 */
(function () {
  'use strict';
  function b64utf8(str) { var bytes = new TextEncoder().encode(str), s = ''; for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
  function fromB64utf8(b) { var bin = atob(b.replace(/\s/g, '')), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new TextDecoder().decode(a); }
  function blobB64(blob) { return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(String(r.result).split(',')[1]); }; r.onerror = rej; r.readAsDataURL(blob); }); }
  var SAFE = /^[\w.-]+$/;
  function Client(o) {
    if (!o || !SAFE.test(o.owner || '') || !SAFE.test(o.name || '') || !o.token) throw new Error('Publishing is not set up');
    this.o = o; this.branch = SAFE.test(o.branch || '') ? o.branch : 'main'; this.allow = o.allow || null;
  }
  Client.prototype.check = function (path) {
    if (!/^[\w./-]+$/.test(path) || path.indexOf('..') > -1) throw new Error('Bad path');
    if (this.allow && !this.allow.some(function (re) { return re.test(path); })) throw new Error('Not allowed to write ' + path);
  };
  Client.prototype.req = function (method, path, body) {
    var url = 'https://api.github.com/repos/' + this.o.owner + '/' + this.o.name + '/contents/' + path + (method === 'GET' ? '?ref=' + encodeURIComponent(this.branch) + '&t=' + Date.now() : '');
    return fetch(url, { method: method, headers: { Authorization: 'Bearer ' + this.o.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok && !(method === 'GET' && r.status === 404)) { var e = new Error((j && j.message) || ('GitHub error ' + r.status)); e.status = r.status; throw e; } return r.status === 404 ? null : j; }); });
  };
  Client.prototype.getJson = function (path) {
    return this.req('GET', path).then(function (j) { if (!j) return null; return { sha: j.sha, data: JSON.parse(fromB64utf8(j.content || '')) }; });
  };
  Client.prototype.putJson = function (path, data, message, sha) {
    this.check(path);
    var body = { message: message, content: b64utf8(JSON.stringify(data, null, 1)), branch: this.branch }; if (sha) body.sha = sha;
    return this.req('PUT', path, body);
  };
  Client.prototype.putBlob = function (path, blob, message) {
    this.check(path); var self = this;
    return blobB64(blob).then(function (b) { return self.req('PUT', path, { message: message, content: b, branch: self.branch }); });
  };
  Client.prototype.list = function (path) { return this.req('GET', path).then(function (j) { return Array.isArray(j) ? j : []; }); };
  Client.prototype.del = function (path, sha, message) { this.check(path); return this.req('DELETE', path, { message: message, sha: sha, branch: this.branch }); };
  window.GH = { Client: Client, b64utf8: b64utf8 };
})();
