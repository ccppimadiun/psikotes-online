// Psikogram & riwayat taruna: impor laporan seleksi penerimaan (Excel), pengisian psikogram dari hasil
// asesmen online, perbandingan per taruna dari waktu ke waktu, dan rekap per angkatan/sumber.
// Berkas Excel dibaca di peramban (SheetJS); yang dikirim ke server hanya angka psikogram per NIT.
const Psikogram = (function () {
  const WARNA = ['#0b3d6e', '#e8891d', '#1f8a4c', '#8e44ad', '#c62f2f', '#16a2b8'];
  let sheetjs = null;
  function muatSheetJs() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (sheetjs) return sheetjs;
    sheetjs = new Promise((ok, gagal) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
      s.onload = () => ok(window.XLSX);
      s.onerror = () => { sheetjs = null; gagal(new Error('Pustaka pembaca Excel gagal dimuat. Periksa koneksi internet.')); };
      document.head.appendChild(s);
    });
    return sheetjs;
  }
  const api = (a, d, t) => Dasbor.api(a, d, t);
  const norm = s => String(s === null || s === undefined ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const nitBersih = v => String(v === null || v === undefined ? '' : v).replace(/\.0+$/, '').replace(/\s/g, '');
  const tgl = ms => ms ? new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';

  // ================= TAMPILAN UTAMA =================
  async function tampil(v) {
    v.innerHTML = '';
    const berkas = el('input', { type: 'file', accept: '.xlsx,.xls', class: 'tersembunyi' });
    berkas.addEventListener('change', () => { if (berkas.files[0]) imporSeleksi(berkas.files[0], () => tampil(v)); berkas.value = ''; });
    v.appendChild(el('div', { class: 'judul-bagian' }, [el('h2', {}, 'Psikogram & riwayat'), el('div', { class: 'kanan' }, [
      (window.Dasbor && Dasbor.data() && Dasbor.data().peran === 'Psikolog') ? null : el('button', { class: 'tombol utama', onclick: () => berkas.click() }, 'Impor hasil seleksi (Excel)'), berkas,
    ])]));
    v.appendChild(el('p', { class: 'redup' }, 'Psikogram memakai 16 aspek dan skala 1–5 yang sama dengan laporan seleksi penerimaan, sehingga hasil seleksi, asesmen rutin, dan seleksi pengurus dapat dibandingkan dari waktu ke waktu.'));

    const q = el('input', { type: 'search', placeholder: 'Cari NIT atau nama taruna…', style: 'max-width:420px' });
    const hasil = el('div', { class: 'daftar-cari' });
    let tunda;
    q.addEventListener('input', () => {
      clearTimeout(tunda);
      tunda = setTimeout(async () => {
        if (q.value.trim().length < 2) { hasil.innerHTML = ''; return; }
        let r;
        try { r = await api('cariTarunaAdmin', { q: q.value }, false); } catch (e) { return; }
        hasil.innerHTML = '';
        r.forEach(t => hasil.appendChild(el('button', { class: 'item-cari', onclick: () => riwayat(t.nit) }, [
          el('b', {}, t.nama), el('span', { class: 'redup kecil' }, ' ' + t.nit + (t.angkatan ? ' · Angkatan ' + t.angkatan : '') + (t.prodi ? ' · ' + t.prodi : '')),
        ])));
        if (!r.length) hasil.appendChild(el('div', { class: 'redup kecil' }, 'Tidak ditemukan.'));
      }, 300);
    });
    v.appendChild(el('div', { class: 'kartu' }, [el('h3', {}, 'Riwayat per taruna'), q, hasil]));

    const rekap = el('div', { class: 'kartu' }, el('p', { class: 'redup' }, 'Memuat rekap…'));
    v.appendChild(rekap);
    muatRekap(rekap, '');
  }

  async function muatRekap(wadah, angkatan) {
    let d;
    try { d = await api('rekapPsikogram', { angkatan: angkatan }, false); } catch (e) { wadah.innerHTML = ''; wadah.appendChild(el('p', { class: 'galat' }, e.message)); return; }
    wadah.innerHTML = '';
    const pilih = el('select', { style: 'max-width:240px' }, [el('option', { value: '' }, 'Semua angkatan')].concat(d.angkatan.filter(Boolean).map(a => el('option', { value: a, selected: a === angkatan ? 'selected' : null }, 'Angkatan ' + a))));
    pilih.addEventListener('change', () => muatRekap(wadah, pilih.value));
    wadah.appendChild(el('div', { class: 'baris antara' }, [el('h3', {}, 'Rekap per sumber data (rata-rata)'), pilih]));
    if (!d.sumber.length) return wadah.appendChild(el('p', { class: 'redup' }, 'Belum ada data psikogram. Impor laporan seleksi penerimaan, atau isi psikogram dari profil hasil taruna.'));
    const sumber = d.sumber.slice(-6);
    const tb = el('table', { class: 'tabel' });
    tb.appendChild(el('tr', {}, [el('th', {}, 'Aspek')].concat(sumber.map(s => el('th', { class: 'angka' }, [s.sumber, el('div', { class: 'redup kecil' }, tgl(s.tanggal) + ' · n=' + s.n)])))));
    tb.appendChild(el('tr', {}, [el('td', { class: 'tebal' }, 'IQ')].concat(sumber.map(s => el('td', { class: 'angka' }, s.iq === '' ? '–' : String(s.iq))))));
    d.aspek.forEach(a => tb.appendChild(el('tr', {}, [el('td', {}, a.urutan + '. ' + a.nama)].concat(sumber.map((s, i) => {
      const v = s.rata[a.kode], lalu = i ? sumber[i - 1].rata[a.kode] : undefined;
      const beda = v !== undefined && lalu !== undefined ? Math.round((v - lalu) * 100) / 100 : null;
      return el('td', { class: 'angka' }, [v === undefined ? '–' : String(v), beda ? el('span', { class: 'kecil ' + (beda > 0 ? 'hijau' : 'merah') }, ' ' + (beda > 0 ? '▲' : '▼') + Math.abs(beda)) : null]);
    })))));
    tb.appendChild(el('tr', {}, [el('td', { class: 'tebal' }, 'Rekomendasi')].concat(sumber.map(s => el('td', { class: 'kecil' }, Object.keys(s.rek).map(k => k + ': ' + s.rek[k]).join(' · ') || '–')))));
    wadah.appendChild(el('div', { class: 'gulir-x' }, tb));
    const g = el('div');
    g.innerHTML = Grafik.profil(d.aspek, sumber.map(s => ({ label: s.sumber, nilai: s.rata })));
    wadah.appendChild(g);
  }

  // ================= RIWAYAT TARUNA =================
  async function riwayat(nit) {
    let d;
    try { d = await api('riwayatTaruna', { nit: nit }, 'Memuat riwayat…'); } catch (e) { return Dasbor.gagal(e); }
    const t = d.taruna, ps = d.psikogram;
    const w = el('div');
    const id = el('dl', { class: 'identitas', style: 'margin-bottom:1rem' });
    [['Nama', t.nama || '-'], ['NIT', t.nit], ['Angkatan', t.angkatan || '-'], ['Program studi', t.prodi || '-'], ['Tingkat / kelas', (t.tingkat || '-') + ' / ' + (t.kelas || '-')]]
      .forEach(x => { id.appendChild(el('dt', {}, x[0])); id.appendChild(el('dd', {}, String(x[1]))); });
    w.appendChild(id);
    if (!ps.length) w.appendChild(el('p', { class: 'redup' }, 'Belum ada psikogram untuk taruna ini.'));
    else {
      const tb = el('table', { class: 'tabel' });
      tb.appendChild(el('tr', {}, [el('th', {}, 'Aspek')].concat(ps.map((p, i) => el('th', { class: 'angka' }, [
        el('span', { class: 'titik-warna', style: 'background:' + WARNA[i % WARNA.length] }), p.sumber, el('div', { class: 'redup kecil' }, tgl(p.tanggal)),
        el('button', { class: 'tombol kecil garis tak-cetak', onclick: () => { tutup(); editor(nit, p.kodeSesi, p); } }, 'Ubah'),
      ])))));
      tb.appendChild(el('tr', {}, [el('td', { class: 'tebal' }, 'IQ')].concat(ps.map(p => el('td', { class: 'angka' }, p.iq === '' ? '–' : String(p.iq))))));
      let kel = '';
      d.aspek.forEach(a => {
        if (a.kelompok !== kel) { kel = a.kelompok; tb.appendChild(el('tr', { class: 'baris-kelompok' }, el('td', { colspan: ps.length + 1 }, kel))); }
        tb.appendChild(el('tr', {}, [el('td', {}, a.urutan + '. ' + a.nama)].concat(ps.map((p, i) => {
          const v = p.aspek[a.kode], lalu = i ? ps[i - 1].aspek[a.kode] : undefined;
          const beda = v !== undefined && lalu !== undefined ? v - lalu : 0;
          return el('td', { class: 'angka nilai-' + (v || 0) }, [v === undefined ? '–' : String(v), beda ? el('span', { class: 'kecil ' + (beda > 0 ? 'hijau' : 'merah') }, ' ' + (beda > 0 ? '▲' : '▼')) : null]);
        }))));
      });
      tb.appendChild(el('tr', {}, [el('td', { class: 'tebal' }, 'Rekomendasi')].concat(ps.map(p => el('td', { class: 'kecil tebal' }, p.rekomendasi || '–')))));
      tb.appendChild(el('tr', {}, [el('td', {}, 'Catatan')].concat(ps.map(p => el('td', { class: 'kecil' }, [p.catatan || '', ...Object.keys(p.lainnya || {}).map(k => el('div', { class: 'redup' }, k + ': ' + p.lainnya[k]))])))));
      w.appendChild(el('div', { class: 'gulir-x' }, tb));
      const g = el('div', { style: 'margin-top:1rem' });
      g.innerHTML = Grafik.profil(d.aspek, ps.map(p => ({ label: p.sumber, nilai: p.aspek })));
      w.appendChild(g);
    }
    if (d.sesi.length) {
      const ul = el('div', { class: 'tak-cetak', style: 'margin-top:1rem' }, el('div', { class: 'tebal kecil' }, 'Sesi psikotes online yang diikuti'));
      d.sesi.forEach(s => ul.appendChild(el('div', { class: 'baris antara', style: 'border-bottom:1px solid var(--garis);padding:.35rem 0' }, [
        el('span', {}, [s.nama, el('span', { class: 'redup kecil' }, ' · ' + (s.jenis || '') + ' · ' + tgl(s.masuk) + ' · ' + s.status)]),
        el('button', { class: 'tombol kecil ' + (s.psikogram ? 'garis' : 'utama'), onclick: () => { tutup(); editor(nit, s.kodeSesi); } }, s.psikogram ? 'Ubah psikogram' : 'Isi psikogram'),
      ])));
      w.appendChild(ul);
    }
    let tutup = () => {};
    const janji = Dialog.tampil({ judul: 'Riwayat psikogram — ' + (t.nama || t.nit), isi: w, kelas: 'lebar',
      tombol: [{ teks: '+ Psikogram manual', kelas: 'garis', nilai: 'manual' }, { teks: 'Cetak', kelas: 'garis', nilai: 'cetak' }, { teks: 'Tutup', kelas: 'utama', nilai: false }] });
    tutup = () => { const l = w.closest('.lapis-dialog'); if (l) l.remove(); };
    const r = await janji;
    if (r === 'manual') editor(nit, '');
    if (r === 'cetak') {
      const lapis = el('div', { class: 'lapis-dialog' }, el('div', { class: 'dialog lebar' }, [el('h3', {}, 'Riwayat psikogram — ' + (t.nama || t.nit)), w]));
      document.body.classList.add('cetak-laporan');
      document.body.appendChild(lapis);
      setTimeout(() => { window.print(); lapis.remove(); document.body.classList.remove('cetak-laporan'); }, 200);
    }
  }

  // ================= EDITOR PSIKOGRAM =================
  async function editor(nit, kodeSesi, ada) {
    let d;
    try { d = await api('riwayatTaruna', { nit: nit, kodeSesi: kodeSesi || '' }, 'Menyiapkan psikogram…'); } catch (e) { return Dasbor.gagal(e); }
    const sesi = kodeSesi ? (Dasbor.data().sesi.find(s => s.kode === kodeSesi) || {}) : {};
    ada = ada || (kodeSesi ? d.psikogram.find(p => p.kodeSesi === kodeSesi) : null);
    const lalu = d.psikogram.filter(p => p !== ada && (!ada || p.tanggal <= ada.tanggal) && p.kodeSesi !== kodeSesi).slice(-1)[0];
    const saran = d.saran || { iq: '', aspek: {} };
    const f = el('form', { autocomplete: 'off', class: 'form-psikogram' });
    const sumber = el('input', { type: 'text', value: ada ? ada.sumber : sesi.nama || '', placeholder: 'mis. Seleksi Penerimaan 2024 / Asesmen Rutin 2026' });
    const tanggal = el('input', { type: 'date', value: new Date((ada && ada.tanggal) || Date.now()).toISOString().slice(0, 10) });
    const iq = el('input', { type: 'number', step: '0.5', value: ada && ada.iq !== '' ? ada.iq : saran.iq === '' ? '' : saran.iq });
    f.appendChild(el('div', { class: 'dua-kolom' }, [
      el('label', { class: 'isian' }, [el('span', {}, 'Sumber / nama asesmen'), sumber]),
      el('label', { class: 'isian' }, [el('span', {}, 'Tanggal'), tanggal]),
    ]));
    f.appendChild(el('label', { class: 'isian', style: 'max-width:200px' }, [el('span', {}, 'Skor IQ' + (saran.iq !== '' ? ' (hasil tes: ' + saran.iq + ')' : '')), iq]));
    const tb = el('table', { class: 'tabel tabel-psikogram' });
    tb.appendChild(el('tr', {}, [el('th', {}, 'Aspek'), ...[1, 2, 3, 4, 5].map(n => el('th', { class: 'tengah' }, String(n))), el('th', {}, 'Saran dari tes'), el('th', {}, lalu ? 'Sebelumnya' : '')]));
    const nilai = {};
    let kel = '';
    d.aspek.forEach(a => {
      if (a.kelompok !== kel) { kel = a.kelompok; tb.appendChild(el('tr', { class: 'baris-kelompok' }, el('td', { colspan: 8 }, kel))); }
      const s = saran.aspek[a.kode];
      const awal = ada && ada.aspek[a.kode] !== undefined ? ada.aspek[a.kode] : s && s.saran ? s.saran : '';
      nilai[a.kode] = awal;
      const sel = [1, 2, 3, 4, 5].map(n => {
        const r = el('input', { type: 'radio', name: 'a-' + a.kode, value: String(n), checked: Number(awal) === n ? 'checked' : null });
        r.addEventListener('change', () => { nilai[a.kode] = n; });
        r.addEventListener('click', () => { if (r.dataset.tadi === '1') { r.checked = false; nilai[a.kode] = ''; r.dataset.tadi = ''; } else { $$('input[name="a-' + a.kode + '"]', tb).forEach(x => { x.dataset.tadi = ''; }); r.dataset.tadi = '1'; } });
        if (Number(awal) === n) r.dataset.tadi = '1';
        return el('td', { class: 'tengah' }, r);
      });
      tb.appendChild(el('tr', {}, [el('td', { title: a.keterangan || '' }, a.urutan + '. ' + a.nama), ...sel,
        el('td', { class: 'kecil redup', title: s && s.rinci ? s.rinci.join('\n') : '' }, s ? (s.saran ? 'Nilai ' + s.saran : 'tanpa norma') + ' · ' + (s.rinci ? s.rinci.length + ' indikator, rata-rata ' + String(s.dasar).replace('.', ',') : 'skor ' + s.dasar) : a.rumus.length ? 'belum ada skor' : '—'),
        el('td', { class: 'kecil' }, lalu && lalu.aspek[a.kode] !== undefined ? String(lalu.aspek[a.kode]) : ''),
      ]));
    });
    f.appendChild(el('div', { class: 'gulir-x' }, tb));
    const rekAwal = ada && ada.rekomendasi ? ada.rekomendasi : saran.rekomendasi || '';
    const rek = el('select', {}, [el('option', { value: '' }, '— pilih —')].concat(d.rekomendasi.map(r => el('option', { value: r, selected: rekAwal === r ? 'selected' : null }, r + (saran.rekomendasi === r ? ' (saran)' : '')))));
    if (ada && ada.rekomendasi && d.rekomendasi.indexOf(ada.rekomendasi) < 0) rek.appendChild(el('option', { value: ada.rekomendasi, selected: 'selected' }, ada.rekomendasi));
    const cat = el('textarea', { rows: '6', placeholder: 'Catatan psikolog (kekuatan, area pengembangan, kesesuaian untuk jabatan organisasi…)' }, ada && ada.catatan ? ada.catatan : saran.catatan || '');
    if (saran.rekomendasi || saran.catatan) {
      f.appendChild(el('div', { class: 'ringkasan-tes', style: 'margin-top:1rem' }, [
        el('b', {}, 'Saran otomatis: ' + (saran.rekomendasi || 'belum dapat ditentukan')),
        el('ul', {}, (saran.alasan || []).map(x => el('li', {}, x))),
        el('button', { type: 'button', class: 'tombol garis kecil', onclick: () => {
          d.aspek.forEach(a => { const s = saran.aspek[a.kode]; if (s && s.saran) { nilai[a.kode] = s.saran; const r = $('input[name="a-' + a.kode + '"][value="' + s.saran + '"]', tb); if (r) { $$('input[name="a-' + a.kode + '"]', tb).forEach(x => { x.dataset.tadi = ''; }); r.checked = true; r.dataset.tadi = '1'; } } });
          if (saran.rekomendasi) rek.value = saran.rekomendasi;
          if (saran.catatan) cat.value = saran.catatan;
        } }, 'Pakai semua saran'),
      ]));
    }
    f.appendChild(el('div', { class: 'dua-kolom', style: 'margin-top:1rem' }, [
      el('label', { class: 'isian' }, [el('span', {}, 'Rekomendasi' + (sesi.jenis ? ' (' + sesi.jenis + ')' : '')), rek]),
      el('label', { class: 'isian' }, [el('span', {}, 'Catatan'), cat]),
    ]));
    f.appendChild(el('p', { class: 'redup kecil' }, 'Saran dihitung otomatis dari kategori skor tes (indikator per aspek di kolom Rumus lembar Aspek; arahkan kursor ke kolom saran untuk melihat rinciannya). Rekomendasi dan catatan adalah draf. Psikolog menetapkan nilai akhir; klik ulang pilihan untuk mengosongkan.'));
    const ok = await Dialog.tampil({ judul: 'Psikogram — ' + (d.taruna.nama || nit), isi: f, kelas: 'lebar',
      tombol: [{ teks: 'Batal', nilai: false }, { teks: 'Simpan psikogram', kelas: 'utama', nilai: true }] });
    if (!ok) return;
    try {
      await api('simpanPsikogram', { psikogram: {
        nit: nit, nama: d.taruna.nama, angkatan: d.taruna.angkatan, kodeSesi: ada && !ada.kodeSesi ? '' : kodeSesi || '',
        sumber: sumber.value, jenis: sesi.jenis || (ada ? ada.jenis : 'Lainnya'), tanggal: tanggal.value,
        iq: iq.value, aspek: nilai, rekomendasi: rek.value, catatan: cat.value, lainnya: ada ? ada.lainnya : {},
      } }, 'Menyimpan…');
      toast('Psikogram tersimpan.', 'ok');
      riwayat(nit);
    } catch (e) { Dasbor.gagal(e); }
  }

  // ================= IMPOR LAPORAN SELEKSI =================
  // Format yang dikenali: baris judul memuat NIT, NAMA, (SKOR) IQ, REKOMENDASI; nama aspek di baris judul
  // terbawah, diawali nomor ("1. KEMAMPUAN UMUM") atau sama dengan nama aspek. Kolom lain masuk "Lainnya".
  function bacaLembar(XLSX, ws, aspek) {
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
    let r0 = -1, cNit = -1;
    for (let r = 0; r < Math.min(aoa.length, 20) && r0 < 0; r++) {
      (aoa[r] || []).forEach((v, c) => { if (r0 < 0 && /^(NIT|NOTARUNA|NOMORINDUKTARUNA)$/.test(norm(v))) { r0 = r; cNit = c; } });
    }
    if (r0 < 0) return null;
    let rD = r0 + 1;
    while (rD < aoa.length && !/^\d{5,}$/.test(nitBersih((aoa[rD] || [])[cNit]))) rD++;
    if (rD >= aoa.length) return null;
    const lebar = Math.max.apply(null, aoa.slice(r0, rD + 5).map(r => (r || []).length));
    const kolom = [];
    for (let c = 0; c < lebar; c++) {
      let label = '', atas = '';
      for (let r = r0; r < rD; r++) { const v = (aoa[r] || [])[c]; if (v !== null && String(v).trim()) { label = String(v).trim(); if (!atas) atas = label; } }
      const n = norm(label);
      let peran = '', kode = '';
      const m = label.match(/^(\d{1,2})\s*[.)]/);
      const cocokNama = aspek.find(a => norm(a.nama) === n.replace(/^\d+/, '') || norm(a.nama).slice(0, 14) === n.replace(/^\d+/, '').slice(0, 14));
      if (c === cNit) peran = 'nit';
      else if (!label) peran = '';
      else if (n === 'NAMA' || n === 'NAMALENGKAP') peran = 'nama';
      else if (/^(NO|NOMOR|NOURUT)$/.test(n)) peran = '';
      else if (/IQ/.test(n)) peran = 'iq';
      else if (/REKOMENDASI|KESIMPULAN/.test(n)) peran = 'rekomendasi';
      else if (m && aspek.find(a => a.urutan === Number(m[1]))) { peran = 'aspek'; kode = aspek.find(a => a.urutan === Number(m[1])).kode; }
      else if (cocokNama) { peran = 'aspek'; kode = cocokNama.kode; }
      else if (/CATATAN/.test(n)) peran = 'catatan';
      else peran = 'lainnya';
      kolom.push({ c: c, label: label, peran: peran, kode: kode });
    }
    const data = aoa.slice(rD).filter(r => r && /^\d{5,}$/.test(nitBersih(r[cNit])));
    const iqTerisi = data.filter(r => { const k = kolom.find(x => x.peran === 'iq'); return k && !isNaN(Number(r[k.c])) && r[k.c] !== null; }).length;
    return { kolom: kolom, data: data, skor: data.length + iqTerisi * 2 };
  }

  function barisImpor(lembar, kolom, rekomendasi) {
    const normRek = v => {
      const t = String(v || '').trim();
      const r = rekomendasi.find(x => x.toUpperCase() === t.toUpperCase());
      return r || t;
    };
    return lembar.data.map(r => {
      const o = { nit: nitBersih(r[lembar.kolom.find(k => k.peran === 'nit').c]), nama: '', iq: '', aspek: {}, rekomendasi: '', catatan: '', lainnya: {} };
      kolom.forEach(k => {
        const v = r[k.c];
        if (v === null || v === undefined || String(v).trim() === '' || /^#/.test(String(v))) return;
        if (k.peran === 'nama') o.nama = String(v).trim();
        else if (k.peran === 'iq' && !isNaN(Number(v))) o.iq = Number(v);
        else if (k.peran === 'aspek' && k.kode && Number(v) >= 1 && Number(v) <= 5) o.aspek[k.kode] = Number(v);
        else if (k.peran === 'rekomendasi') o.rekomendasi = normRek(v);
        else if (k.peran === 'catatan' && String(v).trim() !== '0') o.catatan = String(v).trim();
        else if (k.peran === 'lainnya') o.lainnya[k.label] = String(v).trim();
      });
      return o;
    });
  }

  async function imporSeleksi(file, setelah) {
    let XLSX, wb;
    try {
      memuat(true, 'Membaca berkas…');
      XLSX = await muatSheetJs();
      wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    } catch (e) { memuat(false); return Dasbor.gagal(e); }
    memuat(false);
    const aspek = Dasbor.data().aspek;
    const kandidat = wb.SheetNames.map(n => ({ nama: n, hasil: bacaLembar(XLSX, wb.Sheets[n], aspek) }))
      .filter(x => x.hasil && x.hasil.kolom.some(k => k.peran === 'aspek'));
    if (!kandidat.length) return Dialog.pesan('Format tidak dikenali', '<p>Tidak ditemukan lembar dengan kolom <b>NIT</b> dan kolom aspek psikologis (mis. "1. KEMAMPUAN UMUM"). Pastikan berkas mengikuti format laporan psikotes seleksi.</p>');
    kandidat.sort((a, b) => b.hasil.skor - a.hasil.skor);
    const nmBerkas = file.name.replace(/\.[^.]+$/, '');
    const romawi = (nmBerkas.match(/ANGKATAN\s+([IVXL]+)/i) || [])[1] || '';
    const w = el('div');
    const pilihLembar = el('select', {}, kandidat.map(k => el('option', { value: k.nama }, k.nama + ' (' + k.hasil.data.length + ' baris)')));
    const sumber = el('input', { type: 'text', value: 'Seleksi Penerimaan' + (romawi ? ' Angkatan ' + romawi.toUpperCase() : '') });
    const angkatan = el('input', { type: 'text', value: romawi.toUpperCase(), placeholder: 'mis. XII' });
    const tanggal = el('input', { type: 'date' });
    w.appendChild(el('div', { class: 'dua-kolom' }, [
      el('label', { class: 'isian' }, [el('span', {}, 'Lembar yang dibaca'), pilihLembar]),
      el('label', { class: 'isian' }, [el('span', {}, 'Nama sumber data'), sumber]),
      el('label', { class: 'isian' }, [el('span', {}, 'Angkatan'), angkatan]),
      el('label', { class: 'isian' }, [el('span', {}, 'Tanggal pelaksanaan seleksi'), tanggal]),
    ]));
    const peta = el('div');
    w.appendChild(peta);
    let kolom = [];
    const gambarPeta = () => {
      const k = kandidat.find(x => x.nama === pilihLembar.value).hasil;
      kolom = k.kolom.map(x => Object.assign({}, x));
      peta.innerHTML = '';
      const tb = el('table', { class: 'tabel kecil' });
      tb.appendChild(el('tr', {}, ['Kolom di Excel', 'Dibaca sebagai', 'Contoh nilai'].map(h => el('th', {}, h))));
      kolom.filter(x => x.label).forEach(x => {
        const sel = el('select', {}, [['', '(abaikan)'], ['nit', 'NIT'], ['nama', 'Nama'], ['iq', 'Skor IQ'], ['rekomendasi', 'Rekomendasi'], ['catatan', 'Catatan'], ['lainnya', 'Data lain (disimpan)']]
          .map(o => el('option', { value: o[0], selected: x.peran === o[0] ? 'selected' : null }, o[1]))
          .concat(aspek.map(a => el('option', { value: 'aspek:' + a.kode, selected: x.peran === 'aspek' && x.kode === a.kode ? 'selected' : null }, 'Aspek ' + a.urutan + '. ' + a.nama))));
        sel.addEventListener('change', () => { const v = sel.value.split(':'); x.peran = v[0]; x.kode = v[1] || ''; });
        const contoh = k.data.slice(0, 3).map(r => r[x.c]).filter(v => v !== null && v !== undefined).map(v => x.peran === 'nama' ? '•••' : String(v).slice(0, 18));
        tb.appendChild(el('tr', {}, [el('td', {}, x.label), el('td', {}, sel), el('td', { class: 'redup' }, contoh.join(' · '))]));
      });
      peta.appendChild(el('p', { class: 'kecil', style: 'margin-top:.6rem' }, k.data.length + ' taruna terbaca. Periksa pemetaan kolom berikut sebelum mengimpor:'));
      peta.appendChild(el('div', { class: 'gulir-x', style: 'max-height:42vh;overflow:auto' }, tb));
    };
    pilihLembar.addEventListener('change', gambarPeta);
    gambarPeta();
    w.appendChild(el('p', { class: 'redup kecil' }, 'Berkas dibaca di peramban ini. Yang dikirim ke server hanya NIT, nama, IQ, nilai aspek, rekomendasi, dan kolom yang dipilih. Impor ulang dengan nama sumber yang sama akan memperbarui data, bukan menggandakan.'));
    const ok = await Dialog.tampil({ judul: 'Impor hasil seleksi — ' + file.name, isi: w, kelas: 'lebar',
      tombol: [{ teks: 'Batal', nilai: false }, { teks: 'Impor', kelas: 'utama', nilai: true }] });
    if (!ok) return;
    if (!sumber.value.trim()) return Dialog.pesan('Nama sumber kosong', '<p>Isi nama sumber data.</p>');
    const baris = barisImpor(kandidat.find(x => x.nama === pilihLembar.value).hasil, kolom, Dasbor.data().rekomendasi);
    let baru = 0, ubah = 0;
    try {
      for (let i = 0; i < baris.length; i += 250) {
        const r = await api('imporPsikogram', { sumber: sumber.value, angkatan: angkatan.value, tanggal: tanggal.value, jenis: 'Seleksi Penerimaan', baris: baris.slice(i, i + 250) },
          'Mengimpor ' + Math.min(i + 250, baris.length) + ' dari ' + baris.length + '…');
        baru += r.baru; ubah += r.diperbarui;
      }
      await Dialog.pesan('Impor selesai', '<p>' + baru + ' psikogram baru, ' + ubah + ' diperbarui dari "' + esc(sumber.value) + '".</p>');
      if (setelah) setelah();
    } catch (e) { Dasbor.gagal(e); }
  }

  // ================= IMPOR BANK SOAL =================
  async function imporBank(file, setelah) {
    let XLSX, wb;
    try {
      memuat(true, 'Membaca berkas…');
      XLSX = await muatSheetJs();
      wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    } catch (e) { memuat(false); return Dasbor.gagal(e); }
    memuat(false);
    const data = {};
    ['Tes', 'Subtes', 'Soal', 'Norma', 'Aspek'].forEach(n => {
      if (wb.Sheets[n]) data[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], { defval: '', raw: true });
    });
    if (!data.Tes || !data.Subtes) return Dialog.pesan('Format tidak dikenali', '<p>Berkas harus memuat lembar <b>Tes</b>, <b>Subtes</b>, dan <b>Soal</b> (opsional <b>Norma</b>, <b>Aspek</b>).</p>');
    const ringkas = data.Tes.map(t => '<li><b>' + esc(t.KodeTes) + '</b> — ' + esc(t.NamaTes) + ': ' +
      data.Subtes.filter(s => s.KodeTes === t.KodeTes).length + ' subtes, ' +
      (data.Soal || []).filter(q => data.Subtes.some(s => s.KodeTes === t.KodeTes && s.KodeSubtes === q.KodeSubtes)).length + ' butir, ' +
      (data.Norma || []).filter(n => n.KodeTes === t.KodeTes).length + ' baris norma</li>').join('');
    if (!(await Dialog.tanya('Impor bank soal?', '<ul>' + ringkas + '</ul>' + (data.Aspek ? '<p>Lembar Aspek juga akan diganti.</p>' : '') +
      '<p>Data lama untuk kode tes yang sama akan <b>diganti</b>. Hasil tes yang sudah ada tidak berubah sampai Anda klik "Hitung ulang".</p>', 'Impor'))) return;
    try {
      const r = await api('imporBank', { data: data }, 'Mengimpor bank soal…');
      await Dasbor.muatData();
      toast('Diimpor: ' + r.tes + ' tes, ' + r.subtes + ' subtes, ' + r.soal + ' butir, ' + r.norma + ' norma.', 'ok');
      if (setelah) setelah();
    } catch (e) { Dasbor.gagal(e); }
  }

  return { tampil: tampil, riwayat: riwayat, editor: editor, imporBank: imporBank, imporSeleksi: imporSeleksi, _bacaLembar: bacaLembar, _barisImpor: barisImpor };
})();
