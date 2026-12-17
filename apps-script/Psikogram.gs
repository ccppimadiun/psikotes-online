/**
 * PSIKOGRAM, RIWAYAT, PEMANTAUAN LAYAR, DAN IMPOR BANK SOAL
 * Psikogram = IQ + aspek psikologis berskala 1–5 + rekomendasi (format laporan seleksi penerimaan).
 * Data seleksi penerimaan diimpor dari Excel; hasil asesmen online divalidasi psikolog lalu disimpan
 * di lembar yang sama sehingga perkembangan tiap taruna dapat dibandingkan dari waktu ke waktu.
 */

function aspek_() {
  const kunci = 'ASPEK:' + versiBank_();
  const c = cacheAmbil_(kunci);
  if (c) return c;
  const out = baca_('Aspek').filter(r => r.Kode).map(r => ({
    kode: String(r.Kode).trim(), nama: String(r.Nama), kelompok: String(r.Kelompok || ''), urutan: Number(r.Urutan) || 0,
    rumus: String(r.Rumus || '').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean), keterangan: String(r.Keterangan || ''),
  })).sort((a, b) => a.urutan - b.urutan);
  cacheSimpan_(kunci, out, 3600);
  return out;
}

function bacaPsikogram_() {
  return baca_('Psikogram').filter(r => r.NIT).map(r => ({
    _row: r._row, id: String(r.Id), nit: samaNit_(r.NIT), nama: String(r.Nama), angkatan: String(r.Angkatan || ''),
    sumber: String(r.Sumber), jenis: String(r.Jenis || ''), tanggal: r.Tanggal ? new Date(r.Tanggal).getTime() : 0,
    iq: r.IQ === '' ? '' : Number(r.IQ), aspek: parse_(r.Aspek, {}), rekomendasi: String(r.Rekomendasi || ''),
    catatan: String(r.Catatan || ''), lainnya: parse_(r.Lainnya, {}), kodeSesi: String(r.KodeSesi || ''),
    diisiOleh: String(r.DiisiOleh || ''), diperbarui: r.Diperbarui ? new Date(r.Diperbarui).getTime() : 0,
  }));
}

// Saran psikogram dari skor tes sesi: tiap aspek = rata-rata sumber pada kolom Rumus (nilai norma bila ada,
// bila tidak skor mentah), lalu dikonversi ke 1–5 lewat lembar Norma (KodeTes = ASPEK, Skala = kode aspek).
function saranPsikogram_(kodeSesi, nit) {
  const id = idPeserta_(kodeSesi, nit);
  const peta = {};
  let iq = '';
  baca_('Hasil').filter(r => r.Id === id).forEach(r => {
    const n = r.Nilai !== '' && !isNaN(Number(r.Nilai)) ? Number(r.Nilai) : Number(r.Mentah);
    peta[r.KodeTes + ':' + r.Skala] = n;
    if (r.Skala === 'IQ' && r.Nilai !== '' && iq === '') iq = Number(r.Nilai);
  });
  const p = peserta_(kodeSesi, nit, true) || {};
  const aspek = {};
  aspek_().forEach(a => {
    const v = a.rumus.map(k => peta[k]).filter(x => x !== undefined && !isNaN(x));
    if (!v.length) return;
    const dasar = Math.round(v.reduce((x, y) => x + y, 0) / v.length * 100) / 100;
    const n = terapkanNorma_('ASPEK', a.kode, dasar, p);
    aspek[a.kode] = { dasar: dasar, saran: n && n.nilai !== '' ? Number(n.nilai) : null, sumber: a.rumus.filter(k => peta[k] !== undefined) };
  });
  return { iq: iq, aspek: aspek };
}

function riwayatTaruna(d) {
  admin_(d);
  const nit = samaNit_(d.nit);
  if (!nit) throw new Error('NIT kosong.');
  const t = cariTaruna_(nit);
  const ps = bacaPsikogram_().filter(r => r.nit === nit).sort((a, b) => a.tanggal - b.tanggal);
  const sesiMap = {};
  semuaSesi_().forEach(s => { sesiMap[s.kode] = s; });
  const sesi = baca_('Peserta').filter(r => samaNit_(r.NIT) === nit).map(r => {
    const s = sesiMap[r.KodeSesi] || {};
    return { kodeSesi: r.KodeSesi, nama: s.nama || r.KodeSesi, jenis: s.jenis || '', masuk: r.Masuk ? new Date(r.Masuk).getTime() : 0,
      status: r.Status, psikogram: !!ps.find(x => x.kodeSesi === r.KodeSesi) };
  }).sort((a, b) => a.masuk - b.masuk);
  const out = {
    taruna: t ? { nit: t.nit, nama: t.nama, prodi: t.prodi, angkatan: t.angkatan, tingkat: t.tingkat, kelas: t.kelas, usia: t.usia }
      : { nit: nit, nama: ps.length ? ps[ps.length - 1].nama : '', prodi: '', angkatan: ps.length ? ps[0].angkatan : '' },
    aspek: aspek_(), psikogram: ps, sesi: sesi, rekomendasi: REKOMENDASI, skala: SKALA_PSIKOGRAM,
  };
  if (d.kodeSesi) out.saran = saranPsikogram_(d.kodeSesi, nit);
  return out;
}

function simpanPsikogram(d) {
  const a = admin_(d);
  const g = d.psikogram || {};
  const nit = samaNit_(g.nit);
  if (!nit) throw new Error('NIT kosong.');
  if (!g.kodeSesi && !String(g.sumber || '').trim()) throw new Error('Sumber psikogram wajib diisi.');
  const aspek = {};
  Object.keys(g.aspek || {}).forEach(k => {
    const v = Number(g.aspek[k]);
    if (g.aspek[k] === '' || g.aspek[k] === null) return;
    if (!(v >= 1 && v <= SKALA_PSIKOGRAM)) throw new Error('Nilai aspek harus 1–' + SKALA_PSIKOGRAM + '.');
    aspek[k] = v;
  });
  let sumber = String(g.sumber || '').trim(), jenis = String(g.jenis || ''), tanggal = g.tanggal ? new Date(g.tanggal) : new Date();
  if (g.kodeSesi) {
    const s = semuaSesi_().find(x => x.kode === g.kodeSesi);
    if (!s) throw new Error('Sesi tidak ditemukan.');
    sumber = sumber || s.nama;
    jenis = jenis || s.jenis;
    const p = peserta_(s.kode, nit, true);
    if (p && p.Masuk) tanggal = new Date(p.Masuk);
  }
  const t = cariTaruna_(nit);
  const isi = {
    Id: g.kodeSesi ? 'S:' + g.kodeSesi + ':' + nit : 'M:' + seed_(sumber).toString(36) + ':' + nit,
    NIT: nit, Nama: g.nama || (t ? t.nama : ''), Angkatan: g.angkatan || (t ? t.angkatan : ''), Sumber: sumber, Jenis: jenis,
    Tanggal: tanggal, IQ: g.iq === '' || g.iq === undefined || g.iq === null ? '' : Number(g.iq), Aspek: JSON.stringify(aspek),
    Rekomendasi: g.rekomendasi || '', Catatan: String(g.catatan || ''), Lainnya: JSON.stringify(g.lainnya || {}),
    KodeSesi: g.kodeSesi || '', DiisiOleh: a.k, Diperbarui: new Date(),
  };
  return kunci_(() => {
    const ada = bacaPsikogram_().find(r => r.id === isi.Id);
    if (ada) perbarui_('Psikogram', ada._row, isi); else tulisBaris_('Psikogram', isi);
    return { id: isi.Id };
  });
}

// Impor psikogram dari Excel (dibaca di peramban). d.baris: [{nit, nama, iq, aspek:{kode:nilai}, rekomendasi, catatan, lainnya}]
function imporPsikogram(d) {
  const a = adminSaja_(d);
  const sumber = String(d.sumber || '').trim();
  if (!sumber) throw new Error('Isi nama sumber data, mis. "Seleksi Penerimaan Angkatan XII (2025)".');
  const baris = Array.isArray(d.baris) ? d.baris : [];
  if (!baris.length) throw new Error('Tidak ada baris yang diimpor.');
  if (baris.length > 1000) throw new Error('Maksimal 1000 baris per impor.');
  const tanggal = d.tanggal ? new Date(d.tanggal) : new Date();
  const kodeAspek = aspek_().map(x => x.kode);
  return kunci_(() => {
    const sh = sh_('Psikogram'), h = header_(sh);
    const ada = {};
    bacaPsikogram_().forEach(r => { ada[r.id] = r; });
    const baru = [];
    let diperbarui = 0;
    const kunciSumber = seed_(sumber).toString(36);
    baris.forEach(b => {
      // NIT dari sel angka Excel dapat terbaca "241001.0" — buang desimal nol agar tidak menjadi "2410010".
      const nit = samaNit_(String(b.nit === undefined || b.nit === null ? '' : b.nit).trim().replace(/\.0+$/, ''));
      if (!nit) return;
      const aspek = {};
      kodeAspek.forEach(k => { const v = Number((b.aspek || {})[k]); if (v >= 1 && v <= SKALA_PSIKOGRAM) aspek[k] = v; });
      const isi = {
        Id: 'I:' + kunciSumber + ':' + nit, NIT: nit, Nama: String(b.nama || ''), Angkatan: String(d.angkatan || b.angkatan || ''),
        Sumber: sumber, Jenis: String(d.jenis || 'Seleksi Penerimaan'), Tanggal: tanggal,
        IQ: b.iq === '' || b.iq === undefined || isNaN(Number(b.iq)) ? '' : Number(b.iq), Aspek: JSON.stringify(aspek),
        Rekomendasi: String(b.rekomendasi || '').trim(), Catatan: String(b.catatan || ''), Lainnya: JSON.stringify(b.lainnya || {}),
        KodeSesi: '', DiisiOleh: a.k + ' (impor)', Diperbarui: new Date(),
      };
      const lama = ada[isi.Id];
      if (lama) { // impor ulang: kolom yang kosong di berkas baru tidak menghapus data lama
        if (!isi.Nama) isi.Nama = lama.nama;
        if (!isi.Angkatan) isi.Angkatan = lama.angkatan;
        if (!isi.Rekomendasi) isi.Rekomendasi = lama.rekomendasi;
        if (!isi.Catatan) isi.Catatan = lama.catatan;
        if (isi.IQ === '') isi.IQ = lama.iq;
        isi.Aspek = JSON.stringify(Object.assign({}, lama.aspek, aspek));
        isi.Lainnya = JSON.stringify(Object.assign({}, lama.lainnya, b.lainnya || {}));
      }
      const nilai = h.map(k => (isi[k] === undefined ? '' : isi[k]));
      if (lama) { sh.getRange(lama._row, 1, 1, h.length).setValues([nilai]); diperbarui++; } else baru.push(nilai);
    });
    if (baru.length) sh.getRange(sh.getLastRow() + 1, 1, baru.length, h.length).setValues(baru);
    return { baru: baru.length, diperbarui: diperbarui };
  });
}

// Rata-rata psikogram per sumber (mis. seleksi penerimaan vs asesmen rutin) untuk perbandingan angkatan.
function rekapPsikogram(d) {
  admin_(d);
  const semua = bacaPsikogram_();
  const per = {};
  semua.forEach(r => {
    if (d.angkatan && r.angkatan.indexOf(d.angkatan) < 0) return;
    const g = per[r.sumber] = per[r.sumber] || { sumber: r.sumber, jenis: r.jenis, tanggal: r.tanggal, n: 0, iqJ: 0, iqN: 0, j: {}, c: {}, rek: {} };
    g.n++;
    g.tanggal = Math.min(g.tanggal || r.tanggal, r.tanggal || g.tanggal);
    if (r.iq !== '' && !isNaN(r.iq)) { g.iqJ += r.iq; g.iqN++; }
    Object.keys(r.aspek).forEach(k => { g.j[k] = (g.j[k] || 0) + Number(r.aspek[k]); g.c[k] = (g.c[k] || 0) + 1; });
    if (r.rekomendasi) g.rek[r.rekomendasi] = (g.rek[r.rekomendasi] || 0) + 1;
  });
  const bulat = x => Math.round(x * 100) / 100;
  const sumber = Object.keys(per).map(k => {
    const g = per[k], rata = {};
    Object.keys(g.j).forEach(a => { rata[a] = bulat(g.j[a] / g.c[a]); });
    return { sumber: g.sumber, jenis: g.jenis, tanggal: g.tanggal, n: g.n, iq: g.iqN ? bulat(g.iqJ / g.iqN) : '', rata: rata, rek: g.rek };
  }).sort((a, b) => a.tanggal - b.tanggal);
  const angkatan = unik_(semua.map(r => r.angkatan)).sort();
  return { aspek: aspek_(), sumber: sumber, angkatan: angkatan, rekomendasi: REKOMENDASI };
}

function cariTarunaAdmin(d) {
  admin_(d);
  const q = String(d.q || '').toLowerCase().trim();
  if (q.length < 2) return [];
  const qn = samaNit_(q);
  const hasil = {}, out = [];
  (dbTaruna_() || []).forEach(t => {
    if ((qn && samaNit_(t.nit).indexOf(qn) >= 0) || t.nama.toLowerCase().indexOf(q) >= 0) {
      hasil[samaNit_(t.nit)] = 1;
      out.push({ nit: t.nit, nama: t.nama, prodi: t.prodi, angkatan: t.angkatan });
    }
  });
  bacaPsikogram_().forEach(r => {
    if (hasil[r.nit]) return;
    if ((qn && r.nit.indexOf(qn) >= 0) || r.nama.toLowerCase().indexOf(q) >= 0) {
      hasil[r.nit] = 1;
      out.push({ nit: r.nit, nama: r.nama, prodi: '', angkatan: r.angkatan });
    }
  });
  return out.slice(0, 30);
}

// ===================== PEMANTAUAN LAYAR =====================
function layarSesi(d) {
  admin_(d);
  const sesi = semuaSesi_().find(s => s.kode === d.kodeSesi);
  if (!sesi) throw new Error('Sesi tidak ditemukan.');
  const urut = urutanSesi_(sesi);
  const ps = baca_('Peserta').filter(p => p.KodeSesi === sesi.kode && p.Status !== 'Selesai')
    .sort((a, b) => String(a.Nama).localeCompare(String(b.Nama), 'id'));
  const per = Math.min(48, Math.max(4, Number(d.per) || 24)), hal = Math.max(0, Number(d.hal) || 0);
  const potong = ps.slice(hal * per, hal * per + per);
  const kunci = [];
  potong.forEach(p => { kunci.push('V:' + p.Id, 'L:' + p.Id); });
  const c = kunci.length ? cache_().getAll(kunci) : {};
  const now = Date.now();
  return {
    total: ps.length, hal: hal, per: per, waktu: now, pengawasan: sesi.pengawasan, detik: sesi.detikCuplikan,
    peserta: potong.map(p => {
      const v = c['V:' + p.Id] ? JSON.parse(c['V:' + p.Id]) : null;
      const l = c['L:' + p.Id] ? JSON.parse(c['L:' + p.Id]) : {};
      const s = urut.find(x => x.kode === l.k);
      return {
        nit: p.NIT, nama: p.Nama, kelas: p.Kelas, gambar: v ? v.g : '', waktuGambar: v ? v.w : 0, surface: v ? v.s : '',
        berbagi: l.b === undefined ? null : !!l.b, terakhir: l.w || 0, pelanggaran: Math.max(Number(p.Pelanggaran) || 0, l.v || 0),
        subtes: s ? s.nama : '',
      };
    }),
  };
}

function layarPeserta(d) {
  admin_(d);
  const p = peserta_(d.kodeSesi, samaNit_(d.nit), true);
  if (!p) throw new Error('Peserta tidak ditemukan.');
  const v = parse_(cache_().get('V:' + p.Id), null);
  return { nama: p.Nama, nit: p.NIT, gambar: v ? v.g : '', waktu: v ? v.w : 0, log: gabungLog_(p).slice(-60).reverse() };
}

// ===================== IMPOR BANK SOAL =====================
// d.data: {Tes:[{...}], Subtes:[...], Soal:[...], Norma:[...]} — baris untuk tes yang sama diganti seluruhnya.
function imporBank(d) {
  adminSaja_(d);
  perbaruiValidasi_();
  const data = d.data || {};
  const kodeTes = unik_((data.Tes || []).map(r => String(r.KodeTes || '').trim()));
  if (!kodeTes.length) throw new Error('Berkas tidak memuat lembar Tes.');
  const kodeNorma = unik_(kodeTes.concat((data.Norma || []).map(r => String(r.KodeTes || '').trim()).filter(Boolean)));
  const kodeSub = unik_((data.Subtes || []).map(r => String(r.KodeSubtes || '').trim()));
  const ganti = (nama, cocok, baris) => {
    const sh = sh_(nama), h = header_(sh);
    const v = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getValues() : [];
    const sisa = v.filter(r => !cocok(r, h));
    const baru = (baris || []).map(o => h.map(k => (o[k] === undefined || o[k] === null ? '' : o[k])));
    const semua = sisa.concat(baru);
    if (v.length) sh.getRange(2, 1, v.length, h.length).clearContent();
    if (semua.length) sh.getRange(2, 1, semua.length, h.length).setValues(semua);
    return baru.length;
  };
  return kunci_(() => {
    const n = {
      tes: ganti('Tes', (r, h) => kodeTes.indexOf(String(r[h.indexOf('KodeTes')]).trim()) >= 0, data.Tes),
      subtes: ganti('Subtes', (r, h) => kodeTes.indexOf(String(r[h.indexOf('KodeTes')]).trim()) >= 0, data.Subtes),
      soal: ganti('Soal', (r, h) => kodeSub.indexOf(String(r[h.indexOf('KodeSubtes')]).trim()) >= 0, data.Soal),
      // Norma: ganti juga kelompok di luar lembar Tes (mis. ASPEK) agar impor ulang tidak menggandakan baris.
      norma: data.Norma ? ganti('Norma', (r, h) => kodeNorma.indexOf(String(r[h.indexOf('KodeTes')]).trim()) >= 0, data.Norma) : 0,
    };
    if (data.Aspek && data.Aspek.length) n.aspek = ganti('Aspek', () => true, data.Aspek);
    setProp_('VERSI_BANK', String(Date.now()));
    return n;
  });
}

// Gambar soal "file:nama.png" dicari di folder Drive (properti GAMBAR_FOLDER_ID, termasuk subfolder).
const NAMA_FOLDER_GAMBAR = 'Psikotes Online - Gambar Soal';
let petaGambarMemo_ = null;
function petaGambar_() {
  if (petaGambarMemo_ && petaGambarMemo_.v === versiBank_()) return petaGambarMemo_.d;
  const hasil = petaGambarBaca_();
  petaGambarMemo_ = { v: versiBank_(), d: hasil };
  return hasil;
}
function petaGambarBaca_() {
  if (typeof DriveApp === 'undefined') return {};
  let id = prop_('GAMBAR_FOLDER_ID');
  if (!id) {
    // Tanpa properti: cari folder bernama NAMA_FOLDER_GAMBAR di Drive pemilik skrip, lalu ingat ID-nya.
    if (cache_().get('GAMBAR:tidakada')) return {};
    const it = DriveApp.getFoldersByName(NAMA_FOLDER_GAMBAR);
    if (!it.hasNext()) { cache_().put('GAMBAR:tidakada', '1', 300); return {}; }
    id = it.next().getId();
    PropertiesService.getScriptProperties().setProperty('GAMBAR_FOLDER_ID', id);
  }
  const kunci = 'GAMBAR:' + versiBank_();
  const c = cacheAmbil_(kunci);
  if (c) return c;
  const peta = {};
  const jelajah = f => {
    const it = f.getFiles();
    while (it.hasNext()) { const x = it.next(); peta[x.getName()] = x.getId(); }
    const sub = f.getFolders();
    while (sub.hasNext()) jelajah(sub.next());
  };
  jelajah(DriveApp.getFolderById(id));
  cacheSimpan_(kunci, peta, 3600);
  return peta;
}
