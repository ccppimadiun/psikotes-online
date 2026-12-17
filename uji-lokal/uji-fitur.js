// Uji fitur lanjutan: sasaran NIT & jenis asesmen, Safe Exam Browser, cuplikan layar & catatan kejadian,
// psikogram (impor seleksi, isi dari sesi, riwayat, rekap), dan — bila ada bank-soal/bank-ppi.json hasil
// konverter (tidak ada di repositori) — impor bank soal + skoring IST/EPPS/MSDT dengan norma.
// Jalankan setelah server uji lokal berjalan pada data baru:  node uji-lokal/uji-fitur.js
const fs = require('fs');
const path = require('path');
const URL_API = 'http://localhost:' + (process.env.PORT || 8787) + '/api';
let gagal = 0;
async function api(aksi, d) {
  const r = await fetch(URL_API, { method: 'POST', body: JSON.stringify(Object.assign({ aksi }, d || {})) });
  const j = await r.json();
  if (!j.ok) { const e = new Error(j.galat); e.server = true; throw e; }
  return j.data;
}
function cek(kondisi, pesan) { console.log((kondisi ? '  OK   ' : '  GAGAL ') + pesan); if (!kondisi) gagal++; }
async function harusGagal(p, pola, pesan) {
  try { await p; cek(false, pesan + ' (tidak menolak)'); } catch (e) { cek(pola.test(e.message), pesan + ' → "' + e.message + '"'); }
}
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

async function kerjakan(t, jawab) {
  // jawab(sub) -> objek jawaban; mengerjakan semua subtes berurutan.
  const m = await api('masuk', t.masuk);
  for (const u of m.urutan) {
    const d = await api('mulaiSubtes', { t: m.token, kode: u.kode });
    const j = jawab(u, d);
    await api('simpan', { t: m.token, kode: u.kode, jawaban: j, pelanggaran: 0, kejadian: [{ w: Date.now(), j: 'pindah-tab', k: 'uji' }] });
    await api('selesaiSubtes', { t: m.token, kode: u.kode, jawaban: j, pelanggaran: 1 });
  }
  return m;
}

(async () => {
  const adm = await api('adminMasuk', { kode: 'ADMIN', pin: '123456' });
  const T = adm.token;
  let data = await api('adminData', { t: T });
  cek(data.jenisAsesmen.length >= 4 && data.aspek.length === 16, 'jenis asesmen & 16 aspek psikogram tersedia');

  console.log('1. Sasaran daftar NIT, jenis asesmen, Safe Exam Browser');
  const s1 = await api('simpanSesi', { t: T, sesi: { nama: 'Seleksi Batalyon', jenis: 'Seleksi Pengurus Batalyon', baterai: ['DEMO-LEAD'],
    token: 'BTL001', daftarNit: '241002, 241-003', pengawasan: 'seb' } });
  data = await api('adminData', { t: T });
  const sesi1 = data.sesi.find(x => x.kode === s1.kode);
  cek(sesi1.jenis === 'Seleksi Pengurus Batalyon' && sesi1.daftarNit.join() === '241002,241003' && sesi1.pengawasan === 'seb', 'sesi tersimpan: jenis, daftar NIT (dinormalkan), pengawasan SEB');
  await harusGagal(api('masuk', { nit: '241001', token: 'BTL001', perangkat: 'a1', seb: { ada: true } }), /tidak terdaftar/, 'NIT di luar daftar ditolak');
  await harusGagal(api('masuk', { nit: '241002', token: 'BTL001', perangkat: 'a2' }), /Safe Exam Browser/, 'tanpa Safe Exam Browser ditolak');
  const m1 = await api('masuk', { nit: '241002', token: 'BTL001', perangkat: 'a2', seb: { ada: true, url: 'http://x/', configKey: '' } });
  cek(m1.sesi.pengawasan === 'seb' && m1.sesi.jenis === 'Seleksi Pengurus Batalyon', 'masuk lewat SEB berhasil, info sesi dikirim ke taruna');
  const p1 = await api('pantau', { t: T, kodeSesi: s1.kode });
  cek(p1.belumMasuk.length === 1 && p1.belumMasuk[0].nit === '241003', 'pemantauan: belum masuk dihitung dari daftar NIT');

  console.log('2. Cuplikan layar & catatan kejadian');
  const s2 = await api('simpanSesi', { t: T, sesi: { nama: 'Asesmen Rutin', jenis: 'Asesmen Rutin Tahunan', baterai: ['DEMO-INT'], token: 'RUT001', pengawasan: 'layar', detikCuplikan: 10 } });
  const m2 = await api('masuk', { nit: '241001', token: 'RUT001', perangkat: 'b1' });
  cek(m2.sesi.pengawasan === 'layar' && m2.sesi.detikCuplikan === 10, 'taruna menerima mode wajib berbagi layar');
  await harusGagal(api('layar', { t: m2.token, gambar: 'data:text/html;base64,AAAA' }), /Format/, 'cuplikan bukan JPEG ditolak');
  await api('layar', { t: m2.token, gambar: JPEG, berbagi: true, surface: 'monitor', kejadian: [{ w: Date.now() - 5000, j: 'berbagi-mulai', k: 'monitor' }] });
  let l = await api('layarSesi', { t: T, kodeSesi: s2.kode });
  cek(l.total === 1 && l.peserta[0].gambar === JPEG && l.peserta[0].berbagi === true, 'dasbor menerima cuplikan layar');
  await api('layar', { t: m2.token, gambar: '', berbagi: false, kejadian: [{ w: Date.now(), j: 'berbagi-berhenti', k: 'Berbagi layar dihentikan' }] });
  l = await api('layarSesi', { t: T, kodeSesi: s2.kode });
  cek(l.peserta[0].berbagi === false, 'dasbor menandai berbagi layar berhenti');
  const lp = await api('layarPeserta', { t: T, kodeSesi: s2.kode, nit: '241001' });
  cek(lp.log.length === 2 && lp.log[0].j === 'berbagi-berhenti', 'catatan kejadian bertanda waktu (terbaru di atas)');
  const pt = await api('pantau', { t: T, kodeSesi: s2.kode });
  cek(pt.peserta[0].berbagi === false && pt.peserta[0].kejadian.j === 'berbagi-berhenti', 'tabel pemantauan menampilkan status layar & kejadian terakhir');

  console.log('3. Psikogram: impor seleksi, isi dari sesi, riwayat, rekap');
  const imp = await api('imporPsikogram', { t: T, sumber: 'Seleksi Penerimaan Angkatan XII', angkatan: 'XII', tanggal: '2025-07-01', baris: [
    { nit: '241001.0', nama: 'Adi Pratama', iq: 106, aspek: { A01: 2, A02: 3, A10: 3, A16: 9 }, rekomendasi: 'Disarankan', lainnya: { LMMPI: 'Tidak ada kecenderungan' } },
    { nit: '241002', nama: 'Bunga Lestari', iq: 99, aspek: { A01: 3 }, rekomendasi: 'Kurang Disarankan' }] });
  cek(imp.baru === 2, 'impor 2 psikogram seleksi');
  const imp2 = await api('imporPsikogram', { t: T, sumber: 'Seleksi Penerimaan Angkatan XII', tanggal: '2025-07-01', baris: [{ nit: '241001', iq: 107, aspek: { A01: 3 } }] });
  cek(imp2.baru === 0 && imp2.diperbarui === 1, 'impor ulang sumber yang sama memperbarui, tidak menggandakan');
  const cari = await api('cariTarunaAdmin', { t: T, q: 'bunga' });
  cek(cari.length === 1 && cari[0].nit === '241002', 'pencarian taruna menurut nama');
  await harusGagal(api('simpanPsikogram', { t: T, psikogram: { nit: '241001', kodeSesi: s2.kode, aspek: { A01: 7 } } }), /1–5/, 'nilai aspek di luar 1–5 ditolak');
  await api('simpanPsikogram', { t: T, psikogram: { nit: '241001', kodeSesi: s2.kode, iq: 110, aspek: { A01: 4, A02: 3 }, rekomendasi: 'Disarankan', catatan: 'Uji' } });
  const rw = await api('riwayatTaruna', { t: T, nit: '241001', kodeSesi: s2.kode });
  cek(rw.psikogram.length === 2 && rw.psikogram[0].sumber.indexOf('Seleksi') === 0 && rw.psikogram[1].aspek.A01 === 4, 'riwayat berurutan waktu: seleksi → asesmen rutin');
  cek(rw.psikogram[0].aspek.A16 === undefined && rw.psikogram[0].lainnya.LMMPI, 'nilai tidak sah diabaikan; kolom tambahan (LMMPI) disimpan');
  cek(rw.sesi.find(x => x.kodeSesi === s2.kode).psikogram === true, 'sesi yang diikuti ditandai sudah berpsikogram');
  const rk = await api('rekapPsikogram', { t: T });
  cek(rk.sumber.length === 2 && rk.sumber[0].n === 2 && rk.sumber[0].iq === 103, 'rekap per sumber (rata-rata IQ seleksi 103)');

  const bankFile = path.join(__dirname, '..', 'bank-soal', 'bank-ppi.json');
  if (!fs.existsSync(bankFile)) {
    console.log('(bank-soal/bank-ppi.json tidak ada — uji impor bank soal dilewati)');
  } else {
    console.log('4. Impor bank soal hasil konverter + skoring dengan norma');
    const bank = JSON.parse(fs.readFileSync(bankFile, 'utf8'));
    const r = await api('imporBank', { t: T, data: bank });
    cek(r.tes === 5 && r.soal === bank.Soal.length && r.norma === bank.Norma.length, 'impor: ' + r.tes + ' tes, ' + r.soal + ' butir, ' + r.norma + ' norma');
    data = await api('adminData', { t: T });
    const siap = data.tes.filter(t => ['IST', 'CFIT3', 'EPPS', 'PAPI', 'MSDT'].indexOf(t.kode) >= 0 && t.siap).map(t => t.kode);
    cek(siap.length === 5, 'tes siap dipakai: ' + siap.join(', ') + ' ' + JSON.stringify(data.tes.filter(t => !t.siap && t.aktif).map(t => [t.kode, t.subtes.map(s => s.peringatan)])));
    const s3 = await api('simpanSesi', { t: T, sesi: { nama: 'Bank PPI', baterai: ['IST', 'EPPS', 'MSDT'], token: 'BNK001' } });
    const soal = {};
    bank.Soal.forEach(q => { (soal[q.KodeSubtes] = soal[q.KodeSubtes] || []).push(q); });
    let gambarOk = false;
    const m3 = await kerjakan({ masuk: { nit: '241002', token: 'BNK001', perangkat: 'c1' } }, (u, d) => {
      const j = {};
      if (u.kode === 'IST-FA') gambarOk = /^http:\/\/localhost:\d+\/gambar-soal\/IST-FA-\d+\.png$/.test(d.soal[0].gambar) && /^img:http/.test(d.soal[0].opsi[0].t);
      (soal[u.kode] || []).filter(q => q.Contoh !== 'Ya').forEach((q, i) => {
        if (/^IST-/.test(u.kode)) {
          if (i >= 10) return; // 10 butir pertama dijawab benar
          j[q.No] = u.kode === 'IST-GE' ? String(q.Kunci).split('|')[0].split('=')[0] : String(q.Kunci);
        } else j[q.No] = 'A';
      });
      return j;
    });
    cek(gambarOk, 'gambar soal FA & opsi tampil dari folder gambar');
    const h = await api('detailPeserta', { t: T, kodeSesi: s3.kode, nit: '241002' });
    const ambil = (tes, sk) => (h.tes.find(t => t.kode === tes).skala.find(x => x.skala === sk) || {});
    const nrm = (tes, sk, kel, v) => (bank.Norma.find(n => n.KodeTes === tes && n.Skala === sk && n.Kelompok === kel && v >= n.Min && v <= n.Max) || {}).Nilai;
    cek(h.peserta.usia === 19, 'usia dihitung dari tempat/tanggal lahir: ' + h.peserta.usia);
    const se = ambil('IST', 'IST-SE');
    cek(se.mentah === 10 && se.nilai === nrm('IST', 'IST-SE', 'Usia 19-20', 10), 'IST-SE RW 10 → SW ' + se.nilai + ' (norma usia 19–20)');
    cek(ambil('IST', 'IST-GE').mentah === 20, 'IST-GE berbobot: 10 jawaban bernilai 2 → 20');
    const ges = ambil('IST', 'GESAMT'), iq = ambil('IST', 'IQ');
    cek(ges.mentah === 100 && ges.nilai === nrm('IST', 'GESAMT', 'Usia 19-20', 100), 'GESAMT RW 100 → SW ' + ges.nilai);
    cek(iq.nilai === nrm('IST', 'IQ', '', ges.nilai) && iq.kategori, 'IQ IST = ' + iq.nilai + ' (' + iq.kategori + ')');
    const epA = bank.Soal.filter(q => q.KodeSubtes === 'EPPS-1' && /^A=/.test(q.Skala)).reduce((o, q) => { const k = q.Skala.split('|')[0].slice(2); o[k] = (o[k] || 0) + 1; return o; }, {});
    const ach = ambil('EPPS', 'ach');
    cek(ach.mentah === epA.ach && ach.nilai === nrm('EPPS', 'ach', 'Perempuan', epA.ach), 'EPPS ach mentah ' + ach.mentah + ' → persentil ' + ach.nilai + ' (norma mahasiswi)');
    cek(ambil('EPPS', 'KONS').mentah === 15, 'EPPS konsistensi 15/15 (semua A)');
    const ms = k => ambil('MSDT', k).mentah;
    cek(ms('Ds') === 9 && ms('Bu') === 11 && ms('E') === 4, 'MSDT gaya: A per baris + koreksi (Ds 9, Bu 11, E 4)');
    cek(ms('TO') === 29 && ms('EF') === 30 && ambil('MSDT', 'EF').nilai === 0.6, 'MSDT TO 29, EF 30 → konversi 0,6');
    const sar = await api('riwayatTaruna', { t: T, nit: '241002', kodeSesi: s3.kode });
    cek(sar.saran.iq === iq.nilai && sar.saran.aspek.A01.dasar === iq.nilai, 'saran psikogram: IQ & Kemampuan Umum dari IST');
    cek(sar.saran.aspek.A02 && sar.saran.aspek.A02.sumber.length === 3, 'saran Kemampuan Verbal dari SE, WA, GE');
    cek(sar.saran.aspek.A01.saran === 3 && sar.saran.aspek.A02.saran >= 1, 'saran dikonversi ke skala 1–5 (IQ 99 → 3)');
    const r2 = await api('imporBank', { t: T, data: bank });
    cek(r2.norma === bank.Norma.length, 'impor ulang bank tidak menggandakan norma (termasuk ASPEK)');
    const lg = await api('detailPeserta', { t: T, kodeSesi: s3.kode, nit: '241002' });
    cek(lg.log.filter(e => e.j === 'pindah-tab').length >= 1, 'catatan kejadian tersimpan ke lembar saat subtes selesai');
    void m3;
  }

  const tambahFile = path.join(__dirname, '..', 'bank-soal', 'bank-tambahan.json');
  if (fs.existsSync(tambahFile)) {
    console.log('5. Bank tambahan: WPT, 16PF, DISC, CBI');
    const bank = JSON.parse(fs.readFileSync(tambahFile, 'utf8'));
    const r = await api('imporBank', { t: T, data: bank });
    cek(r.tes === 4 && r.soal === bank.Soal.length, 'impor: ' + r.tes + ' tes, ' + r.soal + ' butir, ' + r.norma + ' norma');
    data = await api('adminData', { t: T });
    const kode4 = ['WPT', '16PF', 'DISC', 'CBI'];
    const siap = data.tes.filter(t => kode4.indexOf(t.kode) >= 0 && t.siap).map(t => t.kode);
    cek(siap.length === 4, 'tes siap dipakai: ' + siap.join(', ') + ' ' + JSON.stringify(data.tes.filter(t => kode4.indexOf(t.kode) >= 0 && !t.siap).map(t => [t.kode, t.subtes.map(s => s.peringatan)])));
    cek(data.tes.some(t => t.kode === 'IST' && t.siap), 'tes lain (IST) tetap ada setelah impor tambahan');
    const s4 = await api('simpanSesi', { t: T, sesi: { nama: 'Bank tambahan', baterai: kode4, token: 'TMB001' } });
    const soal = {};
    bank.Soal.forEach(q => { (soal[q.KodeSubtes] = soal[q.KodeSubtes] || []).push(q); });
    let gambarWpt = false;
    await kerjakan({ masuk: { nit: '241003', token: 'TMB001', perangkat: 'd1' } }, (u, d) => {
      const j = {};
      if (u.kode === 'WPT-1') {
        gambarWpt = /WPT-1\.png$/.test(d.soal[0].gambar);
        // 10 butir pertama benar memakai alternatif jawaban terakhir (mis. "No", "1/8").
        (soal[u.kode]).slice(0, 10).forEach(q => { const a = String(q.Kunci).split('|'); j[q.No] = a[a.length - 1]; });
        j[11] = 'salah';
      } else if (u.kode === 'DISC-1') soal[u.kode].forEach(q => { j[q.No] = { m: 'A', l: 'B' }; });
      else soal[u.kode].forEach(q => { j[q.No] = 'A'; });
      return j;
    });
    cek(gambarWpt, 'soal WPT tampil sebagai gambar');
    const h = await api('detailPeserta', { t: T, kodeSesi: s4.kode, nit: '241003' });
    const ambil = (tes, sk) => ((h.tes.find(t => t.kode === tes) || { skala: [] }).skala.find(x => x.skala === sk) || {});
    const nrm = (tes, sk, kel, v) => (bank.Norma.find(n => n.KodeTes === tes && n.Skala === sk && n.Kelompok === kel && v >= n.Min && v <= n.Max) || {}).Nilai;
    const iq = ambil('WPT', 'IQ');
    cek(ambil('WPT', 'TOTAL').mentah === 10 || ambil('WPT', 'WPT-1').mentah === 10, 'WPT: 10 benar (termasuk pecahan & ya/tidak)');
    cek(iq.nilai === nrm('WPT', 'IQ', '', 10) && iq.kategori, 'WPT RS 10 → IQ ' + iq.nilai + ' (' + iq.kategori + ')');
    const bobotA = sk => soal['16PF-1'].filter(q => q.Skala === sk).reduce((a, q) => a + Number((String(q.Kunci).match(/A=(\d)/) || [0, 0])[1]), 0);
    const kel = h.peserta.jk === 'P' || /perempuan/i.test(h.peserta.jk) ? 'Perempuan' : 'Laki-laki';
    const fa = ambil('16PF', 'A');
    cek(fa.mentah === bobotA('A') && fa.nilai === nrm('16PF', 'A', kel, fa.mentah), '16PF faktor A RW ' + fa.mentah + ' → sten ' + fa.nilai + ' (' + kel + ')');
    cek(ambil('16PF', 'MD').mentah === bobotA('MD'), '16PF MD RW ' + ambil('16PF', 'MD').mentah);
    const hit = (pos, sisi) => soal['DISC-1'].reduce((o, q) => { const m = (sisi === 'm' ? q.Skala : q.SkalaKurang).split('|').find(x => x[0] === pos); const k = m && m.split('=')[1]; if (k && k !== '*') o[k] = (o[k] || 0) + 1; return o; }, {});
    const hm = hit('A', 'm'), hl = hit('B', 'l');
    const dD = ambil('DISC', 'C_D');
    cek(ambil('DISC', 'M_D').mentah === (hm.D || 0) && ambil('DISC', 'L_I').mentah === (hl.I || 0), 'DISC most/least dihitung per huruf (M_D ' + (hm.D || 0) + ', L_I ' + (hl.I || 0) + ')');
    cek(dD.mentah === (hm.D || 0) - (hl.D || 0) && dD.nilai === nrm('DISC', 'C_D', '', dD.mentah), 'DISC change D ' + dD.mentah + ' → grafik ' + dD.nilai);
    const cbiA = sk => soal['CBI-1'].filter(q => q.Skala === sk && /^A=1/.test(q.Kunci)).length;
    const dp = ambil('CBI', 'Dp'), all = ambil('CBI', 'ALL');
    cek(dp.mentah === cbiA('Dp') && dp.kategori === nrm('CBI', 'Dp', '', dp.mentah), 'CBI Dp ' + dp.mentah + ' → ' + dp.kategori);
    const s5 = await api('simpanSesi', { t: T, sesi: { nama: 'Wajib lengkap', baterai: ['CBI', 'WPT'], token: 'LKP001' } });
    const m5 = await api('masuk', { nit: '241001', token: 'LKP001', perangkat: 'e1' });
    const k5 = m5.urutan[0].kode;
    const d5 = await api('mulaiSubtes', { t: m5.token, kode: k5 });
    cek(d5.wajibLengkap === (k5 === 'CBI-1'), 'penanda wajib lengkap dikirim ke taruna (' + k5 + ': ' + d5.wajibLengkap + ')');
    if (k5 === 'CBI-1') {
      await harusGagal(api('selesaiSubtes', { t: m5.token, kode: k5, jawaban: { 1: 'A' }, pelanggaran: 0 }), /139 soal yang belum dijawab/, 'CBI belum lengkap ditolak server');
      const penuh = {}; soal['CBI-1'].forEach(q => { penuh[q.No] = 'B'; });
      const ok5 = await api('selesaiSubtes', { t: m5.token, kode: k5, jawaban: penuh, pelanggaran: 0 });
      cek(!!ok5, 'CBI lengkap diterima');
    }
    cek(all.mentah === ['Dp', 'Ag', 'Sa', 'Hn', 'Ca', 'Sh', 'Gi'].reduce((a, k) => a + cbiA(k), 0) && all.kategori, 'CBI overall ' + all.mentah + ' → ' + all.kategori);
  }
  console.log('6. Peran akun, tujuan asesmen, hapus tes, Kraepelin & Pauli');
  await harusGagal(api('simpanAkun', { t: T, akun: { kode: 'ADMIN', nama: 'Admin', peran: 'Psikolog' } }), /minimal satu akun Admin/, 'Admin terakhir tidak dapat diturunkan');
  const ak = await api('simpanAkun', { t: T, akun: { kode: 'psi01', nama: 'Psikolog Satu', peran: 'Psikolog', pin: '654321' } });
  cek(ak.baru && ak.kode === 'PSI01', 'Admin membuat akun psikolog');
  const ps = await api('adminMasuk', { kode: 'PSI01', pin: '654321' });
  cek(ps.peran === 'Psikolog', 'psikolog masuk dengan peran Psikolog');
  const PT = ps.token;
  const dps = await api('adminData', { t: PT });
  cek(dps.peran === 'Psikolog' && dps.sesi.length > 0, 'psikolog melihat daftar sesi');
  await harusGagal(api('simpanSesi', { t: PT, sesi: { nama: 'X', baterai: ['BIG5'] } }), /hanya untuk Admin/, 'psikolog tidak dapat membuat sesi');
  await harusGagal(api('imporBank', { t: PT, data: { Tes: [{ KodeTes: 'X' }] } }), /hanya untuk Admin/, 'psikolog tidak dapat mengimpor bank soal');
  await harusGagal(api('daftarAkun', { t: PT }), /hanya untuk Admin/, 'psikolog tidak dapat mengelola akun');
  await harusGagal(api('hitungUlang', { t: PT, kodeSesi: s2.kode }), /hanya untuk Admin/, 'psikolog tidak dapat menghitung ulang');
  const pp = await api('pantau', { t: PT, kodeSesi: s2.kode });
  const hp = await api('hasilSesi', { t: PT, kodeSesi: s2.kode });
  cek(!!pp && !!hp, 'psikolog dapat memantau dan mengambil hasil');
  cek((await api('daftarAkun', { t: T })).some(x => x.kode === 'PSI01' && x.peran === 'Psikolog'), 'daftar akun untuk Admin');

  const st = await api('simpanSesi', { t: T, sesi: { nama: 'Seleksi Tibtar', tujuan: 'Seleksi calon pengurus Tibtar 2027', baterai: ['KRAEPELIN', 'PAULI'], token: 'PLI001' } });
  data = await api('adminData', { t: T });
  cek(data.sesi.find(x => x.kode === st.kode).tujuan === 'Seleksi calon pengurus Tibtar 2027', 'tujuan asesmen bebas tersimpan');
  await harusGagal(api('hapusTes', { t: T, kodeTes: 'PAULI' }), /masih dipakai sesi/, 'tes yang dipakai sesi terbuka tidak dapat dihapus');
  const hd = await api('hapusTes', { t: T, kodeTes: 'CFIT3' });
  data = await api('adminData', { t: T });
  cek(hd.tes === 1 && hd.subtes === 4 && !data.tes.some(t => t.kode === 'CFIT3'), 'tes yang tidak dipakai dihapus beserta subtesnya');

  const m6 = await api('masuk', { nit: '241004', token: 'PLI001', perangkat: 'f1' });
  const kr = await api('mulaiSubtes', { t: m6.token, kode: 'KRAEP' });
  cek(kr.jeda === 1.5 && kr.durasi === Math.round(45 * 15 + 44 * 1.5), 'Kraepelin: jeda 1,5 detik antarlajur, durasi ' + kr.durasi + ' detik');
  await api('selesaiSubtes', { t: m6.token, kode: 'KRAEP', jawaban: {}, pelanggaran: 0 });
  const pa = await api('mulaiSubtes', { t: m6.token, kode: 'PAULI-1' });
  cek(pa.lajur.length === 150 && pa.lajur[0].length === 51 && pa.interval === 180 && pa.durasi === 3600 && pa.jeda === 1.5,
    'Pauli: 50 penjumlahan per kolom, garis tiap 3 menit selama 60 menit (20 perintah), jeda 1,5 detik');
  const benar = d => { let a = ''; for (let i = 0; i < d.length - 1; i++) a += String((Number(d[i]) + Number(d[i + 1])) % 10); return a; };
  const salahkan = a => a.split('').map(x => String((Number(x) + 1) % 10)).join('');
  // Kolom 1 penuh benar, kolom 2 berisi 5 salah (tidak dikoreksi), kolom 13 berisi 10 salah (dikoreksi).
  const jp = { 0: benar(pa.lajur[0]), 1: salahkan(benar(pa.lajur[1]).slice(0, 5)), 12: salahkan(benar(pa.lajur[12]).slice(0, 10)), ga: [20, 40], gm: [18, null] };
  await api('selesaiSubtes', { t: m6.token, kode: 'PAULI-1', jawaban: jp, pelanggaran: 0 });
  const hpa = await api('detailPeserta', { t: T, kodeSesi: st.kode, nit: '241004' });
  const sk = n => ((hpa.tes.find(t => t.kode === 'PAULI') || { skala: [] }).skala.find(x => x.skala === n) || {}).mentah;
  cek(sk('JUMLAH') === 65 && sk('SALAH') === 10 && sk('DIKOREKSI') === 10, 'Pauli: 65 jawaban, salah hanya dihitung di kolom 13–20 (10 dari 10 dikoreksi)');
  cek(sk('GARIS_TERLEWAT') === 1 && sk('TERTINGGI') === 25, 'Pauli: garis taruna dipakai (18), garis terlewat diganti catatan sistem (40)');

  console.log(gagal ? '\n' + gagal + ' pemeriksaan GAGAL.' : '\nSemua pemeriksaan lulus.');
  process.exit(gagal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
