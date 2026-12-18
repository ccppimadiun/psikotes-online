// Server uji lokal: menjalankan apps-script/*.gs di Node dengan tiruan layanan Google (Sheets, Cache, Lock, dll.)
// dan menyajikan folder web/. Data disimpan di uji-lokal/data.json.
// Jalankan: node uji-lokal/server.js  → buka http://localhost:8787 (taruna) dan /admin.html (psikolog)
const http = require('http');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const AKAR = path.join(__dirname, '..');
const BERKAS_DATA = process.env.DATA_UJI || path.join(__dirname, 'data.json');
const PORT = Number(process.env.PORT || 8787);

// ---------- Tiruan Spreadsheet ----------
function noop() { return new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : noop()), apply: () => noop() }); }
function lunak(obj) { // metode yang tidak ditiru (format, warna, dsb.) menjadi no-op berantai
  return new Proxy(obj, { get: (t, k) => (k in t ? t[k] : (typeof k === 'string' ? () => lunak(t) : undefined)) });
}
const toDisp = v => (v instanceof Date ? v.toISOString() : v === null || v === undefined ? '' : String(v));

class Lembar {
  constructor(nama, data) { this.nama = nama; this.data = data || []; }
  lebar() { return this.data.reduce((m, r) => Math.max(m, r.length), 0); }
  getName() { return this.nama; }
  setName(n) { this.nama = n; return this; }
  getLastRow() { let n = this.data.length; while (n > 0 && this.data[n - 1].every(x => x === '' || x === null)) n--; return n; }
  getLastColumn() { return this.lebar(); }
  getMaxRows() { return Math.max(1000, this.data.length); }
  sel(r, c) { const b = this.data[r - 1]; return b && b[c - 1] !== undefined ? b[c - 1] : ''; }
  tulis(r, c, v) { while (this.data.length < r) this.data.push([]); const b = this.data[r - 1]; while (b.length < c) b.push(''); b[c - 1] = v; }
  getDataRange() { return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.lebar())); }
  getRange(r, c, nr, nc) {
    if (typeof r === 'string') {
      const m = r.match(/^([A-Z]+):([A-Z]+)$/);
      const kol = s => s.split('').reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
      return this.getRange(1, kol(m[1]), Math.max(1, this.getLastRow()), kol(m[2]) - kol(m[1]) + 1);
    }
    return new Rentang(this, r, c, nr || 1, nc || 1);
  }
  appendRow(v) { this.data.splice(this.getLastRow(), 0, v.slice()); simpanData(); return this; }
  deleteRow(r) { this.data.splice(r - 1, 1); simpanData(); return this; }
}
Lembar.prototype = Object.assign(Lembar.prototype, {});
class Rentang {
  constructor(sh, r, c, nr, nc) { Object.assign(this, { sh, r, c, nr, nc }); }
  getRow() { return this.r; }
  getValues() { const o = []; for (let i = 0; i < this.nr; i++) { const b = []; for (let j = 0; j < this.nc; j++) b.push(this.sh.sel(this.r + i, this.c + j)); o.push(b); } return o; }
  getDisplayValues() { return this.getValues().map(b => b.map(toDisp)); }
  getValue() { return this.sh.sel(this.r, this.c); }
  setValues(v) { v.forEach((b, i) => b.forEach((x, j) => this.sh.tulis(this.r + i, this.c + j, x))); simpanData(); return lunak(this); }
  setValue(x) { this.sh.tulis(this.r, this.c, x); simpanData(); return lunak(this); }
  createTextFinder(t) {
    const rg = this;
    let utuh = false;
    const f = {
      matchEntireCell(b) { utuh = b; return f; },
      findNext() {
        const v = rg.getValues();
        for (let i = 0; i < v.length; i++) for (let j = 0; j < v[i].length; j++) {
          const s = toDisp(v[i][j]);
          if (utuh ? s === t : s.indexOf(t) >= 0) return new Rentang(rg.sh, rg.r + i, rg.c + j, 1, 1);
        }
        return null;
      },
    };
    return f;
  }
}
function lembarLunak(sh) { return lunak(sh); }
function rentangLunak(r) { return lunak(r); }
// bungkus agar metode format menjadi no-op
const _getRange = Lembar.prototype.getRange;
Lembar.prototype.getRange = function () { return rentangLunak(_getRange.apply(this, arguments)); };

class Buku {
  constructor(id, nama, lembar) { this.id = id; this.nama = nama; this.lembar = lembar || []; }
  getSheetByName(n) { const s = this.lembar.find(x => x.nama === n); return s ? lembarLunak(s) : null; }
  insertSheet(n) { const s = new Lembar(n, []); this.lembar.push(s); simpanData(); return lembarLunak(s); }
  getSheets() { return this.lembar.map(lembarLunak); }
  deleteSheet(s) { this.lembar = this.lembar.filter(x => x.nama !== s.getName()); }
  getUrl() { return 'https://docs.google.com/spreadsheets/d/' + this.id + '/edit'; }
  getId() { return this.id; }
}

// ---------- Data ----------
let DATA;
function muatData() {
  if (fs.existsSync(BERKAS_DATA)) {
    const j = JSON.parse(fs.readFileSync(BERKAS_DATA, 'utf8'), (k, v) => (v && v.$d ? new Date(v.$d) : v));
    DATA = { buku: {}, props: j.props || {} };
    Object.keys(j.buku).forEach(id => { const b = j.buku[id]; DATA.buku[id] = new Buku(id, b.nama, b.lembar.map(l => new Lembar(l.nama, l.data))); });
  } else {
    DATA = { buku: { UTAMA: new Buku('UTAMA', 'Psikotes', []) }, props: {} };
  }
}
let tundaSimpan = null;
function simpanData() {
  clearTimeout(tundaSimpan);
  tundaSimpan = setTimeout(() => {
    const ganti = (k, v) => v;
    const salin = { props: DATA.props, buku: {} };
    Object.keys(DATA.buku).forEach(id => {
      const b = DATA.buku[id];
      salin.buku[id] = { nama: b.nama, lembar: b.lembar.map(l => ({ nama: l.nama, data: l.data.map(r => r.map(x => (x instanceof Date ? { $d: x.toISOString() } : x))) })) };
    });
    fs.writeFileSync(BERKAS_DATA, JSON.stringify(salin, ganti));
  }, 200);
}

// ---------- Tiruan layanan Google ----------
const cache = new Map();
const tandaByte = buf => Array.from(buf).map(b => (b > 127 ? b - 256 : b));
const keBuffer = x => (typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x.map(b => b & 255)));
const g = {
  console: console,
  SpreadsheetApp: {
    getActiveSpreadsheet: () => DATA.buku.UTAMA,
    openById: id => { if (!DATA.buku[id]) throw new Error('Spreadsheet ' + id + ' tidak ada'); return DATA.buku[id]; },
    create: nama => { const id = 'B' + Date.now(); DATA.buku[id] = new Buku(id, nama, [new Lembar('Sheet1', [])]); simpanData(); return DATA.buku[id]; },
    newDataValidation: () => noop(),
  },
  CacheService: { getScriptCache: () => ({
    get: k => { const x = cache.get(k); return x && x.s > Date.now() ? x.v : null; },
    put: (k, v, d) => { if (String(v).length > 100000) throw new Error('Nilai cache terlalu besar: ' + k); cache.set(k, { v: String(v), s: Date.now() + (d || 600) * 1000 }); },
    getAll: ks => { const o = {}; ks.forEach(k => { const x = cache.get(k); if (x && x.s > Date.now()) o[k] = x.v; }); return o; },
    putAll: (o, d) => Object.keys(o).forEach(k => cache.set(k, { v: o[k], s: Date.now() + (d || 600) * 1000 })),
    remove: k => cache.delete(k),
  }) },
  PropertiesService: { getScriptProperties: () => ({
    getProperty: k => (DATA.props[k] === undefined ? null : DATA.props[k]),
    setProperty: (k, v) => { DATA.props[k] = String(v); simpanData(); },
  }) },
  MailApp: {
    getRemainingDailyQuota: () => (DATA.props.UJI_KUOTA_EMAIL !== undefined ? Number(DATA.props.UJI_KUOTA_EMAIL) : 100) - g.__surel.length,
    sendEmail: o => { if (/gagal/.test(o.to)) throw new Error('Invalid email: ' + o.to); g.__surel.push(o); },
  },
  __surel: [],
  Session: { getEffectiveUser: () => ({ getEmail: () => 'pengirim@contoh.ac.id' }) },
  LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ isi: s, setMimeType() { return this; } }) },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
    getUuid: () => crypto.randomUUID(),
    sleep: () => {},
    formatDate: (d, tz, f) => {
      const x = new Date(d.getTime() + 7 * 3600000), p = n => String(n).padStart(2, '0');
      return f.replace('yyyy', x.getUTCFullYear()).replace('yy', String(x.getUTCFullYear()).slice(2)).replace('MM', p(x.getUTCMonth() + 1))
        .replace('dd', p(x.getUTCDate())).replace('HH', p(x.getUTCHours())).replace('mm', p(x.getUTCMinutes()));
    },
    computeDigest: (alg, s) => tandaByte(crypto.createHash('sha256').update(s, 'utf8').digest()),
    computeHmacSha256Signature: (v, k) => tandaByte(crypto.createHmac('sha256', k).update(keBuffer(v)).digest()),
    base64EncodeWebSafe: x => keBuffer(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
    base64DecodeWebSafe: s => tandaByte(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')),
    newBlob: b => ({ getDataAsString: () => keBuffer(b).toString('utf8') }),
    base64Decode: s => tandaByte(Buffer.from(s, 'base64')),
  },
};
g.SpreadsheetApp.getActiveSpreadsheet = () => DATA.buku.UTAMA;

muatData();
const konteks = vm.createContext(g);
const kode = fs.readdirSync(path.join(AKAR, 'apps-script')).filter(f => f.endsWith('.gs')).map(f => fs.readFileSync(path.join(AKAR, 'apps-script', f), 'utf8')).join('\n');
vm.runInContext(kode, konteks, { filename: 'apps-script.js' });

// Pemasangan awal + Database Taruna contoh (data fiktif).
if (!DATA.buku.UTAMA.getSheetByName('Tes')) {
  vm.runInContext('setup()', konteks);
  // Tes contoh (demo) hanya untuk simulator: tidak ada di bank produksi.
  konteks.__demo = require('./demo.js')();
  vm.runInContext("['Tes', 'Subtes', 'Soal'].forEach(n => __demo[n].forEach(o => tulisBaris_(n, o))); setProp_('VERSI_BANK', String(Date.now()));", konteks);
  const db = DATA.buku.UTAMA.insertSheet('Database Taruna');
  const prodi = ['D3 Teknologi Mekanika Perkeretaapian', 'D3 Teknologi Listrik Perkeretaapian', 'D4 Teknologi Rekayasa Perkeretaapian'];
  const nama = ['Adi Pratama', 'Bunga Lestari', 'Citra Ayu', 'Dimas Saputra', 'Eka Wulandari', 'Fajar Nugroho', 'Gita Permata', 'Hendra Wijaya', 'Indah Sari', 'Joko Susilo', 'Kartika Dewi', 'Lukman Hakim'];
  const baris = [['NIT', 'Nama', 'Angkatan', 'Program Studi', 'Kelas', 'Status', 'JK', 'Tempat dan Tanggal Lahir', 'Email', 'Email Orang Tua']];
  nama.forEach((n, i) => baris.push(['24' + String(1001 + i), n, i < 6 ? '2026' : '2025', prodi[i % 3], 'Kelas ' + 'ABC'[i % 3], 'Aktif', i % 2 ? 'P' : 'L', 'MADIUN ' + (10 + i) + ' JANUARI ' + (i < 6 ? 2007 : 2006),
    i === 11 ? '' : n.toLowerCase().replace(/ /g, '.') + '@taruna.contoh.ac.id', 'ortu' + i + '@contoh.com']));
  db.getRange(1, 1, baris.length, baris[0].length).setValues(baris);
  DATA.props.GAMBAR_URL_DASAR = 'http://localhost:' + PORT + '/gambar-soal/';
  console.log('Data contoh dibuat. Akun psikolog: ADMIN / 123456. Taruna contoh: NIT 241001–241012.');
}

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.split('?')[0] === '/api') {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      konteks.__e = { postData: { contents: body } };
      const out = vm.runInContext('doPost(__e)', konteks);
      const lambat = Number(process.env.LAMBAT || 0);
      setTimeout(() => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(out.isi); }, lambat);
    });
    return;
  }
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  // Gambar soal hasil konverter (bank-soal/gambar, di luar repositori) untuk uji lokal.
  if (p.indexOf('/gambar-soal/') === 0) {
    const dir = path.join(AKAR, 'bank-soal', 'gambar');
    const g = path.join(dir, path.basename(p));
    if (!fs.existsSync(g)) { res.writeHead(404); return res.end('Tidak ditemukan'); }
    res.writeHead(200, { 'Content-Type': 'image/png' });
    return fs.createReadStream(g).pipe(res);
  }
  const f = path.join(AKAR, 'web', path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
  if (!f.startsWith(path.join(AKAR, 'web')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Tidak ditemukan'); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('Uji lokal: http://localhost:' + PORT + '  (psikolog: /admin.html)'));

module.exports = { konteks, DATA };
