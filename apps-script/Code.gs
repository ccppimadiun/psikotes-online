/**
 * PSIKOTES ONLINE TARUNA — backend API (Google Apps Script, terikat ke satu Google Sheet).
 *
 * Halaman web (frontend) di-hosting di GitHub Pages dan memanggil skrip ini lewat POST (JSON).
 * Data taruna dibaca dari lembar "Database Taruna" milik aplikasi Reservasi Konseling
 * (atur properti skrip DB_SHEET_ID = ID spreadsheet reservasi).
 *
 * Fungsi yang dijalankan sekali dari editor:
 *   setup()            -> membuat lembar, contoh tes, dan akun psikolog awal
 *   cekDatabaseTaruna() -> memeriksa kolom Database Taruna yang terbaca
 */

// ===================== PENGATURAN =====================
const TZ = 'Asia/Jakarta';
const VERSI = '1.0.0';
const JAM_TOKEN_TARUNA = 12;      // masa berlaku login taruna
const HARI_TOKEN_ADMIN = 7;       // masa berlaku login psikolog
const TENGGANG_MS = 45 * 1000;    // toleransi jaringan setelah waktu subtes habis
const BATAS_TANPA_WAKTU_MS = 3 * 3600 * 1000; // subtes tanpa batas waktu tetap ditutup setelah 3 jam
const LEMBAR_DATABASE = 'Database Taruna';
const KUNCI_DB = 'DB2'; // kunci cache Database Taruna (naikkan bila isi barisnya berubah)
const KATEGORI_TES = ['Inteligensi', 'Sikap Kerja', 'Kepribadian', 'Kepemimpinan'];
const JENIS_SUBTES = ['PG', 'ISIAN', 'PASANGAN', 'LIKERT', 'MOSTLEAST', 'KRAEPELIN', 'PAULI'];
const JENIS_ANGKA = ['KRAEPELIN', 'PAULI']; // deret angka dibuat otomatis, tanpa soal
// Peran akun dasbor: Admin = seluruh pengaturan aplikasi; Psikolog = mengawasi, mengisi psikogram, mengecek & mengambil hasil.
const PERAN = ['Admin', 'Psikolog'];

// Saran tujuan asesmen (sesi boleh diisi tujuan lain secara bebas).
const JENIS_ASESMEN = ['Asesmen Rutin Tahunan', 'Seleksi Pengurus Batalyon', 'Seleksi Pengurus Demustar',
  'Seleksi Pengurus Tibtar', 'Lainnya'];
// standar: layar penuh + deteksi pindah tab; layar: + wajib berbagi seluruh layar (cuplikan ke dasbor);
// seb: wajib Safe Exam Browser (mengunci aplikasi & tab lain).
const PENGAWASAN = ['standar', 'layar', 'seb'];
const SKALA_PSIKOGRAM = 5;
const REKOMENDASI = ['Sangat Disarankan', 'Disarankan', 'Dipertimbangkan', 'Kurang Disarankan', 'Tidak Disarankan'];

const LEMBAR = {
  Psikolog: ['Kode', 'Nama', 'PIN', 'Aktif', 'Peran'],
  Tes: ['KodeTes', 'NamaTes', 'Kategori', 'Keterangan', 'Aktif', 'Pengaturan'],
  // Aspek psikogram (sama dengan laporan seleksi penerimaan). Rumus: sumber saran otomatis, mis. "IST:IST-WA,IST:IST-AN".
  Aspek: ['Kode', 'Nama', 'Kelompok', 'Urutan', 'Rumus', 'Keterangan'],
  // Psikogram per taruna per asesmen (impor seleksi penerimaan + hasil asesmen online yang divalidasi psikolog).
  Psikogram: ['Id', 'NIT', 'Nama', 'Angkatan', 'Sumber', 'Jenis', 'Tanggal', 'IQ', 'Aspek', 'Rekomendasi', 'Catatan',
    'Lainnya', 'KodeSesi', 'DiisiOleh', 'Diperbarui'],
  Subtes: ['KodeTes', 'KodeSubtes', 'Urutan', 'NamaSubtes', 'Jenis', 'DurasiDetik', 'Instruksi',
    'Materi', 'MateriDetik', 'Acak', 'Pengaturan'],
  Soal: ['KodeSubtes', 'No', 'Contoh', 'Teks', 'Gambar', 'A', 'B', 'C', 'D', 'E', 'Kunci', 'Skala', 'SkalaKurang', 'F', 'G', 'H'],
  // Keterangan: teks tafsiran untuk rentang skor itu (mis. tafsiran skala MMPI), tampil di profil dan saran psikogram.
  Norma: ['KodeTes', 'Skala', 'Kelompok', 'Min', 'Max', 'Nilai', 'Kategori', 'Keterangan'],
  Sesi: ['KodeSesi', 'Nama', 'Token', 'Baterai', 'Mulai', 'Selesai', 'Tingkat', 'Prodi', 'Aktif', 'Dibuat', 'DibuatOleh',
    'Jenis', 'DaftarNIT', 'Pengawasan', 'DetikCuplikan', 'Lokasi', 'Pratinjau'],
  Peserta: ['Id', 'KodeSesi', 'NIT', 'Nama', 'Prodi', 'Tingkat', 'Kelas', 'JK', 'Masuk', 'Status', 'Progres',
    'Pelanggaran', 'Terakhir', 'Perangkat', 'Log', 'Usia', 'Angkatan'],
  Jawaban: ['Id', 'KodeSesi', 'NIT', 'KodeSubtes', 'Mulai', 'Selesai', 'Jawaban', 'Skor', 'DurasiDetik', 'Pelanggaran'],
  Hasil: ['Id', 'KodeSesi', 'NIT', 'Nama', 'Prodi', 'Tingkat', 'KodeTes', 'Skala', 'Mentah', 'Nilai', 'Kategori', 'Dihitung'],
};

// ===================== PINTU MASUK API =====================
function doGet() {
  return json_({ ok: true, aplikasi: 'Psikotes Online Taruna', versi: VERSI });
}

function doPost(e) {
  let hasil;
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const f = API_[d.aksi];
    if (!f) throw new Error('Aksi tidak dikenal: ' + d.aksi);
    const w = Date.now();
    hasil = { ok: true, data: f(d) };
    if (d.aksi === 'adminData') jejak_('adminData: total ' + (Date.now() - w) + ' ms');
  } catch (err) {
    hasil = { ok: false, galat: String((err && err.message) || err) };
  }
  return json_(hasil);
}

const API_ = {
  // taruna
  masuk: masuk, bukaSubtes: bukaSubtes, mulaiSubtes: mulaiSubtes, simpan: simpan, selesaiSubtes: selesaiSubtes,
  layar: kirimLayar,
  // psikolog
  adminMasuk: adminMasuk, adminData: adminData, simpanSesi: simpanSesi, pantau: pantau, hasilSesi: hasilSesi,
  detailPeserta: detailPeserta, resetSubtes: resetSubtes, bukaKunci: bukaKunci, hitungUlang: hitungUlang,
  eksporSheet: eksporSheet, bersihkanCache: bersihkanCache, gantiPin: gantiPin,
  daftarAkun: daftarAkun, simpanAkun: simpanAkun, hapusTes: hapusTes,
  layarSesi: layarSesi, layarPeserta: layarPeserta,
  riwayatTaruna: riwayatTaruna, simpanPsikogram: simpanPsikogram, imporPsikogram: imporPsikogram,
  rekapPsikogram: rekapPsikogram, cariTarunaAdmin: cariTarunaAdmin, imporBank: imporBank, diagnosa: diagnosa,
  unggahGambar: unggahGambar, infoUndangan: infoUndangan, kirimUndangan: kirimUndangan, gantiTeksSoal: gantiTeksSoal, perbaruiPetunjuk: perbaruiPetunjuk,
};

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// ===================== API TARUNA =====================
// Masuk dengan NIT + token sesi (dibacakan pengawas). Satu akun terkunci ke satu perangkat.
function masuk(d) {
  const nit = samaNit_(d.nit);
  const token = String(d.token || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const perangkat = String(d.perangkat || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 64);
  if (!nit || !token) throw new Error('Isi NIT dan token sesi.');
  if (!perangkat) throw new Error('Peramban tidak didukung. Gunakan Chrome versi terbaru.');

  const sesi = semuaSesi_().find(s => s.aktif && s.token === token);
  if (!sesi) throw new Error('Token sesi salah atau sesi belum dibuka pengawas.');
  const now = Date.now();
  if (sesi.mulai && now < sesi.mulai) throw new Error('Sesi belum dimulai. Dibuka pukul ' + waktu_(sesi.mulai) + ' WIB.');
  if (sesi.selesai && now > sesi.selesai) throw new Error('Sesi sudah ditutup.');

  let t = cariTaruna_(nit);
  if (!t && /^UJI/.test(nit) && prop_('IZINKAN_PESERTA_UJI') !== 'tidak') {
    t = { nit: nit, nama: 'Peserta Uji ' + nit, prodi: 'Uji Coba', tingkat: 0, kelas: '', jk: '' };
  }
  if (!t) throw new Error('NIT ' + nit + ' tidak ditemukan di Database Taruna (atau status tidak aktif). Hubungi pengawas.');
  if (!/^UJI/.test(nit)) {
    if (sesi.daftarNit.length) {
      if (sesi.daftarNit.indexOf(nit) < 0) throw new Error('NIT Anda tidak terdaftar sebagai peserta sesi ini.');
    } else {
      if (sesi.tingkat.length && sesi.tingkat.indexOf(String(t.tingkat)) < 0) throw new Error('Sesi ini bukan untuk tingkat Anda.');
      if (sesi.prodi.length && sesi.prodi.indexOf(t.prodi) < 0) throw new Error('Sesi ini bukan untuk program studi Anda.');
    }
  }
  if (sesi.pengawasan === 'seb') cekSeb_(d);

  const p = kunci_(() => {
    let p = peserta_(sesi.kode, nit);
    if (!p) {
      p = {
        Id: idPeserta_(sesi.kode, nit), KodeSesi: sesi.kode, NIT: nit, Nama: t.nama, Prodi: t.prodi, Tingkat: t.tingkat,
        Kelas: t.kelas, JK: t.jk, Masuk: new Date(), Status: 'Berjalan', Progres: {}, Pelanggaran: 0,
        Terakhir: new Date(), Perangkat: perangkat, Log: [], Usia: t.usia || '', Angkatan: t.angkatan || '',
      };
      simpanPeserta_(p, true);
    } else if (p.Perangkat && p.Perangkat !== perangkat) {
      throw new Error('Akun ini sedang dipakai di perangkat lain. Bila Anda berganti perangkat, minta pengawas membuka kunci.');
    } else if (!p.Perangkat) {
      p.Perangkat = perangkat;
      simpanPeserta_(p);
    }
    return p;
  });

  return {
    token: buatToken_({ j: 'T', s: sesi.kode, n: nit, d: perangkat, x: now + JAM_TOKEN_TARUNA * 3600000 }),
    peserta: { nama: p.Nama, nit: p.NIT, prodi: p.Prodi, tingkat: p.Tingkat, kelas: p.Kelas },
    sesi: { kode: sesi.kode, nama: sesi.nama, jenis: sesi.jenis, pengawasan: sesi.pengawasan, detikCuplikan: sesi.detikCuplikan, pratinjau: !!sesi.pratinjau },
    urutan: daftarUrutan_(sesi, p),
  };
}

// Safe Exam Browser: wajib dibuka dari SEB. Bila properti SEB_CONFIG_KEY diisi (Config Key dari SEB Config Tool),
// kunci konfigurasi juga diperiksa: SafeExamBrowser.security.configKey = SHA256(URL halaman + Config Key).
function cekSeb_(d) {
  const seb = d.seb || {};
  if (!seb.ada) throw new Error('Sesi ini wajib dikerjakan dengan aplikasi Safe Exam Browser. Buka berkas konfigurasi .seb yang dibagikan pengawas.');
  const kunci = prop_('SEB_CONFIG_KEY');
  if (!kunci) return;
  const harap = hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(seb.url || '') + kunci, Utilities.Charset.UTF_8));
  if (String(seb.configKey || '').toLowerCase() !== harap) throw new Error('Konfigurasi Safe Exam Browser tidak sesuai. Gunakan berkas .seb resmi dari pengawas.');
}

// Instruksi + contoh soal (beserta kuncinya, agar taruna dapat mencoba). Belum menjalankan waktu.
function bukaSubtes(d) {
  const k = konteks_(d);
  const sub = subtesBerikut_(k, d.kode);
  const semua = soal_(sub.kode);
  const prog = k.p.Progres[sub.kode] || {};
  return {
    kode: sub.kode, nama: sub.nama, namaTes: sub.namaTes, kategori: sub.kategori, jenis: sub.jenis,
    durasi: durasiSubtes_(sub), instruksi: sub.instruksi, atur: sub.atur, materiDetik: sub.materiDetik,
    jumlahSoal: sub.jenis === 'KRAEPELIN' ? Number(sub.atur.lajur || 45) : sub.jenis === 'PAULI' ? Math.ceil(durasiSubtes_(sub) / intervalPauli_(sub)) : semua.filter(q => !q.contoh).length,
    contoh: semua.filter(q => q.contoh).map(q => soalPublik_(q, true)),
    sudahMulai: !!prog.mulai, pratinjau: !!k.sesi.pratinjau,
  };
}

// Menjalankan waktu (sekali saja; dipanggil ulang setelah muat ulang halaman akan melanjutkan sisa waktu).
function mulaiSubtes(d) {
  const k = konteks_(d);
  const sub = subtesBerikut_(k, d.kode);
  const now = Date.now();
  let prog = k.p.Progres[sub.kode];
  if (!prog || !prog.mulai) {
    prog = kunci_(() => {
      const p = peserta_(k.sesi.kode, k.o.n, true);
      const ada = p.Progres[sub.kode];
      if (ada && ada.mulai) return ada;
      const materiMs = sub.materi ? sub.materiDetik * 1000 : 0;
      // Sesi pratinjau: tanpa batas waktu (kecuali Kraepelin/Pauli yang berjalan per lajur).
      const dur = k.sesi.pratinjau && JENIS_ANGKA.indexOf(sub.jenis) < 0 ? 0 : durasiSubtes_(sub);
      const baru = { mulai: now, materiSampai: now + materiMs, batas: now + materiMs + (dur ? dur * 1000 : BATAS_TANPA_WAKTU_MS), tanpaWaktu: !dur };
      p.Progres[sub.kode] = baru;
      p.Terakhir = new Date();
      simpanPeserta_(p);
      return baru;
    });
  }
  if (now > prog.batas + TENGGANG_MS) {
    // Waktu sudah lewat (mis. taruna menutup halaman terlalu lama): tutup dengan jawaban tersimpan terakhir.
    const r = selesaiSubtes({ t: d.t, kode: sub.kode, jawaban: null, pelanggaran: d.pelanggaran });
    r.kadaluarsa = true;
    return r;
  }
  catatAktif_(k, sub.kode);
  const seed = seed_(k.sesi.kode + '|' + k.o.n + '|' + sub.kode);
  const out = {
    kode: sub.kode, jenis: sub.jenis, atur: sub.atur, nama: sub.nama, namaTes: sub.namaTes, kategori: sub.kategori,
    sisaMs: prog.batas - now, durasi: durasiSubtes_(sub), tanpaWaktu: !!prog.tanpaWaktu,
    wajibLengkap: !k.sesi.pratinjau && wajibLengkap_(sub), pratinjau: !!k.sesi.pratinjau,
    materiMs: Math.max(0, (prog.materiSampai || 0) - now), materi: now < (prog.materiSampai || 0) ? sub.materi : '',
    jawaban: cacheAmbil_(kunciJawaban_(k.p.Id, sub.kode)) || {},
  };
  if (sub.jenis === 'PAULI') {
    out.lajur = deretPauli_(sub, seed);
    out.interval = intervalPauli_(sub);
    out.jeda = jedaKraepelin_(sub);
  }
  if (sub.jenis === 'KRAEPELIN') {
    out.jeda = jedaKraepelin_(sub);
    out.lajur = deretKraepelin_(sub, seed);
    out.detik = Number(sub.atur.detik || 15);
    out.mulaiMs = now - prog.mulai;
  } else {
    let soal = soal_(sub.kode).filter(q => !q.contoh);
    if (sub.acak) soal = kocok_(soal, seed);
    out.soal = soal.map(q => soalPublik_(q, false));
  }
  return out;
}

// Simpan otomatis (ke cache, ringan). Jawaban final dikirim lewat selesaiSubtes.
function simpan(d) {
  const o = bacaToken_(d.t, 'T');
  const p = peserta_(o.s, o.n);
  if (!p || p.Perangkat !== o.d) throw new Error('Sesi login tidak berlaku lagi. Silakan masuk ulang.');
  const prog = p.Progres[d.kode];
  if (!prog || !prog.mulai || prog.selesai) throw new Error('Subtes tidak sedang dikerjakan.');
  const now = Date.now();
  if (now > prog.batas + TENGGANG_MS) return { habis: true };
  cacheSimpan_(kunciJawaban_(p.Id, d.kode), d.jawaban || {}, 21600);
  catatKejadian_(p.Id, d.kejadian);
  catatHidup_(p.Id, { k: d.kode, v: Number(d.pelanggaran) || 0 });
  return { sisaMs: prog.batas - now };
}

// Cuplikan layar dari taruna (mode pengawasan "layar"): disimpan di cache untuk dasbor; bukti pelanggaran
// disimpan ke Google Drive bila properti SIMPAN_BUKTI = ya.
function kirimLayar(d) {
  const o = bacaToken_(d.t, 'T');
  const p = peserta_(o.s, o.n);
  if (!p || p.Perangkat !== o.d) throw new Error('Sesi login tidak berlaku lagi. Silakan masuk ulang.');
  const g = String(d.gambar || '');
  if (g && !/^data:image\/jpeg;base64,/.test(g)) throw new Error('Format cuplikan tidak dikenal.');
  const now = Date.now();
  if (g && g.length < 95000) cache_().put('V:' + p.Id, JSON.stringify({ w: now, g: g, s: d.surface || '' }), 3600);
  catatKejadian_(p.Id, d.kejadian);
  catatHidup_(p.Id, { k: d.kode || '', v: Number(d.pelanggaran) || 0, b: d.berbagi === false ? 0 : 1 });
  if (g && d.bukti && prop_('SIMPAN_BUKTI') === 'ya') {
    try {
      const blob = Utilities.newBlob(Utilities.base64Decode(g.split(',')[1]), 'image/jpeg',
        samaNit_(p.NIT) + '-' + Utilities.formatDate(new Date(now), TZ, 'yyyyMMdd-HHmmss') + '.jpg');
      folderBukti_(p.KodeSesi).createFile(blob);
    } catch (e) { console.warn('Gagal menyimpan bukti: ' + e.message); }
  }
  return { ok: true };
}

function folderBukti_(kodeSesi) {
  const nama = 'Bukti Pengawasan Psikotes';
  const it = DriveApp.getFoldersByName(nama);
  const induk = it.hasNext() ? it.next() : DriveApp.createFolder(nama);
  const sub = induk.getFoldersByName(kodeSesi);
  return sub.hasNext() ? sub.next() : induk.createFolder(kodeSesi);
}

// Tanda "masih aktif" untuk dasbor pemantauan (cache, tanpa menulis lembar).
function catatHidup_(id, o) {
  const lama = parse_(cache_().get('L:' + id), {});
  cache_().put('L:' + id, JSON.stringify(Object.assign(lama, o, { w: Date.now() })), 21600);
}

// Catatan kejadian pengawasan: [{w: waktu ms, j: jenis, k: keterangan}], 100 terakhir di cache.
function catatKejadian_(id, daftar) {
  if (!Array.isArray(daftar) || !daftar.length) return;
  const lama = parse_(cache_().get('E:' + id), []);
  const baru = lama.concat(daftar.slice(0, 50).map(x => ({ w: Number(x.w) || Date.now(), j: String(x.j || '').slice(0, 40), k: String(x.k || '').slice(0, 80) })));
  cache_().put('E:' + id, JSON.stringify(baru.slice(-100)), 21600);
}
function gabungLog_(p) {
  const c = parse_(cache_().get('E:' + p.Id), []);
  const ada = {};
  const semua = (p.Log || []).concat(c).filter(x => { const k = x.w + x.j; if (ada[k]) return false; ada[k] = 1; return true; });
  return semua.sort((a, b) => a.w - b.w).slice(-200);
}

function selesaiSubtes(d) {
  const k = konteks_(d);
  const sub = k.urut.find(s => s.kode === d.kode);
  if (!sub) throw new Error('Subtes tidak ada di sesi ini.');
  const now = Date.now();
  const hasil = kunci_(() => {
    const p = peserta_(k.sesi.kode, k.o.n, true);
    const prog = p.Progres[sub.kode] || {};
    if (prog.selesai) return null;
    if (!prog.mulai) throw new Error('Subtes belum dimulai.');
    let jawaban = d.jawaban;
    if (!jawaban || typeof jawaban !== 'object' || now > prog.batas + 2 * TENGGANG_MS) {
      jawaban = cacheAmbil_(kunciJawaban_(p.Id, sub.kode)) || jawaban || {};
    }
    // Tes kepribadian/sikap (bukan inteligensi): semua butir wajib dijawab sebelum selesai, kecuali waktu habis.
    if (!k.sesi.pratinjau && wajibLengkap_(sub) && (prog.tanpaWaktu || now < prog.batas - 5000)) {
      const kosong = soal_(sub.kode).filter(q => !q.contoh && !terjawab_(sub.jenis, jawaban[q.no])).map(q => q.no);
      if (kosong.length) throw new Error('Masih ada ' + kosong.length + ' soal yang belum dijawab (nomor ' + kosong.slice(0, 10).join(', ') + (kosong.length > 10 ? ', …' : '') + '). Semua soal pada tes ini wajib dijawab.');
    }
    const skor = skorSubtes_(sub, jawaban, seed_(k.sesi.kode + '|' + k.o.n + '|' + sub.kode));
    const pel = Math.max(Number(p.Pelanggaran) || 0, Number(d.pelanggaran) || 0);
    tulisJawaban_({
      Id: p.Id + ':' + sub.kode, KodeSesi: p.KodeSesi, NIT: p.NIT, KodeSubtes: sub.kode,
      Mulai: new Date(prog.mulai), Selesai: new Date(now), Jawaban: JSON.stringify(jawaban), Skor: JSON.stringify(skor),
      DurasiDetik: Math.round((Math.min(now, prog.batas) - prog.mulai) / 1000), Pelanggaran: pel,
    });
    prog.selesai = now;
    p.Progres[sub.kode] = prog;
    p.Pelanggaran = pel;
    catatKejadian_(p.Id, d.kejadian);
    p.Log = gabungLog_(p);
    p.Terakhir = new Date();
    const tesSelesai = k.urut.filter(s => s.tes === sub.tes).every(s => (p.Progres[s.kode] || {}).selesai);
    if (k.urut.every(s => (p.Progres[s.kode] || {}).selesai)) p.Status = 'Selesai';
    simpanPeserta_(p);
    if (tesSelesai) hitungHasilTes_(p, sub.tes);
    return p;
  });
  cache_().remove(kunciJawaban_(k.p.Id, sub.kode));
  const p = hasil || peserta_(k.sesi.kode, k.o.n, true);
  const urutan = daftarUrutan_(k.sesi, p);
  return { urutan: urutan, semuaSelesai: urutan.every(u => u.status === 'selesai') };
}

// ===================== PENILAIAN =====================
// Wajib lengkap: subtes tes non-Inteligensi (kepribadian, kepemimpinan, sikap kerja) kecuali Kraepelin/Pauli.
// Pengaturan subtes "lengkap=ya" / "lengkap=tidak" mengganti aturan bawaan ini.
function wajibLengkap_(sub) {
  const a = String((sub.atur || {}).lengkap || '').toLowerCase();
  if (a) return /^(ya|y|1|true|wajib)$/.test(a);
  return JENIS_ANGKA.indexOf(sub.jenis) < 0 && String(sub.kategori || '') !== 'Inteligensi';
}
function terjawab_(jenis, v) {
  if (jenis === 'MOSTLEAST') return !!(v && v.m && v.l);
  return v !== undefined && v !== null && v !== '';
}

function skorSubtes_(sub, jaw, seed) {
  jaw = jaw || {};
  if (sub.jenis === 'KRAEPELIN') return skorKraepelin_(sub, jaw, seed);
  if (sub.jenis === 'PAULI') return skorPauli_(sub, jaw, seed);
  const soal = soal_(sub.kode).filter(q => !q.contoh);
  const skala = {};
  const tambah = (kode, v) => { if (kode) skala[kode] = (skala[kode] || 0) + v; };
  let dijawab = 0;
  if (sub.jenis === 'PG' && ya_(sub.atur.peta)) {
    // Inventori Ya/Tidak (mis. MMPI): Skala "A=L+F|B=K" → pilihan A menambah 1 ke skala L dan F, dst.
    // "skala=?,L,F,…" = daftar skala yang selalu dilaporkan; "kosong=?" = skala jumlah butir tak dijawab.
    String(sub.atur.skala || '').split(',').map(x => x.trim()).filter(Boolean).forEach(x => { skala[x] = 0; });
    let kosong = 0;
    soal.forEach(q => {
      const a = String(jaw[q.no] || '').toUpperCase();
      if (!a) { kosong++; return; }
      dijawab++;
      const peta = petaSkala_(q.skala);
      String(peta[a] || '').split('+').map(x => x.trim()).filter(Boolean).forEach(x => tambah(x, 1));
    });
    if (sub.atur.kosong) skala[String(sub.atur.kosong).trim()] = kosong;
  } else if (sub.jenis === 'PG' || sub.jenis === 'ISIAN') {
    skala[sub.kode] = 0;
    soal.forEach(q => {
      const a = jaw[q.no];
      if (a !== undefined && a !== null && a !== '') dijawab++;
      const nilai = sub.jenis === 'PG' ? nilaiPg_(q.kunci, a) : nilaiIsian_(q.kunci, a);
      tambah(sub.kode, nilai);
      if (q.skala) tambah(q.skala, nilai);
    });
  } else if (sub.jenis === 'PASANGAN') {
    soal.forEach(q => {
      const peta = petaSkala_(q.skala);
      Object.keys(peta).forEach(o => { if (!(peta[o] in skala)) skala[peta[o]] = 0; });
      const a = String(jaw[q.no] || '').toUpperCase();
      if (a) { dijawab++; tambah(peta[a], 1); }
    });
    // Pengaturan "konsistensi=1:151,7:157" → skala KONS = jumlah pasangan butir kembar yang dijawab sama (mis. EPPS).
    if (sub.atur.konsistensi) {
      skala.KONS = 0;
      String(sub.atur.konsistensi).split(',').forEach(x => {
        const p = x.split(':');
        const a = String(jaw[p[0]] || '').toUpperCase(), b = String(jaw[p[1]] || '').toUpperCase();
        if (a && a === b) skala.KONS++;
      });
    }
  } else if (sub.jenis === 'LIKERT') {
    const n = Number(sub.atur.skala || 5);
    soal.forEach(q => {
      const kode = q.skala || 'SKOR';
      if (!(kode in skala)) skala[kode] = 0;
      const v = Number(jaw[q.no]);
      if (v >= 1 && v <= n) { dijawab++; tambah(kode, String(q.kunci).trim() === '-' ? n + 1 - v : v); }
    });
  } else if (sub.jenis === 'MOSTLEAST') {
    const dim = {};
    soal.forEach(q => {
      const pm = petaSkala_(q.skala), pl = petaSkala_(q.skalaK || q.skala);
      Object.keys(pm).forEach(o => { dim[pm[o]] = 1; });
      Object.keys(pl).forEach(o => { dim[pl[o]] = 1; });
      const a = jaw[q.no] || {};
      if (a.m && a.l) dijawab++;
      if (a.m && pm[a.m]) tambah('M_' + pm[a.m], 1);
      if (a.l && pl[a.l]) tambah('L_' + pl[a.l], 1);
    });
    Object.keys(dim).filter(x => x && x !== '*').forEach(x => {
      skala['M_' + x] = skala['M_' + x] || 0;
      skala['L_' + x] = skala['L_' + x] || 0;
      skala['C_' + x] = skala['M_' + x] - skala['L_' + x];
    });
    Object.keys(skala).filter(x => /_\*$/.test(x)).forEach(x => delete skala[x]);
  }
  // Pengaturan subtes "tambah=Ds:1,Mi:2,E:-4" (konstanta koreksi, mis. MSDT) dan
  // "gabung=TO:Au+Co+Ba+E,RO:Mi+Co+Dv+E" (skala gabungan = jumlah skala lain).
  if (sub.atur.tambah) String(sub.atur.tambah).split(',').forEach(x => {
    const p = x.split(':');
    if (p[0] && !isNaN(Number(p[1]))) skala[p[0].trim()] = (skala[p[0].trim()] || 0) + Number(p[1]);
  });
  if (sub.atur.gabung) String(sub.atur.gabung).split(',').forEach(x => {
    const p = x.split(':');
    if (p[0] && p[1]) skala[p[0].trim()] = p[1].split('+').reduce((a, k) => a + (skala[k.trim()] || 0), 0);
  });
  Object.keys(skala).forEach(x => { skala[x] = Math.round(skala[x] * 100) / 100; });
  return { skala: skala, dijawab: dijawab, jumlah: soal.length };
}

// Kunci PG: "C", "B,D" (pilih lebih dari satu, harus tepat semuanya), atau berbobot "A=1|C=0.5".
function nilaiPg_(kunci, jawab) {
  const k = String(kunci || '').toUpperCase().replace(/\s/g, '');
  const a = String(jawab || '').toUpperCase().replace(/\s/g, '').split(',').filter(Boolean).sort().join(',');
  if (!k || !a) return 0;
  if (k.indexOf('=') >= 0) {
    const bobot = {};
    k.split('|').forEach(x => { const p = x.split('='); bobot[p[0]] = Number(p[1]) || 0; });
    return bobot[a] || 0;
  }
  return k.split(',').filter(Boolean).sort().join(',') === a ? 1 : 0;
}

// Kunci isian: "halaman=2|lembar=1" atau "150". Perbandingan tanpa spasi/tanda baca/huruf besar.
function nilaiIsian_(kunci, jawab) {
  const a = normIsian_(jawab);
  if (!a) return 0;
  let terbaik = 0;
  String(kunci || '').split('|').forEach(x => {
    const i = x.lastIndexOf('=');
    const kata = i > 0 && /^\s*\d+([.,]\d+)?\s*$/.test(x.slice(i + 1)) ? x.slice(0, i) : x;
    const nilai = kata === x ? 1 : Number(x.slice(i + 1).replace(',', '.'));
    const b = normIsian_(kata);
    const sama = b === a || (/^-?[\d.]+$/.test(a) && /^-?[\d.]+$/.test(b) && Math.abs(Number(a) - Number(b)) <= 1e-4 + 1e-4 * Math.abs(Number(b)));
    if (sama) terbaik = Math.max(terbaik, nilai);
  });
  return terbaik;
}
function normIsian_(s) {
  let t = String(s === undefined || s === null ? '' : s).toLowerCase().trim();
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // 6.000 = enam ribu
  if (/^-?[.,]\d+$/.test(t)) t = t.replace(/^(-?)/, '$10'); // .33 = 0.33
  if (/^-?\d+([.,]\d+)?$/.test(t)) return String(Number(t.replace(',', '.')));
  const pecahan = t.match(/^(-?\d+)\s*\/\s*(\d+)$/);
  if (pecahan && Number(pecahan[2])) return String(Number(pecahan[1]) / Number(pecahan[2]));
  return t.replace(/[^a-z0-9]/g, '');
}

// "A=Ach|B=Def" -> {A:'Ach', B:'Def'}
function petaSkala_(s) {
  const m = {};
  String(s || '').split('|').forEach(x => {
    const p = x.split('=');
    if (p.length === 2 && p[0].trim()) m[p[0].trim().toUpperCase()] = p[1].trim();
  });
  return m;
}

// Kraepelin/Pauli: deret angka dibuat dari seed (sama di server & saat penilaian ulang).
function deretKraepelin_(sub, seed) {
  const lajur = Number(sub.atur.lajur || 45), baris = Number(sub.atur.baris || 60);
  const r = acak_(seed), out = [];
  for (let j = 0; j < lajur; j++) {
    let s = '';
    for (let i = 0; i < baris; i++) s += String(1 + Math.floor(r() * 9));
    out.push(s);
  }
  return out;
}

// Jawaban: { "0": "73915...", "1": "..." } (urutan jawaban dari bawah ke atas per lajur).
function skorKraepelin_(sub, jaw, seed) {
  const deret = deretKraepelin_(sub, seed);
  const n = [], salah = [];
  deret.forEach((d, j) => {
    const a = String(jaw[j] || jaw[String(j)] || '');
    let e = 0;
    for (let i = 0; i < a.length && i < d.length - 1; i++) {
      // Penjumlahan dari bawah: angka ke-(L-1-i) dan ke-(L-2-i).
      const x = Number(d[d.length - 1 - i]), y = Number(d[d.length - 2 - i]);
      if (Number(a[i]) !== (x + y) % 10) e++;
    }
    n.push(Math.min(a.length, d.length - 1));
    salah.push(e);
  });
  const L = n.length, rata = n.reduce((a, b) => a + b, 0) / (L || 1);
  // Kecenderungan (slope regresi linear jumlah jawaban terhadap nomor lajur).
  const xm = (L - 1) / 2;
  let sxy = 0, sxx = 0;
  n.forEach((v, i) => { sxy += (i - xm) * (v - rata); sxx += (i - xm) * (i - xm); });
  const totalSalah = salah.reduce((a, b) => a + b, 0), total = n.reduce((a, b) => a + b, 0);
  const bulat = v => Math.round(v * 100) / 100;
  return {
    skala: {
      PANKER: bulat(rata),                              // kecepatan kerja
      TIANKER: totalSalah,                              // ketelitian (jumlah salah)
      JANKER: L ? Math.max.apply(null, n) - Math.min.apply(null, n) : 0, // keajegan (rentang)
      HANKER: bulat(sxx ? sxy / sxx : 0),               // ketahanan (arah grafik)
      TOTAL_JAWAB: total, TOTAL_SALAH: totalSalah,
      PERSEN_BENAR: total ? bulat(100 * (total - totalSalah) / total) : 0,
    },
    lajur: n, salah: salah, dijawab: total, jumlah: L,
  };
}

// ----- Pauli -----
// Deret: banyak kolom angka yang dikerjakan berurutan dari ATAS ke bawah tanpa perintah pindah.
// Pengaturan "baris=51;kolom=150;interval=180;koreksi=13-20;jeda=1.5":
//   baris 51 angka = 50 penjumlahan per kolom; interval = detik antarperintah GARIS (60 menit / 3 menit = 20 garis);
//   koreksi = kolom yang diperiksa kesalahannya; jeda = detik ketikan dikunci setelah perintah GARIS.
function intervalPauli_(s) { return Math.max(30, Number(s.atur.interval || 180)); }
function deretPauli_(sub, seed) {
  return deretKraepelin_({ atur: { lajur: Number(sub.atur.kolom || 150), baris: Number(sub.atur.baris || 51) } }, seed + 7);
}
function koreksiPauli_(sub) {
  const m = String(sub.atur.koreksi || '13-20').match(/(\d+)\s*-\s*(\d+)/);
  return m ? [Number(m[1]), Number(m[2])] : [13, 20];
}
// Jawaban: { "0": "5381...", "1": ... } per kolom (dari atas), "ga": jumlah jawaban kumulatif saat perintah GARIS
// (dicatat sistem), "gm": jumlah jawaban kumulatif saat taruna menekan GARIS (null bila tidak menekan).
function skorPauli_(sub, jaw, seed) {
  const deret = deretPauli_(sub, seed);
  const kor = koreksiPauli_(sub);
  let total = 0, salah = 0, dikoreksi = 0;
  const salahKe = []; // posisi kumulatif jawaban yang salah (hanya kolom yang dikoreksi)
  deret.forEach((d, j) => {
    const a = String(jaw[j] || jaw[String(j)] || '');
    const n = Math.min(a.length, d.length - 1);
    if (j + 1 >= kor[0] && j + 1 <= kor[1]) {
      dikoreksi += n;
      for (let i = 0; i < n; i++) {
        if (Number(a[i]) !== (Number(d[i]) + Number(d[i + 1])) % 10) { salah++; salahKe.push(total + i); }
      }
    }
    total += n;
  });
  const nInt = Math.ceil(durasiSubtes_(sub) / intervalPauli_(sub));
  const ga = Array.isArray(jaw.ga) ? jaw.ga.map(Number) : [];
  const gm = Array.isArray(jaw.gm) ? jaw.gm : [];
  // Batas tiap interval: garis buatan taruna bila ada, selain itu catatan sistem; interval terakhir = akhir tes.
  const batas = [];
  let terlewat = 0;
  for (let i = 0; i < nInt - 1; i++) {
    const m = gm[i] === null || gm[i] === undefined || gm[i] === '' ? null : Number(gm[i]);
    if (m === null && i < ga.length) terlewat++;
    batas.push(m !== null ? m : i < ga.length ? ga[i] : total);
  }
  batas.push(total);
  const n = [], salahInt = [];
  let awal = 0;
  batas.forEach(b => {
    const akhir = Math.max(awal, Math.min(total, b));
    n.push(akhir - awal);
    salahInt.push(salahKe.filter(x => x >= awal && x < akhir).length);
    awal = akhir;
  });
  const L = n.length, rata = L ? total / L : 0;
  const xm = (L - 1) / 2;
  let sxy = 0, sxx = 0;
  n.forEach((v, i) => { sxy += (i - xm) * (v - rata); sxx += (i - xm) * (i - xm); });
  const simpang = L ? n.reduce((a, v) => a + Math.abs(v - rata), 0) / L : 0;
  const bulat = v => Math.round(v * 100) / 100;
  return {
    skala: {
      JUMLAH: total,                                   // kuantitas kerja
      RATA: bulat(rata),                               // rata-rata per interval
      SALAH: salah,                                    // ketelitian (kolom yang dikoreksi saja)
      DIKOREKSI: dikoreksi,                            // jumlah jawaban pada kolom yang dikoreksi
      PERSEN_SALAH: dikoreksi ? bulat(100 * salah / dikoreksi) : 0,
      SIMPANGAN: bulat(simpang),                       // keajegan (rata-rata simpangan antarinterval)
      ARAH: bulat(sxx ? sxy / sxx : 0),                // ketahanan (arah grafik)
      TERTINGGI: L ? Math.max.apply(null, n) : 0, TERENDAH: L ? Math.min.apply(null, n) : 0,
      GARIS_TERLEWAT: terlewat,
    },
    lajur: n, salah: salahInt, dijawab: total, jumlah: L, pauli: true,
  };
}

// Menggabungkan skor semua subtes satu tes, menerapkan norma, dan menulis ke lembar Hasil.
function hitungHasilTes_(p, kodeTes) {
  const b = bank_();
  const subs = b.subtes.filter(s => s.tes === kodeTes);
  const jaw = jawabanPeserta_(p.Id);
  const skala = {}, urut = [];
  subs.forEach(s => {
    const j = jaw[s.kode];
    if (!j || !j.Skor) return;
    const sk = JSON.parse(j.Skor).skala || {};
    Object.keys(sk).forEach(x => {
      if (!(x in skala)) { skala[x] = 0; urut.push(x); }
      skala[x] += sk[x];
    });
  });
  // Pengaturan tes "koreksi=Hs:K,Pd:K" → Hs += Nilai Norma skala "Hs+K" untuk skor K (mis. koreksi K MMPI).
  const tesIni = bank_().tes.find(t => t.kode === kodeTes) || { atur: {} };
  if ((tesIni.atur || {}).koreksi) String(tesIni.atur.koreksi).split(',').forEach(x => {
    const q = x.split(':').map(y => y.trim());
    if (!q[0] || !q[1] || !(q[0] in skala) || !(q[1] in skala)) return;
    const n = terapkanNorma_(kodeTes, q[0] + '+' + q[1], skala[q[1]], p);
    if (n && n.nilai !== '' && !isNaN(Number(n.nilai))) skala[q[0]] += Number(n.nilai);
  });
  const pgSaja = subs.length > 1 && subs.every(s => s.jenis === 'PG' || s.jenis === 'ISIAN');
  if (pgSaja) { skala.TOTAL = subs.reduce((a, s) => a + (skala[s.kode] || 0), 0); urut.push('TOTAL'); }
  const sh = sh_('Hasil');
  const v = sh.getDataRange().getValues();
  for (let i = v.length - 1; i >= 1; i--) if (v[i][0] === p.Id && v[i][6] === kodeTes) sh.deleteRow(i + 1);
  const now = new Date();
  const normaSkala = {};
  const baris = urut.map(x => {
    const n = terapkanNorma_(kodeTes, x, skala[x], p);
    normaSkala[x] = n;
    return [p.Id, p.KodeSesi, p.NIT, p.Nama, p.Prodi, p.Tingkat, kodeTes, x, Math.round(skala[x] * 100) / 100,
      n ? n.nilai : '', n ? n.kategori : '', now];
  });
  // IQ (Pengaturan tes "iq=sw": jumlah nilai baku/SW semua subtes, seperti IST; "iq=total": skor mentah total, seperti CFIT).
  const tes = b.tes.find(t => t.kode === kodeTes) || { atur: {} };
  const caraIq = String((tes.atur || {}).iq || '').toLowerCase();
  if (caraIq) {
    let dasar = null;
    if (caraIq === 'total') dasar = skala.TOTAL !== undefined ? skala.TOTAL : subs.reduce((a, s) => a + (skala[s.kode] || 0), 0);
    if (caraIq === 'sw') {
      const sw = subs.map(s => normaSkala[s.kode] ? Number(normaSkala[s.kode].nilai) : NaN);
      if (sw.every(x => !isNaN(x))) dasar = sw.reduce((a, x) => a + x, 0);
    }
    // "iq=gesamt" (IST): jumlah RW semua subtes → SW Gesamt menurut usia (Norma skala GESAMT) → IQ (Norma skala IQ).
    if (caraIq === 'gesamt') {
      const rw = subs.reduce((a, s) => a + (skala[s.kode] || 0), 0);
      const g = terapkanNorma_(kodeTes, 'GESAMT', rw, p);
      baris.push([p.Id, p.KodeSesi, p.NIT, p.Nama, p.Prodi, p.Tingkat, kodeTes, 'GESAMT', rw, g ? g.nilai : '', g ? g.kategori : '', now]);
      if (g && g.nilai !== '' && !isNaN(Number(g.nilai))) dasar = Number(g.nilai);
    }
    if (dasar !== null) {
      const n = terapkanNorma_(kodeTes, 'IQ', dasar, p);
      baris.push([p.Id, p.KodeSesi, p.NIT, p.Nama, p.Prodi, p.Tingkat, kodeTes, 'IQ', dasar, n ? n.nilai : '', n ? n.kategori : '', now]);
    }
  }
  if (baris.length) sh.getRange(sh.getLastRow() + 1, 1, baris.length, baris[0].length).setValues(baris);
}

function terapkanNorma_(kodeTes, skala, mentah, p) {
  const cocok = norma_().filter(r => r.tes === kodeTes && r.skala === skala && mentah >= r.min && mentah <= r.max);
  const kelompok = ['Tingkat ' + p.Tingkat, String(p.Prodi), String(p.JK)].filter(Boolean);
  const usia = Number(p.Usia) || 0;
  const cocokKelompok = k => {
    const u = String(k).match(/^usia\s*(\d+)\s*-\s*(\d+)/i);
    if (u) return usia >= Number(u[1]) && usia <= Number(u[2]);
    return kelompok.indexOf(k) >= 0;
  };
  const khusus = cocok.find(r => r.kelompok && cocokKelompok(r.kelompok));
  const umum = cocok.find(r => !r.kelompok);
  const r = khusus || umum;
  return r ? { nilai: r.nilai, kategori: r.kategori, keterangan: r.keterangan || '' } : null;
}

// ===================== API PSIKOLOG =====================
function adminMasuk(d) {
  const kode = String(d.kode || '').trim().toUpperCase();
  const rows = baca_('Psikolog');
  const r = rows.find(x => String(x.Kode).trim().toUpperCase() === kode && ya_(x.Aktif === '' ? 'ya' : x.Aktif));
  if (!r || !cekPin_(r.PIN, d.pin)) { Utilities.sleep(800); throw new Error('Kode atau PIN salah.'); }
  if (!/^h1\$/.test(String(r.PIN))) perbarui_('Psikolog', r._row, { PIN: hashPin_(String(r.PIN)) });
  const peran = peran_(r.Peran);
  return {
    token: buatToken_({ j: 'A', k: kode, p: peran, x: Date.now() + HARI_TOKEN_ADMIN * 86400000 }),
    nama: r.Nama, kode: kode, peran: peran, pinBawaan: String(d.pin) === '123456',
  };
}

function gantiPin(d) {
  const a = admin_(d);
  if (!/^\d{6,}$/.test(String(d.pinBaru || ''))) throw new Error('PIN baru minimal 6 angka.');
  const r = baca_('Psikolog').find(x => String(x.Kode).trim().toUpperCase() === a.k);
  if (!r || !cekPin_(r.PIN, d.pinLama)) throw new Error('PIN lama salah.');
  perbarui_('Psikolog', r._row, { PIN: hashPin_(String(d.pinBaru)) });
  return true;
}

// ----- Akun dasbor (khusus Admin) -----
function daftarAkun(d) {
  adminSaja_(d);
  return baca_('Psikolog').filter(r => String(r.Kode).trim()).map(r => ({
    kode: String(r.Kode).trim().toUpperCase(), nama: String(r.Nama || ''), peran: peran_(r.Peran),
    aktif: ya_(r.Aktif === '' ? 'ya' : r.Aktif), pinBawaan: String(r.PIN) === '123456' || cekPin_(r.PIN, '123456'),
  }));
}
function simpanAkun(d) {
  const a = adminSaja_(d);
  perbaruiValidasi_();
  const x = d.akun || {};
  const kode = String(x.kode || '').trim().toUpperCase().replace(/[^A-Z0-9_.-]/g, '');
  if (kode.length < 3) throw new Error('Kode akun minimal 3 huruf/angka.');
  if (!String(x.nama || '').trim()) throw new Error('Nama wajib diisi.');
  const peran = PERAN.indexOf(x.peran) >= 0 ? x.peran : 'Psikolog';
  if (x.pin && !/^\d{6,}$/.test(String(x.pin))) throw new Error('PIN minimal 6 angka.');
  return kunci_(() => {
    const rows = baca_('Psikolog');
    const ada = rows.find(r => String(r.Kode).trim().toUpperCase() === kode);
    const aktif = x.aktif !== false;
    // Jangan sampai tidak ada Admin aktif yang tersisa.
    const adminLain = rows.filter(r => String(r.Kode).trim().toUpperCase() !== kode && peran_(r.Peran) === 'Admin' && ya_(r.Aktif === '' ? 'ya' : r.Aktif));
    if ((peran !== 'Admin' || !aktif) && !adminLain.length) throw new Error('Harus tersisa minimal satu akun Admin yang aktif.');
    if (kode === a.k && (peran !== 'Admin' || !aktif)) throw new Error('Anda tidak dapat menurunkan peran atau menonaktifkan akun yang sedang dipakai.');
    const isi = { Kode: kode, Nama: String(x.nama).trim(), Peran: peran, Aktif: aktif ? 'Ya' : 'Tidak' };
    if (x.pin) isi.PIN = hashPin_(String(x.pin));
    if (ada) { perbarui_('Psikolog', ada._row, isi); return { kode: kode, baru: false }; }
    if (!x.pin) throw new Error('Akun baru wajib diberi PIN awal (min. 6 angka).');
    tulisBaris_('Psikolog', isi);
    return { kode: kode, baru: true };
  });
}

// Menghapus satu tes beserta subtes, soal, dan normanya dari bank (khusus Admin).
function hapusTes(d) {
  adminSaja_(d);
  const kodeTes = String(d.kodeTes || '').trim();
  const b = bank_();
  if (!b.tes.find(t => t.kode === kodeTes)) throw new Error('Tes ' + kodeTes + ' tidak ditemukan.');
  const dipakai = semuaSesi_().filter(x => x.aktif && x.baterai.indexOf(kodeTes) >= 0);
  if (dipakai.length) throw new Error('Tes masih dipakai sesi yang dibuka: ' + dipakai.map(x => x.nama).join(', ') + '. Tutup sesi itu atau keluarkan tes ini dari sesinya dahulu.');
  const subs = b.subtes.filter(s => s.tes === kodeTes).map(s => s.kode);
  return kunci_(() => {
    const buang = (nama, kolom, nilai) => {
      const sh = sh_(nama);
      if (sh.getLastRow() < 2) return 0;
      const h = header_(sh), i = h.indexOf(kolom);
      const v = sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getValues();
      const sisa = v.filter(r => nilai.indexOf(String(r[i]).trim()) < 0);
      sh.getRange(2, 1, v.length, h.length).clearContent();
      if (sisa.length) sh.getRange(2, 1, sisa.length, h.length).setValues(sisa);
      return v.length - sisa.length;
    };
    const n = { tes: buang('Tes', 'KodeTes', [kodeTes]), subtes: buang('Subtes', 'KodeTes', [kodeTes]),
      soal: buang('Soal', 'KodeSubtes', subs), norma: buang('Norma', 'KodeTes', [kodeTes]) };
    setProp_('VERSI_BANK', String(Date.now()));
    return n;
  });
}

// Perbaikan teks soal per sel (salah ketik): d.daftar = [{subtes, no, contoh, kolom, cari, ganti}].
// Hanya mengganti potongan `cari` yang persis ada di sel itu; d.coba = true untuk pratinjau tanpa menulis.
function gantiTeksSoal(d) {
  adminSaja_(d);
  const daftar = Array.isArray(d.daftar) ? d.daftar : [];
  if (!daftar.length || daftar.length > 500) throw new Error('Daftar perbaikan kosong atau terlalu banyak (maks. 500).');
  const bolehKolom = ['Teks', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  return kunci_(() => {
    const sh = sh_('Soal');
    if (sh.getLastRow() < 2) throw new Error('Lembar Soal kosong.');
    const h = header_(sh), v = sh.getRange(2, 1, sh.getLastRow() - 1, h.length).getValues();
    const iS = h.indexOf('KodeSubtes'), iN = h.indexOf('No'), iC = h.indexOf('Contoh');
    const ubah = {}, hasil = [];
    daftar.forEach((x, k) => {
      const kolom = String(x.kolom || ''), cari = String(x.cari || ''), ganti = String(x.ganti === undefined ? '' : x.ganti);
      const iK = h.indexOf(kolom);
      if (bolehKolom.indexOf(kolom) < 0 || iK < 0 || !cari) { hasil.push({ k: k, status: 'kolom/isi tidak sah' }); return; }
      const baris = v.findIndex(r => String(r[iS]).trim() === String(x.subtes).trim() &&
        String(r[iN]).trim() === String(x.no).trim() && ya_(r[iC]) === !!x.contoh);
      if (baris < 0) { hasil.push({ k: k, status: 'butir tidak ditemukan' }); return; }
      const kunciSel = baris + ':' + iK;
      const lama = kunciSel in ubah ? ubah[kunciSel] : String(v[baris][iK]);
      if (ganti.indexOf(cari) >= 0 && lama.indexOf(ganti) >= 0) { hasil.push({ k: k, status: 'sudah benar' }); return; }
      if (lama.indexOf(cari) < 0) { hasil.push({ k: k, status: lama.indexOf(ganti) >= 0 && ganti ? 'sudah benar' : 'teks tidak cocok' }); return; }
      ubah[kunciSel] = lama.split(cari).join(ganti);
      hasil.push({ k: k, status: 'diganti' });
    });
    const n = Object.keys(ubah).length;
    if (!d.coba && n) {
      Object.keys(ubah).forEach(s => { const p = s.split(':').map(Number); sh.getRange(p[0] + 2, p[1] + 1).setValue(ubah[s]); });
      setProp_('VERSI_BANK', String(Date.now()));
    }
    return { sel: n, ditulis: !d.coba && n > 0, hasil: hasil };
  });
}

// Perbarui petunjuk satu subtes dan (bila d.contoh berupa larik) ganti seluruh soal contohnya.
// d = {subtes, instruksi, contoh: [{No, Teks, Gambar, A..H, Kunci}]}. Soal utama tidak disentuh.
function perbaruiPetunjuk(d) {
  adminSaja_(d);
  const kode = String(d.subtes || '').trim(), teks = String(d.instruksi || '').trim();
  if (!kode || !teks) throw new Error('Kode subtes dan teks petunjuk wajib diisi.');
  if (!bank_().subtes.find(s => s.kode === kode)) throw new Error('Subtes ' + kode + ' tidak ditemukan.');
  return kunci_(() => {
    const ss = sh_('Subtes'), hs = header_(ss), vs = ss.getRange(2, 1, ss.getLastRow() - 1, hs.length).getValues();
    const b = vs.findIndex(r => String(r[hs.indexOf('KodeSubtes')]).trim() === kode);
    ss.getRange(b + 2, hs.indexOf('Instruksi') + 1).setValue(teks);
    let contoh = null;
    if (Array.isArray(d.contoh)) {
      const so = sh_('Soal'), h = header_(so), iS = h.indexOf('KodeSubtes'), iC = h.indexOf('Contoh');
      const v = so.getLastRow() > 1 ? so.getRange(2, 1, so.getLastRow() - 1, h.length).getValues() : [];
      for (let i = v.length - 1; i >= 0; i--) if (String(v[i][iS]).trim() === kode && ya_(v[i][iC])) so.deleteRow(i + 2);
      d.contoh.forEach((q, i) => tulisBaris_('Soal', Object.assign({}, q, { KodeSubtes: kode, No: q.No || 'C' + (i + 1), Contoh: 'Ya' })));
      contoh = d.contoh.length;
    }
    setProp_('VERSI_BANK', String(Date.now()));
    return { subtes: kode, contoh: contoh };
  });
}

function adminData(d) {
  const a = admin_(d);
  migrasiTafsir_();
  const peranSaya = a.p;
  const w0 = Date.now(), lap = n => jejak_('adminData: ' + n + ' ' + (Date.now() - w0) + ' ms');
  const b = bank_();
  lap('bank');
  const peserta = baca_('Peserta');
  lap('peserta');
  const sesi = semuaSesi_().map(s => {
    const ps = peserta.filter(p => p.KodeSesi === s.kode);
    return Object.assign({}, s, { peserta: ps.length, selesaiPeserta: ps.filter(p => p.Status === 'Selesai').length });
  }).sort((x, y) => (y.dibuat || 0) - (x.dibuat || 0));
  lap('sesi');
  const tes = b.tes.map(t => {
    const subs = b.subtes.filter(s => s.tes === t.kode).map(s => {
      const q = soal_(s.kode);
      const utama = q.filter(x => !x.contoh);
      const pr = [];
      if (JENIS_SUBTES.indexOf(s.jenis) < 0) pr.push('Jenis "' + s.jenis + '" tidak dikenal');
      if (JENIS_ANGKA.indexOf(s.jenis) < 0 && !utama.length) pr.push('Belum ada soal');
      if (s.jenis === 'PG' && !ya_(s.atur.peta) && utama.some(x => !x.kunci)) pr.push(utama.filter(x => !x.kunci).length + ' soal belum ada kunci');
      if (s.jenis === 'ISIAN' && utama.some(x => !x.kunci)) pr.push(utama.filter(x => !x.kunci).length + ' soal belum ada kunci');
      if ((s.jenis === 'PASANGAN' || s.jenis === 'MOSTLEAST') && utama.some(x => String(x.skala).trim() !== '-' && !Object.keys(petaSkala_(x.skala)).length)) pr.push('Ada soal tanpa pemetaan skala');
      if (s.jenis === 'LIKERT' && utama.some(x => !x.skala)) pr.push('Ada soal tanpa kode skala');
      if (s.materi && !s.materiDetik) pr.push('Materi hafalan tanpa MateriDetik');
      return {
        kode: s.kode, nama: s.nama, jenis: s.jenis, durasi: durasiSubtes_(s), jumlahSoal: utama.length,
        jumlahContoh: q.length - utama.length, peringatan: pr,
      };
    });
    const siap = t.aktif && subs.length && subs.every(s => !s.peringatan.length);
    return Object.assign({}, t, { subtes: subs, siap: !!siap });
  });
  lap('soal per subtes');
  const db = dbTaruna_();
  lap('database taruna');
  const ring = { jumlah: 0, tingkat: [], prodi: [], sumber: prop_('DB_SHEET_ID') ? 'Spreadsheet Reservasi Konseling' : 'Lembar lokal' };
  if (db) {
    ring.jumlah = db.length;
    ring.tingkat = unik_(db.map(r => String(r.tingkat))).filter(x => x !== '0').sort();
    ring.prodi = unik_(db.map(r => r.prodi)).sort();
  }
  return {
    psikolog: a.k, peran: peranSaya, sesi: sesi, tes: tes, kategori: KATEGORI_TES, db: ring,
    urlSheet: ss_().getUrl(), versi: VERSI, jenisAsesmen: JENIS_ASESMEN, aspek: (lap('url'), aspek_()), rekomendasi: (lap('aspek'), REKOMENDASI),
  };
}

function simpanSesi(d) {
  const a = adminSaja_(d);
  const s = d.sesi || {};
  if (!String(s.nama || '').trim()) throw new Error('Nama sesi wajib diisi.');
  const baterai = (s.baterai || []).map(String).filter(Boolean);
  if (!baterai.length) throw new Error('Pilih minimal satu tes.');
  const b = bank_();
  baterai.forEach(k => { if (!b.tes.find(t => t.kode === k)) throw new Error('Tes ' + k + ' tidak ditemukan.'); });
  return kunci_(() => {
    const semua = semuaSesi_();
    let token = String(s.token || '').toUpperCase().replace(/[^A-Z0-9]/g, '') || tokenAcak_();
    if (token.length < 4) throw new Error('Token minimal 4 karakter.');
    if (semua.some(x => x.token === token && x.kode !== s.kode && x.aktif)) throw new Error('Token ' + token + ' sudah dipakai sesi aktif lain.');
    const isi = {
      Nama: String(s.nama).trim(), Token: token, Baterai: baterai.join(','),
      Mulai: s.mulai ? new Date(s.mulai) : '', Selesai: s.selesai ? new Date(s.selesai) : '',
      Tingkat: (s.tingkat || []).join(','), Prodi: (s.prodi || []).join('|'), Aktif: s.aktif === false ? 'Tidak' : 'Ya',
      Jenis: String(s.tujuan || s.jenis || '').replace(/\s+/g, ' ').trim().slice(0, 150),
      DaftarNIT: (Array.isArray(s.daftarNit) ? s.daftarNit : String(s.daftarNit || '').split(/[\s,;]+/)).map(samaNit_).filter(Boolean).join(', '),
      Pengawasan: PENGAWASAN.indexOf(s.pengawasan) >= 0 ? s.pengawasan : 'standar',
      DetikCuplikan: Math.max(5, Number(s.detikCuplikan) || 15),
      Pratinjau: s.pratinjau ? 'Ya' : 'Tidak',
    };
    if (!isi.Jenis) isi.Jenis = JENIS_ASESMEN[0];
    lepasValidasiTujuan_();
    const ada = s.kode && semua.find(x => x.kode === s.kode);
    if (ada) {
      perbarui_('Sesi', ada._row, isi);
      bersihkanSesiCache_();
      return { kode: ada.kode, token: token };
    }
    isi.KodeSesi = 'S' + Utilities.formatDate(new Date(), TZ, 'yyMMdd') + tokenAcak_(3);
    isi.Dibuat = new Date();
    isi.DibuatOleh = a.k;
    tulisBaris_('Sesi', isi);
    bersihkanSesiCache_();
    return { kode: isi.KodeSesi, token: token };
  });
}

function pantau(d) {
  admin_(d);
  const sesi = semuaSesi_().find(s => s.kode === d.kodeSesi);
  if (!sesi) throw new Error('Sesi tidak ditemukan.');
  const urut = urutanSesi_(sesi);
  const ps = baca_('Peserta').filter(p => p.KodeSesi === sesi.kode);
  const live = ps.length ? cache_().getAll(ps.map(p => 'L:' + p.Id)) : {};
  const now = Date.now();
  const baris = ps.map(p => {
    const prog = parse_(p.Progres, {});
    const l = live['L:' + p.Id] ? JSON.parse(live['L:' + p.Id]) : null;
    const selesai = urut.filter(s => (prog[s.kode] || {}).selesai).length;
    const jalan = urut.find(s => (prog[s.kode] || {}).mulai && !(prog[s.kode] || {}).selesai);
    const terakhir = Math.max(l ? l.w : 0, p.Terakhir ? new Date(p.Terakhir).getTime() : 0);
    return {
      nit: p.NIT, nama: p.Nama, prodi: p.Prodi, tingkat: p.Tingkat, kelas: p.Kelas, status: p.Status,
      selesai: selesai, total: urut.length, subtes: jalan ? jalan.namaTes + ' — ' + jalan.nama : '',
      sisaMs: jalan ? Math.max(0, prog[jalan.kode].batas - now) : 0,
      pelanggaran: Math.max(Number(p.Pelanggaran) || 0, l ? l.v : 0),
      terakhir: terakhir, masuk: p.Masuk ? new Date(p.Masuk).getTime() : 0, terkunci: !!p.Perangkat,
      berbagi: l && l.b !== undefined ? !!l.b : null,
      kejadian: (function () { const e = parse_(cache_().get('E:' + p.Id), parse_(p.Log, [])); return e.length ? e[e.length - 1] : null; })(),
      progres: urut.map(s => ({ kode: s.kode, status: (prog[s.kode] || {}).selesai ? 'selesai' : (prog[s.kode] || {}).mulai ? 'berjalan' : 'belum' })),
    };
  }).sort((x, y) => String(x.nama).localeCompare(String(y.nama), 'id'));
  let belum = [];
  if (sesi.tingkat.length || sesi.prodi.length || sesi.daftarNit.length) {
    const sudah = {};
    ps.forEach(p => { sudah[samaNit_(p.NIT)] = 1; });
    belum = sasaranSesi_(sesi).filter(t => !sudah[samaNit_(t.nit)])
      .map(t => ({ nit: t.nit, nama: t.nama, prodi: t.prodi, kelas: t.kelas }))
      .sort((x, y) => x.nama.localeCompare(y.nama, 'id'));
  }
  return {
    sesi: sesi, subtes: urut.map(s => ({ kode: s.kode, nama: s.nama, namaTes: s.namaTes })),
    peserta: baris, belumMasuk: belum, waktu: now,
  };
}

function hasilSesi(d) {
  admin_(d);
  const sesi = semuaSesi_().find(s => s.kode === d.kodeSesi);
  if (!sesi) throw new Error('Sesi tidak ditemukan.');
  const b = bank_();
  const rows = baca_('Hasil').filter(r => r.KodeSesi === sesi.kode);
  const kolom = [], adaKolom = {}, per = {};
  const ps = baca_('Peserta').filter(p => p.KodeSesi === sesi.kode);
  ps.forEach(p => {
    per[p.Id] = { nit: p.NIT, nama: p.Nama, prodi: p.Prodi, tingkat: p.Tingkat, kelas: p.Kelas, status: p.Status,
      pelanggaran: Number(p.Pelanggaran) || 0, nilai: {} };
  });
  rows.forEach(r => {
    const k = r.KodeTes + '|' + r.Skala;
    if (!adaKolom[k]) {
      adaKolom[k] = 1;
      const t = b.tes.find(x => x.kode === r.KodeTes) || {};
      kolom.push({ kunci: k, tes: r.KodeTes, namaTes: t.nama || r.KodeTes, kategori: t.kategori || '', skala: r.Skala });
    }
    if (per[r.Id]) per[r.Id].nilai[k] = { m: r.Mentah, n: r.Nilai, k: r.Kategori };
  });
  const urutTes = sesi.baterai;
  kolom.sort((x, y) => urutTes.indexOf(x.tes) - urutTes.indexOf(y.tes));
  // Ringkasan per tes (IQ + kategori, tipe kepribadian/kepemimpinan, skala menonjol) untuk tabel utama.
  const tes = urutTes.map(kt => { const t = b.tes.find(x => x.kode === kt) || {}; return { kode: kt, nama: t.nama || kt, kategori: t.kategori || '' }; });
  Object.keys(per).forEach(id => {
    const q = per[id];
    q.ringkas = {};
    tes.forEach(t => {
      const rows = kolom.filter(k => k.tes === t.kode && q.nilai[k.kunci]).map(k => ({ skala: k.skala, mentah: q.nilai[k.kunci].m, nilai: q.nilai[k.kunci].n, kategori: q.nilai[k.kunci].k }));
      if (rows.length) { const rg = ringkasTes_(t.kode, rows, t.kategori); q.ringkas[t.kode] = { teks: rg.teks, tanda: rg.tanda }; }
    });
  });
  return { sesi: sesi, tes: tes, kolom: kolom, baris: Object.keys(per).map(k => per[k]).sort((x, y) => String(x.nama).localeCompare(String(y.nama), 'id')) };
}

function detailPeserta(d) {
  admin_(d);
  const sesi = semuaSesi_().find(s => s.kode === d.kodeSesi);
  if (!sesi) throw new Error('Sesi tidak ditemukan.');
  const p = peserta_(sesi.kode, samaNit_(d.nit), true);
  if (!p) throw new Error('Peserta tidak ditemukan.');
  const b = bank_();
  const jaw = jawabanPeserta_(p.Id);
  const hasil = baca_('Hasil').filter(r => r.Id === p.Id);
  const tes = sesi.baterai.map(kt => {
    const t = b.tes.find(x => x.kode === kt) || { kode: kt, nama: kt, kategori: '' };
    const subs = b.subtes.filter(s => s.tes === kt).map(s => {
      const j = jaw[s.kode];
      const skor = j && j.Skor ? JSON.parse(j.Skor) : null;
      return {
        kode: s.kode, nama: s.nama, jenis: s.jenis, selesai: !!j, durasiDetik: j ? j.DurasiDetik : '',
        dijawab: skor ? skor.dijawab : '', jumlah: skor ? skor.jumlah : '',
        lajur: skor && skor.lajur ? skor.lajur : null, pauli: !!(skor && skor.pauli), salah: skor && skor.salah ? skor.salah : null,
      };
    });
    const skala = hasil.filter(r => r.KodeTes === kt).map(r => {
      const n = terapkanNorma_(kt, String(r.Skala), Number(r.Mentah), p);
      return { skala: r.Skala, nama: namaSkala_(kt, String(r.Skala)), mentah: r.Mentah, nilai: r.Nilai, kategori: r.Kategori, keterangan: n ? n.keterangan : '' };
    });
    return { kode: t.kode, nama: t.nama, kategori: t.kategori, subtes: subs, skala: skala, ringkas: ringkasTes_(t.kode, skala, t.kategori) };
  });
  return {
    sesi: { kode: sesi.kode, nama: sesi.nama, jenis: sesi.jenis },
    peserta: { nit: p.NIT, nama: p.Nama, prodi: p.Prodi, tingkat: p.Tingkat, kelas: p.Kelas, jk: p.JK, status: p.Status,
      pelanggaran: Number(p.Pelanggaran) || 0, masuk: p.Masuk ? new Date(p.Masuk).getTime() : 0, usia: p.Usia, angkatan: p.Angkatan },
    tes: tes,
    log: gabungLog_(p),
  };
}

// Mengizinkan taruna mengulang satu subtes (mis. gangguan listrik). Jawaban & hasil subtes itu dihapus.
function resetSubtes(d) {
  adminSaja_(d);
  return kunci_(() => {
    const p = peserta_(d.kodeSesi, samaNit_(d.nit), true);
    if (!p) throw new Error('Peserta tidak ditemukan.');
    const b = bank_();
    const sub = b.subtes.find(s => s.kode === d.kodeSubtes);
    if (!sub) throw new Error('Subtes tidak ditemukan.');
    delete p.Progres[sub.kode];
    p.Status = 'Berjalan';
    simpanPeserta_(p);
    hapusBaris_('Jawaban', 0, p.Id + ':' + sub.kode);
    const sh = sh_('Hasil'), v = sh.getDataRange().getValues();
    for (let i = v.length - 1; i >= 1; i--) if (v[i][0] === p.Id && v[i][6] === sub.tes) sh.deleteRow(i + 1);
    cache_().remove(kunciJawaban_(p.Id, sub.kode));
    return true;
  });
}

// Taruna berganti perangkat: kunci perangkat dilepas; login lama otomatis tidak berlaku.
function bukaKunci(d) {
  admin_(d);
  return kunci_(() => {
    const p = peserta_(d.kodeSesi, samaNit_(d.nit), true);
    if (!p) throw new Error('Peserta tidak ditemukan.');
    p.Perangkat = '';
    simpanPeserta_(p);
    return true;
  });
}

// Menghitung ulang semua skor sesi (setelah kunci/norma diperbaiki).
function hitungUlang(d) {
  adminSaja_(d);
  bersihkanCache({ t: d.t });
  const sesi = semuaSesi_().find(s => s.kode === d.kodeSesi);
  if (!sesi) throw new Error('Sesi tidak ditemukan.');
  const b = bank_();
  return kunci_(() => {
    const shJ = sh_('Jawaban'), v = shJ.getDataRange().getValues(), h = v[0];
    const iSkor = h.indexOf('Skor');
    let n = 0;
    for (let i = 1; i < v.length; i++) {
      if (v[i][1] !== sesi.kode) continue;
      const sub = b.subtes.find(s => s.kode === v[i][3]);
      if (!sub) continue;
      const skor = skorSubtes_(sub, parse_(v[i][h.indexOf('Jawaban')], {}), seed_(sesi.kode + '|' + samaNit_(v[i][2]) + '|' + sub.kode));
      shJ.getRange(i + 1, iSkor + 1).setValue(JSON.stringify(skor));
      n++;
    }
    baca_('Peserta').filter(p => p.KodeSesi === sesi.kode).forEach(r => {
      const p = pesertaDariBaris_(r);
      sesi.baterai.forEach(kt => {
        const subs = b.subtes.filter(s => s.tes === kt);
        if (subs.length && subs.every(s => (p.Progres[s.kode] || {}).selesai)) hitungHasilTes_(p, kt);
      });
    });
    return { subtesDihitung: n };
  });
}

function eksporSheet(d) {
  const h = hasilSesi(d);
  const judul = ['NIT', 'Nama', 'Prodi', 'Tingkat', 'Kelas', 'Status', 'Pelanggaran']
    .concat(h.kolom.map(k => k.namaTes + ' — ' + k.skala));
  const baris = h.baris.map(r => [r.nit, r.nama, r.prodi, r.tingkat, r.kelas, r.status, r.pelanggaran]
    .concat(h.kolom.map(k => { const x = r.nilai[k.kunci]; return x ? (x.n !== '' ? x.n : x.m) : ''; })));
  const book = SpreadsheetApp.create('Hasil Psikotes — ' + h.sesi.nama + ' (' + Utilities.formatDate(new Date(), TZ, 'dd-MM-yyyy') + ')');
  const sh = book.getSheets()[0];
  sh.setName('Hasil');
  sh.getRange(1, 1, 1, judul.length).setValues([judul]).setFontWeight('bold');
  if (baris.length) sh.getRange(2, 1, baris.length, judul.length).setValues(baris);
  sh.setFrozenRows(1);
  sh.setFrozenColumns(2);
  return { url: book.getUrl() };
}

function bersihkanCache(d) {
  adminSaja_(d);
  setProp_('VERSI_BANK', String(Date.now()));
  bersihkanSesiCache_();
  cache_().remove(KUNCI_DB);
  return true;
}

// ===================== DATA: SESI, PESERTA, BANK SOAL =====================
// Unggah gambar soal ke folder Drive privat (GAMBAR_FOLDER_ID / "Psikotes Online - Gambar Soal").
// d.berkas = [{nama, data (base64), tipe}]; berkas bernama sama dipindah ke Sampah lalu diganti.
function unggahGambar(d) {
  adminSaja_(d);
  const berkas = d.berkas || [];
  if (!berkas.length) throw new Error('Tidak ada berkas.');
  let id = prop_('GAMBAR_FOLDER_ID');
  let folder = null;
  if (id) { try { folder = DriveApp.getFolderById(id); } catch (e) { folder = null; } }
  if (!folder) {
    const it = DriveApp.getFoldersByName(NAMA_FOLDER_GAMBAR);
    folder = it.hasNext() ? it.next() : DriveApp.createFolder(NAMA_FOLDER_GAMBAR);
    setProp_('GAMBAR_FOLDER_ID', folder.getId());
    cache_().remove('GAMBAR:tidakada');
  }
  const hasil = [];
  berkas.forEach(b => {
    const nama = String(b.nama || '').replace(/[\\/:*?"<>|]/g, '').trim();
    if (!/\.(png|jpe?g|gif|webp)$/i.test(nama)) throw new Error('Bukan berkas gambar: ' + nama);
    const lama = folder.getFilesByName(nama);
    while (lama.hasNext()) lama.next().setTrashed(true);
    const blob = Utilities.newBlob(Utilities.base64Decode(String(b.data || '')), b.tipe || 'image/png', nama);
    folder.createFile(blob);
    hasil.push(nama);
  });
  setProp_('VERSI_BANK', String(Date.now())); // peta gambar dibaca ulang
  return { tersimpan: hasil.length, folder: folder.getName() };
}

function semuaSesi_() {
  const c = cache_().get('SESI');
  if (c) return JSON.parse(c);
  const out = baca_('Sesi').filter(r => r.KodeSesi).map(r => ({
    _row: r._row, kode: String(r.KodeSesi), nama: String(r.Nama), token: String(r.Token).toUpperCase().trim(),
    baterai: String(r.Baterai).split(/[,;\s]+/).filter(Boolean),
    mulai: r.Mulai ? new Date(r.Mulai).getTime() : 0, selesai: r.Selesai ? new Date(r.Selesai).getTime() : 0,
    tingkat: String(r.Tingkat).split(/[,;\s]+/).filter(Boolean).map(x => x.replace(/\D/g, '')),
    prodi: String(r.Prodi).split('|').map(x => x.trim()).filter(Boolean),
    aktif: ya_(r.Aktif), dibuat: r.Dibuat ? new Date(r.Dibuat).getTime() : 0, dibuatOleh: r.DibuatOleh,
    jenis: String(r.Jenis || '') || JENIS_ASESMEN[0], tujuan: String(r.Jenis || '') || JENIS_ASESMEN[0],
    daftarNit: String(r.DaftarNIT || '').split(/[\s,;]+/).map(samaNit_).filter(Boolean),
    pengawasan: PENGAWASAN.indexOf(String(r.Pengawasan || '').toLowerCase()) >= 0 ? String(r.Pengawasan).toLowerCase() : 'standar',
    detikCuplikan: Math.max(5, Number(r.DetikCuplikan) || 15),
    lokasi: String(r.Lokasi || ''),
    pratinjau: ya_(r.Pratinjau),
  }));
  cache_().put('SESI', JSON.stringify(out), 120);
  return out;
}
function bersihkanSesiCache_() { cache_().remove('SESI'); }
// Kolom Sesi.Jenis kini berisi tujuan asesmen bebas: lepaskan validasi daftar dari versi lama (sekali saja).
function lepasValidasiTujuan_() {
  if (prop_('TUJUAN_BEBAS')) return;
  const sh = sh_('Sesi'), i = header_(sh).indexOf('Jenis');
  if (i >= 0) sh.getRange(2, i + 1, Math.max(sh.getMaxRows() - 1, 1), 1).clearDataValidations();
  setProp_('TUJUAN_BEBAS', 'ya');
}

// Lembar yang dibuat versi lama memakai daftar validasi lama (mis. Jenis tanpa PAULI, belum ada Peran).
// Perbarui sekali per versi daftar agar impor dan penyimpanan tidak ditolak Google Sheet.
function perbaruiValidasi_() {
  const versi = JENIS_SUBTES.join(',') + '|' + PERAN.join(',');
  if (prop_('VALIDASI_DAFTAR') === versi) return;
  const daftar = (nama, kolom, nilai) => {
    const sh = sh_(nama), i = header_(sh).indexOf(kolom);
    if (i < 0) return;
    sh.getRange(2, i + 1, Math.max(sh.getMaxRows() - 1, 1), 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(nilai, true).setAllowInvalid(false).build());
  };
  daftar('Subtes', 'Jenis', JENIS_SUBTES);
  daftar('Psikolog', 'Peran', PERAN);
  setProp_('VALIDASI_DAFTAR', versi);
}

function urutanSesi_(sesi) {
  const b = bank_(), out = [];
  sesi.baterai.forEach(kt => {
    b.subtes.filter(s => s.tes === kt).sort((x, y) => x.urutan - y.urutan).forEach(s => out.push(s));
  });
  return out;
}

function daftarUrutan_(sesi, p) {
  return urutanSesi_(sesi).map(s => {
    const g = p.Progres[s.kode] || {};
    return {
      kode: s.kode, nama: s.nama, tes: s.tes, namaTes: s.namaTes, kategori: s.kategori, jenis: s.jenis,
      durasi: durasiSubtes_(s), status: g.selesai ? 'selesai' : g.mulai ? 'berjalan' : 'belum',
    };
  });
}

function konteks_(d) {
  const o = bacaToken_(d.t, 'T');
  const sesi = semuaSesi_().find(s => s.kode === o.s);
  if (!sesi || !sesi.aktif) throw new Error('Sesi sudah ditutup pengawas.');
  const p = peserta_(o.s, o.n);
  if (!p || p.Perangkat !== o.d) throw new Error('Login Anda tidak berlaku lagi (akun dibuka di perangkat lain atau kunci dilepas pengawas). Silakan masuk ulang.');
  return { o: o, sesi: sesi, p: p, urut: urutanSesi_(sesi) };
}

// Subtes harus dikerjakan berurutan: hanya subtes pertama yang belum selesai yang boleh dibuka.
function subtesBerikut_(k, kode) {
  const berikut = k.urut.find(s => !(k.p.Progres[s.kode] || {}).selesai);
  if (!berikut) throw new Error('Semua tes sudah selesai.');
  if (kode && kode !== berikut.kode) throw new Error('Subtes harus dikerjakan berurutan.');
  return berikut;
}

// Jeda antarlajur Kraepelin (detik): masukan diabaikan sesaat setelah PINDAH. Pengaturan "jeda=1.5", 0 = tanpa jeda.
function jedaKraepelin_(s) { const j = angka_(s.atur.jeda, 1.5); return Math.max(0, Math.min(5, j)); }
function durasiSubtes_(s) {
  if (s.jenis === 'KRAEPELIN') {
    const n = Number(s.atur.lajur || 45);
    return Math.round(n * Number(s.atur.detik || 15) + (n - 1) * jedaKraepelin_(s));
  }
  if (s.jenis === 'PAULI') return Number(s.durasi) || 3600;
  return s.durasi;
}

function idPeserta_(kodeSesi, nit) { return kodeSesi + ':' + samaNit_(nit); }
function kunciJawaban_(id, kode) { return 'A:' + id + ':' + kode; }

function pesertaDariBaris_(r) {
  return {
    _row: r._row, Id: r.Id, KodeSesi: r.KodeSesi, NIT: String(r.NIT), Nama: r.Nama, Prodi: r.Prodi, Tingkat: r.Tingkat,
    Kelas: r.Kelas, JK: r.JK, Masuk: r.Masuk, Status: r.Status, Progres: parse_(r.Progres, {}),
    Pelanggaran: Number(r.Pelanggaran) || 0, Terakhir: r.Terakhir, Perangkat: String(r.Perangkat || ''),
    Log: parse_(r.Log, []), Usia: r.Usia === undefined ? '' : r.Usia, Angkatan: r.Angkatan === undefined ? '' : r.Angkatan,
  };
}

// Data peserta (dari cache bila ada; segar=true selalu membaca lembar, dipakai di dalam kunci).
function peserta_(kodeSesi, nit, segar) {
  const id = idPeserta_(kodeSesi, nit);
  if (!segar) {
    const c = cache_().get('P:' + id);
    if (c) return JSON.parse(c);
  }
  const sh = sh_('Peserta');
  const f = sh.getRange('A:A').createTextFinder(id).matchEntireCell(true).findNext();
  if (!f) return null;
  const h = header_(sh);
  const v = sh.getRange(f.getRow(), 1, 1, h.length).getValues()[0];
  const r = { _row: f.getRow() };
  h.forEach((k, i) => { r[k] = v[i]; });
  const p = pesertaDariBaris_(r);
  cache_().put('P:' + id, JSON.stringify(p), 21600);
  return p;
}

function simpanPeserta_(p, baru) {
  const isi = Object.assign({}, p, { Progres: JSON.stringify(p.Progres || {}), Log: JSON.stringify(p.Log || []) });
  delete isi._row;
  if (baru) {
    tulisBaris_('Peserta', isi);
    p._row = sh_('Peserta').getLastRow();
  } else {
    const sh = sh_('Peserta');
    if (!p._row || sh.getRange(p._row, 1).getValue() !== p.Id) {
      const f = sh.getRange('A:A').createTextFinder(p.Id).matchEntireCell(true).findNext();
      if (!f) throw new Error('Data peserta hilang dari lembar.');
      p._row = f.getRow();
    }
    perbarui_('Peserta', p._row, isi);
  }
  cache_().put('P:' + p.Id, JSON.stringify(p), 21600);
}

function catatAktif_(k, kode) { catatHidup_(k.p.Id, { k: kode }); }

function tulisJawaban_(o) {
  hapusBaris_('Jawaban', 0, o.Id);
  tulisBaris_('Jawaban', o);
}

function jawabanPeserta_(idPeserta) {
  const out = {};
  baca_('Jawaban').filter(r => String(r.Id).indexOf(idPeserta + ':') === 0).forEach(r => { out[r.KodeSubtes] = r; });
  return out;
}

function versiBank_() { return prop_('VERSI_BANK') || '0'; }

function bank_() {
  const kunci = 'BANK:' + versiBank_();
  const c = cacheAmbil_(kunci);
  if (c) return c;
  const tes = baca_('Tes').filter(r => r.KodeTes).map(r => ({
    kode: String(r.KodeTes).trim(), nama: String(r.NamaTes), kategori: String(r.Kategori), keterangan: String(r.Keterangan || ''),
    aktif: ya_(r.Aktif === '' ? 'ya' : r.Aktif), atur: aturan_(r.Pengaturan),
  }));
  const namaTes = {};
  tes.forEach(t => { namaTes[t.kode] = t; });
  const subtes = baca_('Subtes').filter(r => r.KodeSubtes && namaTes[String(r.KodeTes).trim()]).map(r => {
    const t = namaTes[String(r.KodeTes).trim()];
    return {
      tes: t.kode, namaTes: t.nama, kategori: t.kategori, kode: String(r.KodeSubtes).trim(), urutan: Number(r.Urutan) || 0,
      nama: String(r.NamaSubtes), jenis: String(r.Jenis).trim().toUpperCase(), durasi: Number(r.DurasiDetik) || 0,
      instruksi: String(r.Instruksi || ''), materi: String(r.Materi || ''), materiDetik: Number(r.MateriDetik) || 0,
      acak: ya_(r.Acak), atur: aturan_(r.Pengaturan),
    };
  });
  const out = { tes: tes, subtes: subtes };
  cacheSimpan_(kunci, out, 3600);
  return out;
}

// "lajur=45;detik=15;label=A|B|C" -> {lajur:'45', detik:'15', label:'A|B|C'}
function aturan_(s) {
  const o = {};
  String(s || '').split(/[;\n]/).forEach(x => {
    const i = x.indexOf('=');
    if (i > 0) o[x.slice(0, i).trim().toLowerCase()] = x.slice(i + 1).trim();
  });
  return o;
}

let soalMemo_ = null;
function soal_(kodeSubtes) {
  const kunci = 'SOAL:' + versiBank_() + ':' + kodeSubtes;
  const c = cacheAmbil_(kunci);
  if (c) return c;
  // Dibaca sekali per eksekusi; semua subtes (termasuk yang belum punya soal) disimpan ke cache
  // agar subtes kosong tidak memicu pembacaan ulang lembar Soal.
  let semua = soalMemo_ && soalMemo_.v === versiBank_() ? soalMemo_.d : null;
  if (!semua) {
    semua = {};
    baca_('Soal').filter(r => r.KodeSubtes).forEach(r => {
      const k = String(r.KodeSubtes).trim();
      (semua[k] = semua[k] || []).push({
        no: String(r.No).trim(), contoh: ya_(r.Contoh), teks: String(r.Teks || ''), gambar: urlGambar_(r.Gambar),
        opsi: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map(h => ({ h: h, t: String(r[h] === undefined ? '' : r[h]) }))
          .filter(o => o.t !== '').map(o => ({ h: o.h, t: /^(img:|https?:\/\/|drive:|file:)/i.test(o.t) ? 'img:' + urlGambar_(o.t.replace(/^img:/i, '')) : o.t })),
        kunci: String(r.Kunci || '').trim(), skala: String(r.Skala || '').trim(), skalaK: String(r.SkalaKurang || '').trim(),
      });
    });
    const kode = unik_(Object.keys(semua).concat(bank_().subtes.map(x => x.kode)));
    kode.forEach(k => cacheSimpan_('SOAL:' + versiBank_() + ':' + k, semua[k] || [], 3600));
    soalMemo_ = { v: versiBank_(), d: semua };
  }
  return semua[kodeSubtes] || [];
}

// Soal tanpa kunci & pemetaan skala (kecuali soal contoh).
function soalPublik_(q, denganKunci) {
  const o = {
    no: q.no, teks: q.teks, gambar: isiGambar_(q.gambar),
    opsi: q.opsi.map(x => (/^img:drv:/.test(x.t) ? { h: x.h, t: 'img:' + isiGambar_(x.t.slice(4)) } : x)),
  };
  if (denganKunci) o.kunci = q.kunci;
  return o;
}

// "drv:<id>" -> data:image/...;base64 (disimpan di cache 6 jam per gambar). Selain itu dikembalikan apa adanya.
function isiGambar_(g) {
  const m = /^drv:([A-Za-z0-9_-]+)$/.exec(String(g || ''));
  if (!m) return g;
  const kunci = 'IMG:' + m[1], c = cache_();
  const ada = c.get(kunci);
  if (ada) return ada;
  try {
    const b = DriveApp.getFileById(m[1]).getBlob();
    const u = 'data:' + (b.getContentType() || 'image/png') + ';base64,' + Utilities.base64Encode(b.getBytes());
    if (u.length < 95000) c.put(kunci, u, 21600);
    return u;
  } catch (e) {
    jejak_('gambar ' + m[1] + ' gagal: ' + e.message);
    return '';
  }
}

// ID/URL Google Drive -> URL gambar langsung. Berkas harus dibagikan "Siapa saja yang memiliki link".
function urlGambar_(s) {
  const t = String(s || '').trim();
  if (!t) return '';
  if (/^file:/i.test(t)) {
    if (prop_('GAMBAR_URL_DASAR')) return prop_('GAMBAR_URL_DASAR') + encodeURIComponent(t.slice(5).trim());
    // Gambar dari folder privat GAMBAR_FOLDER_ID: ditandai "drv:<id>", lalu dikirim sebagai data gambar
    // (base64) hanya kepada taruna yang sudah login, sehingga folder tidak perlu dibagikan.
    const id = petaGambar_()[t.slice(5).trim()];
    return id ? 'drv:' + id : '';
  }
  const m = t.match(/(?:\/d\/|id=|^drive:)([A-Za-z0-9_-]{20,})/) || t.match(/^([A-Za-z0-9_-]{25,})$/);
  if (m) return 'https://lh3.googleusercontent.com/d/' + m[1];
  return t;
}

function norma_() {
  const kunci = 'NORMA:' + versiBank_();
  const c = cacheAmbil_(kunci);
  if (c) return c;
  const out = baca_('Norma').filter(r => r.KodeTes && r.Skala).map(r => ({
    tes: String(r.KodeTes).trim(), skala: String(r.Skala).trim(), kelompok: String(r.Kelompok || '').trim(),
    min: angka_(r.Min, -1e9), max: angka_(r.Max, 1e9), nilai: r.Nilai, kategori: String(r.Kategori || ''),
    keterangan: String(r.Keterangan || ''),
  }));
  cacheSimpan_(kunci, out, 3600);
  return out;
}

// ===================== DATABASE TARUNA =====================
// Membaca lembar "Database Taruna" (dari spreadsheet reservasi konseling bila DB_SHEET_ID diisi).
// Kolom dikenali dari namanya seperti di aplikasi reservasi: NIT, Nama, Angkatan, Tingkat, Prodi, Kelas, Status, JK.
function dbTaruna_() {
  const c = cacheAmbil_(KUNCI_DB);
  if (c) return c;
  const v = nilaiDbTaruna_();
  if (!v || v.length < 2) return null;
  for (let i = 0; i < Math.min(10, v.length); i++) {
    const m = petaKolom_(v[i]);
    if (m.nama < 0 || m.nit < 0) continue;
    const rows = [];
    for (let j = i + 1; j < v.length; j++) {
      const g = key => (m[key] >= 0 && v[j][m[key]] != null ? String(v[j][m[key]]).trim() : '');
      if (!g('nama') || !g('nit')) continue;
      if (m.status >= 0 && !/^aktif/i.test(g('status'))) continue;
      const tahun = tahunAngkatan_(g('angkatan'), g('nit'));
      rows.push({
        nit: g('nit'), nama: g('nama'), prodi: g('prodi') || '-', kelas: g('kelas'), jk: normJk_(g('jk')),
        tingkat: tingkatDari_(tahun ? String(tahun) : g('angkatan'), g('tingkat')),
        angkatan: g('angkatan') || (tahun ? labelAngkatan_(tahun) : ''), usia: usiaDari_(g('ttl')),
        email: emailSah_(g('email')),
      });
    }
    jejak_('db: ' + rows.length + ' taruna aktif dari ' + (v.length - i - 1) + ' baris');
    try { cacheSimpan_(KUNCI_DB, rows, 600); } catch (e) { jejak_('db: cache gagal ' + e.message); }
    return rows;
  }
  jejak_('db: judul kolom NIT/Nama tidak ditemukan di 10 baris teratas');
  return null;
}

// Nilai tampilan lembar Database Taruna sebagai larik 2D.
// Spreadsheet reservasi dibaca lewat Sheets API (layanan lanjutan "Sheets"): hanya nilai satu lembar yang
// diambil, sehingga tidak perlu membuka seluruh spreadsheet (openById pada spreadsheet besar bisa
// membuat eksekusi berhenti tanpa jawaban).
function nilaiDbTaruna_() {
  const id = prop_('DB_SHEET_ID');
  const nama = prop_('NAMA_LEMBAR_DATABASE') || LEMBAR_DATABASE;
  if (id && typeof Sheets !== 'undefined') {
    jejak_('db: baca lewat Sheets API');
    let r;
    try {
      r = Sheets.Spreadsheets.Values.get(id, "'" + nama.replace(/'/g, "''") + "'", { valueRenderOption: 'FORMATTED_VALUE' });
    } catch (e) {
      const p = String(e.message || e);
      jejak_('db: galat Sheets API: ' + p.slice(0, 300));
      if (/does not have permission|caller does not have|tidak memiliki izin/i.test(p)) throw new Error('Akun Apps Script belum punya akses ke spreadsheet Reservasi Konseling (DB_SHEET_ID). Bagikan spreadsheet itu ke akun pemilik skrip ini.');
      if (/unable to parse range|not found|404/i.test(p)) throw new Error('Lembar "' + nama + '" atau spreadsheet DB_SHEET_ID tidak ditemukan. Periksa ID dan nama lembarnya.');
      throw e;
    }
    const v = (r && r.values) || [];
    jejak_('db: terbaca ' + v.length + ' baris');
    return v;
  }
  jejak_('db: buka ' + (id ? 'spreadsheet reservasi (openById)' : 'lembar lokal'));
  const book = id ? SpreadsheetApp.openById(id) : ss_();
  const sh = book.getSheetByName(nama);
  if (!sh || sh.getLastRow() < 2) return null;
  return sh.getDataRange().getDisplayValues();
}

// Catatan langkah terakhir di server (untuk mendiagnosis kegagalan yang tidak sempat membalas).
function jejak_(teks) {
  try {
    const c = cache_(), lama = c.get('JEJAK') || '';
    const baris = (lama ? lama.split('\n') : []).concat(Utilities.formatDate(new Date(), 'Asia/Jakarta', 'HH:mm:ss') + ' ' + teks);
    c.put('JEJAK', baris.slice(-40).join('\n'), 21600);
  } catch (e) { /* abaikan */ }
}
function diagnosa(d) {
  adminSaja_(d);
  const peta = petaGambar_(), nama = Object.keys(peta);
  const contoh = nama.length ? isiGambar_('drv:' + peta[nama[0]]) : '';
  return {
    jejak: (cache_().get('JEJAK') || '').split('\n').filter(Boolean),
    gambar: { folder: prop_('GAMBAR_FOLDER_ID') || '', jumlah: nama.length, contohTerkirim: /^data:image\//.test(contoh), contohByte: contoh.length },
  };
}

// Tahun masuk dari kolom Angkatan ("2024", "XI", "Angkatan XI") atau dari 2 digit awal NIT (2420011 -> 2024).
// Angkatan romawi dihitung dari properti ANGKATAN_I_TAHUN (bawaan 2014: Angkatan XI = 2024).
function tahunAngkatan_(angkatan, nit) {
  const a = String(angkatan || '').toUpperCase();
  const y = a.match(/(19|20)\d{2}/);
  if (y) return Number(y[0]);
  const r = a.match(/\b([IVXL]+)\b/);
  if (r) {
    const nilai = { I: 1, V: 5, X: 10, L: 50 };
    let n = 0;
    for (let i = 0; i < r[1].length; i++) {
      const v = nilai[r[1][i]], b = nilai[r[1][i + 1]] || 0;
      n += v < b ? -v : v;
    }
    return Number(prop_('ANGKATAN_I_TAHUN') || 2014) + n - 1;
  }
  const m = String(nit || '').replace(/\D/g, '').match(/^(\d{2})\d{4,}/);
  return m && prop_('TAHUN_DARI_NIT') !== 'tidak' ? 2000 + Number(m[1]) : 0;
}
function labelAngkatan_(tahun) {
  const n = tahun - Number(prop_('ANGKATAN_I_TAHUN') || 2014) + 1;
  if (n < 1) return String(tahun);
  const rom = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '', x = n;
  rom.forEach(r => { while (x >= r[0]) { s += r[1]; x -= r[0]; } });
  return s + ' (' + tahun + ')';
}
// "GRESIK 15 JANUARI 2006", "15-01-2006", "2006-01-15" -> usia (tahun penuh).
function usiaDari_(ttl) {
  const t = String(ttl || '').toUpperCase();
  const bulan = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
  let d = null;
  let m = t.match(/(\d{1,2})\s+([A-Z]+)\s+((19|20)\d{2})/);
  if (m) { const b = bulan.findIndex(x => x.indexOf(m[2].slice(0, 3)) === 0); if (b >= 0) d = new Date(Number(m[3]), b, Number(m[1])); }
  if (!d && (m = t.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-]((19|20)\d{2})/))) d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (!d && (m = t.match(/((19|20)\d{2})-(\d{1,2})-(\d{1,2})/))) d = new Date(Number(m[1]), Number(m[3]) - 1, Number(m[4]));
  if (!d || isNaN(d)) return '';
  const now = new Date();
  let u = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) u--;
  return u > 10 && u < 80 ? u : '';
}

// Taruna sasaran sesi: daftar NIT bila diisi, selain itu saringan tingkat/prodi (kosong = semua taruna aktif).
function sasaranSesi_(sesi) {
  const cocok = t => sesi.daftarNit.length ? sesi.daftarNit.indexOf(samaNit_(t.nit)) >= 0
    : (!sesi.tingkat.length || sesi.tingkat.indexOf(String(t.tingkat)) >= 0) && (!sesi.prodi.length || sesi.prodi.indexOf(t.prodi) >= 0);
  return (dbTaruna_() || []).filter(cocok);
}

// Kolom email taruna: utamakan email taruna/kampus, abaikan email orang tua atau wali.
function cariEmail_(h) {
  const kandidat = h.map((x, i) => ({ x: x, i: i })).filter(o => /e?mail|surel/.test(o.x) && !/ortu|orangtua|wali|ayah|ibu|keluarga|pembimbing|dosen/.test(o.x));
  if (!kandidat.length) return -1;
  const utama = kandidat.find(o => /^(email|e?mail|alamatemail|alamatsurel|surel|emailtaruna|emailkampus|emailinstitusi|emailaktif)$/.test(o.x));
  return (utama || kandidat[0]).i;
}
function emailSah_(s) {
  const t = String(s || '').trim().split(/[\s,;/]+/)[0].toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(t) ? t : '';
}

function cariTaruna_(nit) {
  const db = dbTaruna_() || [];
  return db.find(r => samaNit_(r.nit) === nit) || null;
}

function tingkatDari_(angkatan, kolomTingkat) {
  const t = String(kolomTingkat || '').match(/\d+/);
  if (t) return Number(t[0]);
  const romawi = String(kolomTingkat || '').toUpperCase().match(/\b(IV|III|II|I)\b/);
  if (romawi) return { I: 1, II: 2, III: 3, IV: 4 }[romawi[1]];
  const y = String(angkatan || '').match(/(19|20)\d{2}/);
  if (!y) return 0;
  const now = new Date();
  const bulanAwal = Number(prop_('BULAN_AWAL_TA') || 8);
  const ta = now.getMonth() + 1 >= bulanAwal ? now.getFullYear() : now.getFullYear() - 1;
  return Math.max(0, ta - Number(y[0]) + 1);
}

function petaKolom_(header) {
  const h = header.map(x => String(x).toLowerCase().replace(/[^a-z0-9]/g, ''));
  const cari = function () {
    for (let p = 0; p < arguments.length; p++) {
      const i = h.findIndex(x => x && arguments[p].test(x));
      if (i >= 0) return i;
    }
    return -1;
  };
  return {
    nit: cari(/^(nit|nim|npm|nrt|notar|notaruna|nomortaruna|noinduk|nomorinduk)$/, /^(nit|nim|notar|noinduk|nomorinduk)/),
    nama: cari(/^(nama|namataruna|namalengkap|namatarunataruni|namamahasiswa|namasiswa)$/,
      /^nama(?!prodi|programstudi|jurusan|kelas|ayah|ibu|ortu|orangtua|wali|kampus|instansi)/),
    angkatan: cari(/angkatan/, /tahunmasuk/),
    tingkat: cari(/^tingkat$/, /^tingkat/),
    status: cari(/^(status|statustaruna|statusmahasiswa|statusaktif|keaktifan|statuskeaktifan)$/, /^status/),
    prodi: cari(/^(prodi|programstudi|jurusan|namaprodi)$/, /prodi|programstudi|jurusan/),
    kelas: cari(/^kelas$/, /kelas/),
    jk: cari(/^(jk|lp|jeniskelamin|kelamin|gender|sex)$/, /jeniskelamin|kelamin|gender/),
    email: cariEmail_(h),
    ttl: cari(/^(ttl|tempattanggallahir|tempatdantanggallahir|tempattgllahir|tanggallahir|tgllahir)$/, /tanggallahir|tgllahir/),
  };
}

function normJk_(s) {
  const t = String(s || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  if (/^(l|lk|laki|lakilaki|pria|putra|male|m|taruna)$/.test(t)) return 'Laki-laki';
  if (/^(p|pr|perempuan|wanita|putri|female|f|w|taruni)$/.test(t)) return 'Perempuan';
  return '';
}

function cekDatabaseTaruna() {
  cache_().remove(KUNCI_DB);
  const db = dbTaruna_();
  if (!db) { console.warn('Database Taruna tidak terbaca. Periksa DB_SHEET_ID dan nama lembar (butuh kolom NIT dan Nama).'); return; }
  console.log('Taruna aktif terbaca: ' + db.length);
  const hit = {};
  db.forEach(r => { const k = 'Tingkat ' + r.tingkat + ' / ' + r.prodi; hit[k] = (hit[k] || 0) + 1; });
  console.log(Object.keys(hit).sort().map(k => k + ': ' + hit[k]).join('\n'));
}

// ===================== UTILITAS =====================
function ss_() {
  const a = SpreadsheetApp.getActiveSpreadsheet();
  if (a) return a;
  if (prop_('SHEET_ID')) return SpreadsheetApp.openById(prop_('SHEET_ID'));
  throw new Error('Skrip harus terikat ke Google Sheet atau isi properti SHEET_ID.');
}
const lembarDicek_ = {};
function sh_(nama) {
  const s = ss_().getSheetByName(nama);
  if (!s) throw new Error('Lembar "' + nama + '" belum ada. Jalankan setup() di editor Apps Script.');
  // Lembar dari versi lama: tambahkan kolom baru di ujung kanan (sekali per eksekusi).
  if (!lembarDicek_[nama] && LEMBAR[nama]) {
    lembarDicek_[nama] = 1;
    const ada = s.getLastColumn() ? header_(s) : [];
    const kurang = LEMBAR[nama].filter(k => ada.indexOf(k) < 0);
    if (kurang.length) s.getRange(1, ada.length + 1, 1, kurang.length).setValues([kurang]).setFontWeight('bold');
  }
  return s;
}
function header_(s) { return s.getRange(1, 1, 1, s.getLastColumn()).getValues()[0].map(String); }
function baca_(nama) {
  const s = sh_(nama);
  if (s.getLastRow() < 2) return [];
  const v = s.getDataRange().getValues();
  const h = v[0].map(String);
  const out = [];
  for (let i = 1; i < v.length; i++) {
    if (v[i].every(x => x === '' || x === null)) continue;
    const o = { _row: i + 1 };
    h.forEach((k, j) => { o[k] = v[i][j]; });
    out.push(o);
  }
  return out;
}
function tulisBaris_(nama, o) {
  const s = sh_(nama), h = header_(s);
  s.appendRow(h.map(k => (o[k] === undefined || o[k] === null ? '' : o[k])));
}
function perbarui_(nama, row, o) {
  const s = sh_(nama), h = header_(s);
  const r = s.getRange(row, 1, 1, h.length), v = r.getValues()[0];
  h.forEach((k, j) => { if (o[k] !== undefined) v[j] = o[k]; });
  r.setValues([v]);
}
function hapusBaris_(nama, kolom, nilai) {
  const s = sh_(nama), v = s.getDataRange().getValues();
  for (let i = v.length - 1; i >= 1; i--) if (v[i][kolom] === nilai) s.deleteRow(i + 1);
}
function parse_(s, def) { try { return s ? JSON.parse(s) : def; } catch (e) { return def; } }
function unik_(a) { return a.filter((x, i) => x && a.indexOf(x) === i); }
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ''; }
function setProp_(k, v) { PropertiesService.getScriptProperties().setProperty(k, v); }
function samaNit_(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function ya_(v) { return /^(ya|y|yes|true|1|aktif)$/i.test(String(v === null || v === undefined ? '' : v).trim()); }
function angka_(v, def) { const t = String(v === null || v === undefined ? '' : v).trim(); const n = Number(t.replace(',', '.')); return t !== '' && isFinite(n) ? n : def; }
function waktu_(ms) { return Utilities.formatDate(new Date(ms), TZ, 'dd/MM/yyyy HH:mm'); }
function kunci_(fn) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(25000)) throw new Error('Server sedang sibuk. Coba lagi beberapa detik lagi.');
  try { return fn(); } finally { l.releaseLock(); }
}
function tokenAcak_(n) {
  const huruf = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < (n || 6); i++) s += huruf[Math.floor(Math.random() * huruf.length)];
  return s;
}
function seed_(s) {
  let h = 2166136261;
  s = String(s);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function acak_(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function kocok_(arr, seed) {
  const r = acak_(seed), a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; }
  return a;
}

// Cache dengan pemecahan otomatis (batas 100 KB per kunci).
function cache_() { return CacheService.getScriptCache(); }
function cacheAmbil_(k) {
  const c = cache_(), kepala = c.get(k);
  if (!kepala) return null;
  if (kepala.indexOf('#P') !== 0) return JSON.parse(kepala);
  const n = Number(kepala.slice(2)), keys = [];
  for (let i = 0; i < n; i++) keys.push(k + '#' + i);
  const m = c.getAll(keys);
  let s = '';
  for (let i = 0; i < keys.length; i++) { if (m[keys[i]] == null) return null; s += m[keys[i]]; }
  return JSON.parse(s);
}
function cacheSimpan_(k, o, detik) {
  const s = JSON.stringify(o), c = cache_(), UK = 30000;
  if (s.length < UK) { c.put(k, s, detik); return; }
  const parts = {};
  let n = 0;
  for (let i = 0; i < s.length; i += UK) parts[k + '#' + (n++)] = s.slice(i, i + UK);
  c.putAll(parts, detik);
  c.put(k, '#P' + n, detik);
}

// Token bertanda tangan HMAC (tanpa menyimpan sesi di server).
function rahasia_() {
  let r = prop_('RAHASIA');
  if (!r) { r = Utilities.getUuid() + Utilities.getUuid(); setProp_('RAHASIA', r); }
  return r;
}
function tanda_(p) {
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(p, rahasia_())).replace(/=+$/, '');
}
function buatToken_(o) {
  const p = Utilities.base64EncodeWebSafe(JSON.stringify(o)).replace(/=+$/, '');
  return p + '.' + tanda_(p);
}
function bacaToken_(t, jenis) {
  const bagian = String(t || '').split('.');
  if (bagian.length !== 2 || tanda_(bagian[0]) !== bagian[1]) throw new Error('Login tidak sah. Silakan masuk ulang.');
  let p = bagian[0];
  while (p.length % 4) p += '=';
  const o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p)).getDataAsString());
  if (o.j !== jenis) throw new Error('Login tidak sah. Silakan masuk ulang.');
  if (Date.now() > o.x) throw new Error('Masa login berakhir. Silakan masuk ulang.');
  return o;
}
function admin_(d) {
  const a = bacaToken_(d.t, 'A');
  a.p = peran_(a.p);
  return a;
}
// Aksi pengaturan aplikasi: hanya akun berperan Admin.
function adminSaja_(d) {
  const a = admin_(d);
  if (a.p !== 'Admin') throw new Error('Fitur ini hanya untuk Admin aplikasi. Akun psikolog dapat memantau, mengisi psikogram, dan mengambil hasil.');
  return a;
}
// Kolom Peran kosong (akun dari versi lama) dianggap Admin.
function peran_(v) { return /psikolog/i.test(String(v || '')) ? 'Psikolog' : 'Admin'; }

function hashPin_(pin) {
  const garam = Utilities.getUuid().slice(0, 8);
  return 'h1$' + garam + '$' + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, garam + pin, Utilities.Charset.UTF_8));
}
function cekPin_(tersimpan, pin) {
  const s = String(tersimpan || ''), p = String(pin || '');
  if (!s || !p) return false;
  const m = s.match(/^h1\$([^$]+)\$([0-9a-f]+)$/);
  if (!m) return s === p;
  return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, m[1] + p, Utilities.Charset.UTF_8)) === m[2];
}
function hex_(b) { return b.map(x => ('0' + (x & 255).toString(16)).slice(-2)).join(''); }
