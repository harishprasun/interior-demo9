/*! xlsx-lite: reads the first worksheet of an .xlsx file (or a .csv) in the browser.
 * Uses the browser's built-in DecompressionStream; no libraries, nothing is uploaded.
 */
(function () {
  'use strict';
  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  async function inflate(data) {
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([data]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function unzip(buf) {
    var b = new Uint8Array(buf), eocd = -1;
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('This is not a valid .xlsx file.');
    var n = u16(b, eocd + 10), off = u32(b, eocd + 16), files = {}, dec = new TextDecoder();
    for (var k = 0; k < n; k++) {
      if (u32(b, off) !== 0x02014b50) throw new Error('Damaged .xlsx file.');
      var method = u16(b, off + 10), csize = u32(b, off + 20), nlen = u16(b, off + 28), xlen = u16(b, off + 30), clen = u16(b, off + 32), lho = u32(b, off + 42);
      var name = dec.decode(b.subarray(off + 46, off + 46 + nlen));
      files[name] = { method: method, csize: csize, lho: lho };
      off += 46 + nlen + xlen + clen;
    }
    return {
      names: Object.keys(files),
      read: async function (name) {
        var f = files[name]; if (!f) return null;
        var start = f.lho + 30 + u16(b, f.lho + 26) + u16(b, f.lho + 28), raw = b.subarray(start, start + f.csize);
        var out = f.method === 0 ? raw : f.method === 8 ? await inflate(raw) : null;
        if (!out) throw new Error('Unsupported compression in .xlsx.');
        return dec.decode(out);
      }
    };
  }
  function xml(s) { return new DOMParser().parseFromString(s, 'application/xml'); }
  function colIndex(ref) { var m = /^([A-Z]+)/.exec(ref || ''), n = 0; if (!m) return 0; for (var i = 0; i < m[1].length; i++) n = n * 26 + (m[1].charCodeAt(i) - 64); return n - 1; }
  function texts(node) { var t = node.getElementsByTagName('t'), s = ''; for (var i = 0; i < t.length; i++) s += t[i].textContent; return s; }
  async function readXlsx(buf) {
    var z = await unzip(buf);
    var shared = [], ss = await z.read('xl/sharedStrings.xml');
    if (ss) { var si = xml(ss).getElementsByTagName('si'); for (var i = 0; i < si.length; i++) shared.push(texts(si[i])); }
    var sheetPath = 'xl/worksheets/sheet1.xml';
    var wb = await z.read('xl/workbook.xml'), rels = await z.read('xl/_rels/workbook.xml.rels');
    if (wb && rels) {
      var first = xml(wb).getElementsByTagName('sheet')[0];
      if (first) {
        var rid = first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        var rs = xml(rels).getElementsByTagName('Relationship');
        for (var r = 0; r < rs.length; r++) if (rs[r].getAttribute('Id') === rid) { var t = rs[r].getAttribute('Target').replace(/^\//, ''); sheetPath = t.indexOf('xl/') === 0 ? t : 'xl/' + t; }
      }
    }
    var sheet = await z.read(sheetPath); if (!sheet) throw new Error('No worksheet found.');
    var rows = [], rowEls = xml(sheet).getElementsByTagName('row');
    for (var ri = 0; ri < rowEls.length; ri++) {
      var cells = rowEls[ri].getElementsByTagName('c'), row = [];
      for (var ci = 0; ci < cells.length; ci++) {
        var c = cells[ci], type = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], val = '';
        if (type === 's') val = shared[+(v && v.textContent)] || '';
        else if (type === 'inlineStr') val = texts(c);
        else if (type === 'b') val = v && v.textContent === '1' ? 'TRUE' : 'FALSE';
        else val = v ? v.textContent : '';
        row[colIndex(c.getAttribute('r'))] = String(val);
      }
      rows.push(row);
    }
    return rows;
  }
  function readCsv(text) {
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  /* returns array of objects keyed by the header row (lower-case, spaces -> _) */
  async function read(file) {
    var rows = /\.csv$/i.test(file.name) ? readCsv(await file.text()) : await readXlsx(await file.arrayBuffer());
    var head = (rows.shift() || []).map(function (h) { return String(h || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); });
    return rows.filter(function (r) { return r && r.some(function (x) { return String(x || '').trim(); }); }).map(function (r) {
      var o = {}; head.forEach(function (h, i) { if (h) o[h] = String(r[i] == null ? '' : r[i]).trim(); }); return o;
    });
  }
  window.XLSXLite = { read: read, readXlsx: readXlsx, readCsv: readCsv };
})();
