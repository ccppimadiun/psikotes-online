// Uji alur API dari awal sampai akhir terhadap server uji lokal yang sedang berjalan.
// Jalankan: node uji-lokal/server.js  (terminal lain), lalu  node uji-lokal/uji-api.js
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

(async () => {
  console.log('1. Psikolog masuk & membuat sesi');
  await harusGagal(api('adminMasuk', { kode: 'ADMIN', pin: '000000' }), /salah/, 'PIN salah ditolak');
  const adm = await api('adminMasuk', { kode: 'admin', pin: '123456' });
  cek(!!adm.token && adm.pinBawaan, 'masuk ADMIN, ditandai PIN bawaan');
  const T = adm.token;
  const data = await api('adminData', { t: T });
  const siap = data.tes.filter(t => t.siap).map(t => t.kode);
  cek(siap.slice().sort().join() === 'BIG5,DEMO-INT,DEMO-LEAD,KRAEPELIN,PAULI', 'tes siap: ' + siap.join(', '));
  cek(data.tes.find(t => t.kode === 'IST').subtes[0].peringatan.length > 0, 'kerangka IST ditandai belum ada soal');
  cek(data.db.jumlah === 12, 'Database Taruna terbaca: ' + data.db.jumlah + ' taruna, tingkat ' + data.db.tingkat.join(','));
  await harusGagal(api('simpanSesi', { t: T, sesi: { nama: 'X', baterai: ['TIDAKADA'] } }), /tidak ditemukan/, 'tes tak dikenal ditolak');
  const s = await api('simpanSesi', { t: T, sesi: { nama: 'Uji Coba Lengkap', baterai: ['DEMO-INT', 'BIG5', 'DEMO-LEAD', 'KRAEPELIN'], token: 'UJI123', tingkat: ['1'] } });
  cek(s.token === 'UJI123', 'sesi dibuat, token ' + s.token);

  console.log('2. Taruna masuk');
  await harusGagal(api('masuk', { nit: '241001', token: 'SALAH', perangkat: 'hp1' }), /Token/, 'token salah ditolak');
  await harusGagal(api('masuk', { nit: '999999', token: 'UJI123', perangkat: 'hp1' }), /tidak ditemukan/, 'NIT tak dikenal ditolak');
  await harusGagal(api('masuk', { nit: '241008', token: 'uji123', perangkat: 'hp1' }), /tingkat/, 'taruna tingkat 2 ditolak di sesi tingkat 1');
  const m = await api('masuk', { nit: '24-1001', token: 'uji123', perangkat: 'hp1' });
  cek(m.peserta.nama === 'Adi Pratama' && m.urutan.length === 6, 'masuk sebagai ' + m.peserta.nama + ', ' + m.urutan.length + ' subtes');
  await harusGagal(api('masuk', { nit: '241001', token: 'UJI123', perangkat: 'hp2' }), /perangkat lain/, 'perangkat kedua ditolak');
  const t = m.token;

  console.log('3. Mengerjakan subtes berurutan');
  await harusGagal(api('bukaSubtes', { t, kode: 'BIG5-1' }), /berurutan/, 'loncat subtes ditolak');
  const b1 = await api('bukaSubtes', { t, kode: 'DEMO-INT-1' });
  cek(b1.contoh.length === 1 && b1.contoh[0].kunci === 'B', 'contoh soal membawa kunci untuk latihan');
  const s1 = await api('mulaiSubtes', { t, kode: 'DEMO-INT-1' });
  cek(s1.soal.length === 5 && s1.soal.every(q => q.kunci === undefined), '5 soal dikirim tanpa kunci');
  cek(s1.sisaMs > 170000 && s1.sisaMs <= 180000, 'sisa waktu ' + Math.round(s1.sisaMs / 1000) + ' dtk');
  const s1b = await api('mulaiSubtes', { t, kode: 'DEMO-INT-1' });
  cek(s1b.sisaMs <= s1.sisaMs, 'memulai ulang tidak mereset waktu');
  await api('simpan', { t, kode: 'DEMO-INT-1', jawaban: { 1: 'C', 2: 'B' } });
  const s1c = await api('mulaiSubtes', { t, kode: 'DEMO-INT-1' });
  cek(s1c.jawaban[1] === 'C', 'jawaban tersimpan otomatis dipulihkan');
  let r = await api('selesaiSubtes', { t, kode: 'DEMO-INT-1', jawaban: { 1: 'C', 2: 'B', 3: 'C', 4: 'A', 5: 'A' } });
  cek(r.urutan[0].status === 'selesai', 'subtes 1 selesai');
  r = await api('selesaiSubtes', { t, kode: 'DEMO-INT-1', jawaban: { 1: 'A' } });
  cek(r.urutan[0].status === 'selesai', 'kirim ulang tidak mengubah apa pun');

  await api('mulaiSubtes', { t, kode: 'DEMO-INT-2' });
  await api('selesaiSubtes', { t, kode: 'DEMO-INT-2', jawaban: { 1: '150', 2: ' 42 ', 3: 'Tanaman', 4: 'Prasarana' } });

  await api('mulaiSubtes', { t, kode: 'BIG5-1' });
  const big = {};
  for (let i = 1; i <= 50; i++) big[i] = 4; // semua "Sesuai"
  await api('selesaiSubtes', { t, kode: 'BIG5-1', jawaban: big });

  await api('mulaiSubtes', { t, kode: 'DEMO-LEAD-1' });
  await api('selesaiSubtes', { t, kode: 'DEMO-LEAD-1', jawaban: { 1: 'A', 2: 'B', 3: 'B', 4: 'A' } });
  await api('mulaiSubtes', { t, kode: 'DEMO-LEAD-2' });
  await api('selesaiSubtes', { t, kode: 'DEMO-LEAD-2', jawaban: { 1: { m: 'A', l: 'D' }, 2: { m: 'A', l: 'C' }, 3: { m: 'B', l: 'D' } } });

  const k = await api('mulaiSubtes', { t, kode: 'KRAEP' });
  cek(k.lajur.length === 45 && k.lajur[0].length === 60, 'Kraepelin: 45 lajur × 60 angka');
  // jawab benar 30 per lajur di 20 lajur pertama, lajur ke-0 ada 2 salah
  const jw = {};
  for (let j = 0; j < 20; j++) {
    const d = k.lajur[j];
    let a = '';
    for (let i = 0; i < 30 - j % 3; i++) a += (Number(d[d.length - 1 - i]) + Number(d[d.length - 2 - i])) % 10;
    jw[j] = a;
  }
  jw[0] = jw[0].slice(0, 2).split('').map(x => (Number(x) + 1) % 10).join('') + jw[0].slice(2);
  r = await api('selesaiSubtes', { t, kode: 'KRAEP', jawaban: jw });
  cek(r.semuaSelesai, 'seluruh rangkaian selesai');

  console.log('4. Hasil di dasbor');
  const h = await api('hasilSesi', { t: T, kodeSesi: s.kode });
  const nilai = h.baris.find(x => x.nit === '241001').nilai;
  const v = k2 => (nilai[k2] || {}).m;
  cek(v('DEMO-INT|DEMO-INT-1') === 3, 'PG: 3 benar dari 5 (dapat ' + v('DEMO-INT|DEMO-INT-1') + ')');
  cek(v('DEMO-INT|DEMO-INT-2') === 5, 'Isian berbobot: 1+1+1+2 = 5 (dapat ' + v('DEMO-INT|DEMO-INT-2') + ')');
  cek(v('DEMO-INT|TOTAL') === 8, 'TOTAL inteligensi 8 (dapat ' + v('DEMO-INT|TOTAL') + ')');
  // EKS: 5 item +, 5 item -, semua dijawab 4 → 5×4 + 5×2 = 30
  cek(v('BIG5|EKS') === 30, 'Likert dengan butir terbalik: EKS = 30 (dapat ' + v('BIG5|EKS') + ')');
  cek(v('BIG5|INT') === 34, 'INT (7+, 3−) = 34 (dapat ' + v('BIG5|INT') + ')');
  cek(v('DEMO-LEAD|TUGAS') === 2 && v('DEMO-LEAD|HUBUNGAN') === 0, 'Pasangan: TUGAS 2, HUBUNGAN 0');
  cek(v('DEMO-LEAD|C_TEGAS') === 2 && v('DEMO-LEAD|C_CERMAT') === -2, 'Most/least: C_TEGAS 2, C_CERMAT -2');
  cek(v('KRAEPELIN|TIANKER') === 2, 'Kraepelin: 2 salah (dapat ' + v('KRAEPELIN|TIANKER') + ')');
  cek(v('KRAEPELIN|TOTAL_JAWAB') === 20 * 30 - (0 + 1 + 2) * 6 - 0 - 1, 'Kraepelin total jawab ' + v('KRAEPELIN|TOTAL_JAWAB'));
  cek(v('KRAEPELIN|HANKER') < 0, 'Kraepelin HANKER negatif (menurun): ' + v('KRAEPELIN|HANKER'));

  console.log('5. Norma, hitung ulang, pemantauan, reset');
  const d = await api('detailPeserta', { t: T, kodeSesi: s.kode, nit: '241001' });
  cek(d.tes.find(x => x.kode === 'KRAEPELIN').subtes[0].lajur.length === 45, 'profil memuat grafik per lajur');
  const p = await api('pantau', { t: T, kodeSesi: s.kode });
  cek(p.peserta[0].status === 'Selesai' && p.belumMasuk.length === 5, 'pantau: 1 selesai, 5 sasaran belum masuk');
  await api('resetSubtes', { t: T, kodeSesi: s.kode, nit: '241001', kodeSubtes: 'DEMO-INT-2' });
  const m2 = await api('masuk', { nit: '241001', token: 'UJI123', perangkat: 'hp1' });
  cek(m2.urutan[1].status === 'belum', 'subtes yang direset dapat diulang');
  await api('bukaKunci', { t: T, kodeSesi: s.kode, nit: '241001' });
  await harusGagal(api('mulaiSubtes', { t: m2.token, kode: 'DEMO-INT-2' }), /masuk ulang/, 'token lama tidak berlaku setelah buka kunci');
  const m3 = await api('masuk', { nit: '241001', token: 'UJI123', perangkat: 'hp2' });
  cek(!!m3.token, 'masuk dari perangkat baru setelah kunci dibuka');
  const hu = await api('hitungUlang', { t: T, kodeSesi: s.kode });
  cek(hu.subtesDihitung === 5, 'hitung ulang ' + hu.subtesDihitung + ' subtes');
  const u = await api('masuk', { nit: 'UJI01', token: 'UJI123', perangkat: 'lab' });
  cek(u.peserta.nama === 'Peserta Uji UJI01', 'peserta uji (NIT UJI…) dapat masuk');

  console.log(gagal ? '\n' + gagal + ' pemeriksaan GAGAL' : '\nSemua pemeriksaan lulus.');
  process.exit(gagal ? 1 : 0);
})().catch(e => { console.error('Galat tak terduga:', e); process.exit(1); });
