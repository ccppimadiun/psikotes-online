// Pemanggil API Apps Script. Content-Type text/plain agar tidak memicu preflight CORS.
const Api = {
  async panggil(aksi, data, opsi) {
    opsi = opsi || {};
    const body = JSON.stringify(Object.assign({ aksi: aksi }, data || {}));
    let sisa = opsi.ulang === undefined ? 2 : opsi.ulang;
    for (;;) {
      try {
        const r = await fetch(KONFIG.API_URL, {
          method: 'POST', body: body, redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        });
        if (!r.ok) throw new Error('Server menjawab ' + r.status);
        const j = await r.json();
        if (!j.ok) { const e = new Error(j.galat || 'Terjadi kesalahan.'); e.server = true; throw e; }
        return j.data;
      } catch (e) {
        if (e.server || sisa-- <= 0) {
          if (!e.server) e.message = 'Koneksi ke server gagal. Periksa internet Anda lalu coba lagi.';
          throw e;
        }
        await tidur(1500);
      }
    }
  },
};

function tidur(ms) { return new Promise(r => setTimeout(r, ms)); }
function $(s, el) { return (el || document).querySelector(s); }
function $$(s, el) { return Array.from((el || document).querySelectorAll(s)); }
function esc(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function el(tag, atr, isi) {
  const e = document.createElement(tag);
  Object.keys(atr || {}).forEach(k => {
    if (k === 'class') e.className = atr[k];
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), atr[k]);
    else if (atr[k] !== false && atr[k] !== null && atr[k] !== undefined) e.setAttribute(k, atr[k]);
  });
  (Array.isArray(isi) ? isi : isi === undefined ? [] : [isi]).forEach(c => {
    if (c === null || c === undefined || c === false) return;
    e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  });
  return e;
}
function formatDurasi(detik) {
  detik = Math.max(0, Math.round(detik));
  const m = Math.floor(detik / 60), s = detik % 60;
  return m + ':' + String(s).padStart(2, '0');
}
function formatMenit(detik) {
  if (!detik) return 'Tanpa batas waktu';
  const m = Math.round(detik / 60 * 10) / 10;
  return String(m).replace('.', ',') + ' menit';
}
function formatWaktu(ms) {
  if (!ms) return '-';
  return new Date(ms).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
function pasangKop() {
  $$('[data-instansi]').forEach(x => { x.textContent = KONFIG.INSTANSI; });
  $$('[data-unit]').forEach(x => { x.textContent = KONFIG.UNIT; });
  $$('[data-aplikasi]').forEach(x => { x.textContent = KONFIG.NAMA_APLIKASI; });
  $$('img[data-logo]').forEach(x => { x.src = KONFIG.LOGO; x.onerror = () => { x.style.display = 'none'; }; });
}

// Dialog sederhana: Dialog.tampil({judul, isi, tombol:[{teks, kelas, nilai}]}) -> Promise<nilai>
const Dialog = {
  tampil(o) {
    return new Promise(selesai => {
      const lapis = el('div', { class: 'lapis-dialog', role: 'dialog', 'aria-modal': 'true' });
      const kotak = el('div', { class: 'dialog' + (o.kelas ? ' ' + o.kelas : '') });
      if (o.judul) kotak.appendChild(el('h3', {}, o.judul));
      const isi = el('div', { class: 'dialog-isi' });
      if (typeof o.isi === 'string') isi.innerHTML = o.isi; else if (o.isi) isi.appendChild(o.isi);
      kotak.appendChild(isi);
      const bar = el('div', { class: 'dialog-tombol' });
      (o.tombol || [{ teks: 'Tutup', kelas: 'utama', nilai: true }]).forEach(t => {
        bar.appendChild(el('button', { class: 'tombol ' + (t.kelas || 'garis'), onclick: () => { lapis.remove(); selesai(t.nilai); } }, t.teks));
      });
      kotak.appendChild(bar);
      lapis.appendChild(kotak);
      document.body.appendChild(lapis);
      const f = bar.querySelector('.utama') || bar.querySelector('button');
      if (f) f.focus();
    });
  },
  pesan(judul, isi) { return Dialog.tampil({ judul: judul, isi: isi }); },
  tanya(judul, isi, ya, tidak, bahaya) {
    return Dialog.tampil({ judul: judul, isi: isi, tombol: [
      { teks: tidak || 'Batal', kelas: 'garis', nilai: false },
      { teks: ya || 'Ya', kelas: bahaya ? 'bahaya' : 'utama', nilai: true }] });
  },
};

function toast(teks, jenis) {
  let w = $('#wadah-toast');
  if (!w) { w = el('div', { id: 'wadah-toast' }); document.body.appendChild(w); }
  const t = el('div', { class: 'toast ' + (jenis || '') }, teks);
  w.appendChild(t);
  setTimeout(() => t.classList.add('hilang'), 3200);
  setTimeout(() => t.remove(), 3800);
}

function memuat(aktif, teks) {
  let m = $('#memuat');
  if (!m) {
    m = el('div', { id: 'memuat' }, [el('div', { class: 'pemutar' }), el('div', { class: 'memuat-teks' })]);
    document.body.appendChild(m);
  }
  $('.memuat-teks', m).textContent = teks || 'Memuat…';
  m.classList.toggle('tampil', !!aktif);
}
